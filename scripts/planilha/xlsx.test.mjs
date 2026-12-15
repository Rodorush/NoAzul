// Testes do leitor de .xlsx, com arquivos sintéticos montados no teste.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { montarXlsx, zip } from './montar-xlsx.mjs';
import { deslocarFormula, lerXlsx, lerZip } from './xlsx.mjs';

const celulas = (pares) => new Map(pares.map(([ref, valor, formula = null]) => [ref, { valor, formula }]));

describe('lerZip', () => {
  test('lê entradas gravadas sem compressão e com deflate', () => {
    for (const comprimir of [false, true]) {
      const entradas = lerZip(zip([['a.txt', 'olá'], ['pasta/b.txt', 'x'.repeat(1000)]], { comprimir }));
      assert.equal(entradas.get('a.txt').toString('utf8'), 'olá');
      assert.equal(entradas.get('pasta/b.txt').toString('utf8'), 'x'.repeat(1000));
    }
  });

  test('recusa o que não é zip', () => {
    assert.throws(() => lerZip(Buffer.from('não sou um zip, só texto comprido o bastante')), /não é um arquivo zip/);
  });
});

describe('lerXlsx', () => {
  test('devolve as abas na ordem, com texto, número e fórmula', () => {
    const buf = montarXlsx(
      [
        { nome: 'Primeira & <única>', celulas: celulas([['A1', 'Café & "pão"'], ['B2', 12.5], ['C3', 25, 'B2*2']]) },
        { nome: '12-2026', celulas: celulas([['A1', 'Café & "pão"']]) },
      ],
      { comprimir: true },
    );
    const abas = lerXlsx(buf);
    assert.deepEqual(
      abas.map((a) => a.nome),
      ['Primeira & <única>', '12-2026'],
    );
    assert.deepEqual(abas[0].celulas.get('A1'), { valor: 'Café & "pão"', formula: null });
    assert.deepEqual(abas[0].celulas.get('B2'), { valor: 12.5, formula: null });
    assert.deepEqual(abas[0].celulas.get('C3'), { valor: 25, formula: 'B2*2' });
    assert.equal(abas[1].celulas.get('A1').valor, 'Café & "pão"');
  });

  test('lê texto rico, texto em linha, booleano, fórmula de texto e fórmula compartilhada', () => {
    const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const buf = zip([
      [
        'xl/workbook.xml',
        `<workbook ${ns} xmlns:r="r"><sheets><sheet name="Aba" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ],
      ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="/xl/worksheets/s.xml"/></Relationships>'],
      ['xl/sharedStrings.xml', `<sst ${ns}><si><r><t>Con</t></r><r><t xml:space="preserve">ta</t></r><rPh><t>x</t></rPh><r><t>&#231;&#xE3;o</t></r></si></sst>`],
      [
        'xl/worksheets/s.xml',
        `<worksheet ${ns}><sheetData><row r="1">` +
          '<c r="A1" t="s"><v>0</v></c>' +
          '<c r="B1" t="inlineStr"><is><t>em linha</t></is></c>' +
          '<c r="C1" t="b"><v>1</v></c>' +
          '<c r="D1" t="str"><f>A1&amp;"!"</f><v>Contação!</v></c>' +
          '<c r="E1"><f t="shared" ref="E1:E2" si="0">C1+1</f><v>2</v></c>' +
          '<c r="E2"><f t="shared" si="0"/><v>3</v></c>' +
          '<c r="F1" s="3"/>' +
          '</row></sheetData></worksheet>',
      ],
    ]);
    const [aba] = lerXlsx(buf);
    assert.equal(aba.nome, 'Aba');
    assert.equal(aba.celulas.get('A1').valor, 'Contação');
    assert.equal(aba.celulas.get('B1').valor, 'em linha');
    assert.equal(aba.celulas.get('C1').valor, true);
    assert.deepEqual(aba.celulas.get('D1'), { valor: 'Contação!', formula: 'A1&"!"' });
    assert.deepEqual(aba.celulas.get('E1'), { valor: 2, formula: 'C1+1' });
    assert.deepEqual(aba.celulas.get('E2'), { valor: 3, formula: 'C2+1' });
    assert.deepEqual(aba.celulas.get('F1'), { valor: null, formula: null });
  });

  test('o SUM arrastado de C até F volta com a fórmula de cada coluna', () => {
    const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const buf = zip([
      [
        'xl/workbook.xml',
        `<workbook ${ns} xmlns:r="r"><sheets><sheet name="12-2026" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ],
      ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/s.xml"/></Relationships>'],
      [
        'xl/worksheets/s.xml',
        `<worksheet ${ns}><sheetData><row r="41">` +
          '<c r="C41"><f t="shared" ref="C41:F41" si="1">SUM(C2:C40)</f><v>1</v></c>' +
          '<c r="D41"><f t="shared" si="1"/><v>2</v></c>' +
          '<c r="E41"><f t="shared" si="1"></f><v>3</v></c>' +
          '<c r="F41"><f t="shared" si="1"/><v>4</v></c>' +
          '</row></sheetData></worksheet>',
      ],
    ]);
    const [aba] = lerXlsx(buf);
    assert.deepEqual(
      ['C41', 'D41', 'E41', 'F41'].map((ref) => aba.celulas.get(ref).formula),
      ['SUM(C2:C40)', 'SUM(D2:D40)', 'SUM(E2:E40)', 'SUM(F2:F40)'],
    );
  });

  test('a célula do grupo sem o atributo r não quebra a leitura', () => {
    const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const buf = zip([
      [
        'xl/workbook.xml',
        `<workbook ${ns} xmlns:r="r"><sheets><sheet name="Aba" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ],
      ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/s.xml"/></Relationships>'],
      [
        'xl/worksheets/s.xml',
        `<worksheet ${ns}><sheetData><row r="1">` +
          '<c r="A1"><f t="shared" ref="A1:B1" si="0">C1+1</f><v>1</v></c>' +
          '<c s="1"><f t="shared" si="0"/><v>2</v></c>' +
          '</row></sheetData></worksheet>',
      ],
    ]);
    const [aba] = lerXlsx(buf);
    assert.equal(aba.celulas.get('A1').formula, 'C1+1');
  });

  test('recusa zip que não é pasta de trabalho', () => {
    assert.throws(() => lerXlsx(zip([['a.txt', 'x']])), /não é uma pasta de trabalho/);
  });
});

describe('deslocarFormula', () => {
  test('anda as referências relativas e mantém as fixas, o texto entre aspas e o nome de função', () => {
    assert.equal(deslocarFormula('$C$1+C1+$C1+C$1', 'C1', 'E3'), '$C$1+E3+$C3+E$1');
    assert.equal(deslocarFormula('"A1"&B1', 'B1', 'C1'), '"A1"&C1');
    assert.equal(deslocarFormula('LOG10(B1)', 'B1', 'B2'), 'LOG10(B2)');
    assert.equal(deslocarFormula('SUM(Z2:Z9)', 'Z10', 'AB10'), 'SUM(AB2:AB9)');
    assert.equal(deslocarFormula("'NOV2024'!B3+B3", 'B3', 'B4'), "'NOV2024'!B4+B4");
  });

  test('a referência que sai antes da coluna A ou acima da linha 1 vira #REF!', () => {
    assert.equal(deslocarFormula('A1+B2+$A$1', 'B2', 'A1'), '#REF!+A1+$A$1');
  });
});
