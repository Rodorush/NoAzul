// Monta, para os testes, um .xlsx sintético no layout da planilha de
// referência. Não é o leitor: só grava o mínimo que o Excel grava.
import * as zlib from 'node:zlib';

const SERIAL_EPOCA = 25569;
const escapar = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "AAAA-MM-DD" como data serial do Excel. */
export function serial(data) {
  const [a, m, d] = data.split('-').map(Number);
  return Date.UTC(a, m - 1, d) / 86_400_000 + SERIAL_EPOCA;
}

/**
 * Células de uma aba mensal, como `lerXlsx` devolve: cabeçalho, âncora na
 * linha 2, os lançamentos, a linha de SUM e o S.Acumulado calculado como no
 * Excel.
 *
 * @param ancora `[data, descrição, valor]`.
 * @param linhas `[data, descrição, aReceber, recebido, aPagar, pago]`, com
 *   null na coluna vazia.
 */
export function abaMensal(nome, ancora, linhas) {
  const celulas = new Map();
  const por = (ref, valor, formula = null) => celulas.set(ref, { valor, formula });
  ['Data', 'Descrição', 'A Receber', 'Recebido', 'A Pagar', 'Pago', 'S.Acumulado'].forEach((t, i) =>
    por(`${'ABCDEFG'[i]}1`, t),
  );

  const todas = [[ancora[0], ancora[1], ancora[2], null, null, null], ...linhas];
  let acumulado = 0;
  const somas = { C: 0, D: 0, E: 0, F: 0 };
  todas.forEach(([data, desc, c, d, e, f], i) => {
    const n = i + 2;
    por(`A${n}`, serial(data));
    por(`B${n}`, desc);
    for (const [col, v] of Object.entries({ C: c, D: d, E: e, F: f })) {
      if (v !== null) {
        por(`${col}${n}`, v);
        somas[col] += v;
      }
    }
    acumulado += (c ?? 0) - (d ?? 0) - (e ?? 0) + (f ?? 0);
    por(`G${n}`, acumulado, n === 2 ? 'C2-D2-E2+F2' : `G${n - 1}+C${n}-D${n}-E${n}+F${n}`);
  });
  const ultima = todas.length + 1;
  for (const col of ['C', 'D', 'E', 'F']) por(`${col}${ultima + 1}`, somas[col], `SUM(${col}2:${col}${ultima})`);
  return { nome, celulas };
}

function xmlDaAba(celulas, textos) {
  const porLinha = new Map();
  for (const [ref, celula] of celulas) {
    const n = Number(ref.replace(/^[A-Z]+/, ''));
    if (!porLinha.has(n)) porLinha.set(n, []);
    porLinha.get(n).push([ref, celula]);
  }
  const linhas = [...porLinha.keys()].sort((a, b) => a - b).map((n) => {
    const cs = porLinha.get(n).map(([ref, { valor, formula }]) => {
      const f = formula ? `<f>${escapar(formula)}</f>` : '';
      if (typeof valor === 'string') {
        if (!textos.includes(valor)) textos.push(valor);
        return `<c r="${ref}" t="s">${f}<v>${textos.indexOf(valor)}</v></c>`;
      }
      return valor === null ? `<c r="${ref}"/>` : `<c r="${ref}" s="1">${f}<v>${valor}</v></c>`;
    });
    return `<row r="${n}">${cs.join('')}</row>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="10"/></cols><sheetData>${linhas.join('')}</sheetData></worksheet>`;
}

/** Zip com as entradas dadas; `comprimir` usa deflate, senão grava sem compressão. */
export function zip(entradas, { comprimir = false } = {}) {
  const locais = [];
  const centrais = [];
  let deslocamento = 0;
  for (const [nome, conteudo] of entradas) {
    const bruto = Buffer.from(conteudo);
    const dados = comprimir ? zlib.deflateRawSync(bruto) : bruto;
    const crc = zlib.crc32?.(bruto) ?? 0;
    const nomeBuf = Buffer.from(nome);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(comprimir ? 8 : 0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dados.length, 18);
    local.writeUInt32LE(bruto.length, 22);
    local.writeUInt16LE(nomeBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(comprimir ? 8 : 0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dados.length, 20);
    central.writeUInt32LE(bruto.length, 24);
    central.writeUInt16LE(nomeBuf.length, 28);
    central.writeUInt32LE(deslocamento, 42);
    locais.push(local, nomeBuf, dados);
    centrais.push(central, nomeBuf);
    deslocamento += 30 + nomeBuf.length + dados.length;
  }
  const diretorio = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(entradas.length, 8);
  fim.writeUInt16LE(entradas.length, 10);
  fim.writeUInt32LE(diretorio.length, 12);
  fim.writeUInt32LE(deslocamento, 16);
  return Buffer.concat([...locais, diretorio, fim]);
}

/** .xlsx com as abas dadas, cada uma `{ nome, celulas }`. */
export function montarXlsx(abas, opcoes) {
  const textos = [];
  const folhas = abas.map((aba, i) => [`xl/worksheets/sheet${i + 1}.xml`, xmlDaAba(aba.celulas, textos)]);
  const sheets = abas.map((aba, i) => `<sheet name="${escapar(aba.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`);
  const rels = abas.map(
    (_, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
  );
  const si = textos.map((t) => `<si><t xml:space="preserve">${escapar(t)}</t></si>`);
  return zip(
    [
      [
        'xl/workbook.xml',
        `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.join('')}</sheets></workbook>`,
      ],
      [
        'xl/_rels/workbook.xml.rels',
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`,
      ],
      [
        'xl/sharedStrings.xml',
        `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${si.length}" uniqueCount="${si.length}">${si.join('')}</sst>`,
      ],
      ...folhas,
    ],
    opcoes,
  );
}
