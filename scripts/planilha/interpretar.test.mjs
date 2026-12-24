// Testes da interpretação das abas mensais, com dado sintético.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { dataDoSerial, interpretarAba, lerPlanilha, mesDaAba } from './interpretar.mjs';
import { abaMensal, montarXlsx, serial } from './montar-xlsx.mjs';

const HOJE = '2026-12-14';
const REGRAS = {
  transferencias: {
    'Reserva Viagem': { destino: 'Reserva Viagem', tipo: 'investimento', banco: 'Banco Y', titular: 'Bia' },
  },
};

// Dezembro aberto: âncora de 1.000,00 e um lançamento de cada tipo.
const dezembro = () =>
  abaMensal('12-2026', ['2026-12-01', 'Saldo', 1000], [
    ['2026-12-01', 'Reserva Viagem', null, null, 300, 300],
    ['2026-12-05', 'Salário Ana', 2500, 2500, null, null],
    ['2026-12-10', 'Cartão Banco X', null, null, 800.55, null],
    ['2026-12-03', 'Conta de luz', null, null, 120.1, 120.1],
    ['2026-12-20', 'Vale', 0, null, null, null],
    ['2026-12-28', '13º Ana', 1800, null, null, null],
  ]);

const textos = (lista) => lista.map((x) => x.texto).join(' | ');

describe('mesDaAba e dataDoSerial', () => {
  test('reconhecem os dois formatos de nome e a data serial', () => {
    assert.equal(mesDaAba('Resumo mês 12-2025'), '2025-12');
    assert.equal(mesDaAba('03-2026'), '2026-03');
    assert.equal(mesDaAba('Notas'), null);
    assert.equal(dataDoSerial(25569), '1970-01-01');
    assert.equal(dataDoSerial(serial('2026-12-01')), '2026-12-01');
    assert.equal(dataDoSerial(serial('2024-02-29')), '2024-02-29');
  });
});

describe('interpretarAba', () => {
  test('lê a âncora e os lançamentos, em ordem de data, e confere a aba', () => {
    const r = interpretarAba(dezembro(), { regras: REGRAS, hoje: HOJE });
    assert.deepEqual(r.erros, []);
    assert.deepEqual(r.conferencia, { somas: true, saldo: true });
    assert.deepEqual(r.ancora, { data: '2026-12-01', valorCentavos: 100000, conferidaEm: '2026-12-05' });
    assert.deepEqual(
      r.lancamentos.map((l) => [l.data, l.descricao, l.valorCentavos, l.status, l.natureza]),
      [
        ['2026-12-01', 'Reserva Viagem', -30000, 'realizado', 'transferencia'],
        ['2026-12-03', 'Conta de luz', -12010, 'realizado', 'despesa'],
        ['2026-12-05', 'Salário Ana', 250000, 'realizado', 'receita'],
        ['2026-12-10', 'Cartão Banco X', -80055, 'previsto', 'fatura'],
        ['2026-12-28', '13º Ana', 180000, 'previsto', 'receita'],
      ],
    );
    const porDescricao = Object.fromEntries(r.lancamentos.map((l) => [l.descricao, l]));
    assert.deepEqual(porDescricao['Reserva Viagem'].destino, REGRAS.transferencias['Reserva Viagem']);
    assert.equal(porDescricao['Cartão Banco X'].cartao, 'Banco X');
    assert.match(textos(r.avisos), /"Vale" com valor zero: pulada/);
  });

  test('o saldo da planilha é o S.Acumulado: o da última linha e o primeiro menor, com a data da linha', () => {
    const r = interpretarAba(dezembro(), { regras: REGRAS, hoje: HOJE });
    // 1.000,00 até a fatura de 10/12 (−800,55), que fica abaixo da conta de
    // luz de 03/12 na planilha, e o 13º previsto de 28/12 (+1.800,00).
    assert.deepEqual(r.saldoPlanilha, { finalCentavos: 199945, menor: { data: '2026-12-10', valorCentavos: 19945 } });
  });

  test('a âncora sem realizado depois da linha 2 vale como conferida no dia dela', () => {
    const aba = abaMensal('12-2026', ['2026-12-01', 'Saldo', 500], [
      ['2026-12-01', 'Padaria', null, null, 20, 20],
      ['2026-12-09', 'Conta de água', null, null, 50, null],
      ['2026-12-15', 'Vale', 0, 0, null, null],
    ]);
    const r = interpretarAba(aba, { hoje: HOJE });
    assert.deepEqual(r.erros, []);
    assert.equal(r.ancora.conferidaEm, '2026-12-01');
    assert.deepEqual(r.saldoPlanilha, { finalCentavos: 45000, menor: { data: '2026-12-09', valorCentavos: 45000 } });
  });

  test('em mês fechado, a âncora conta como realizado só o que a planilha dá como realizado', () => {
    const novembro = abaMensal('11-2026', ['2026-11-01', 'Saldo', 500], [
      ['2026-11-05', 'Conta de água', null, null, 50, 50],
      ['2026-11-20', 'Cartão Banco X', null, null, 200, null],
    ]);
    const r = interpretarAba(novembro, { hoje: HOJE });
    assert.equal(r.ancora.conferidaEm, '2026-11-05');
  });

  test('sem regras, a transferência entra como despesa', () => {
    const r = interpretarAba(dezembro(), { hoje: HOJE });
    assert.equal(r.lancamentos.find((l) => l.descricao === 'Reserva Viagem').natureza, 'despesa');
  });

  test('em mês fechado, o previsto que sobrou entra como realizado, com aviso', () => {
    const novembro = abaMensal('Resumo mês 11-2026', ['2026-11-01', 'Saldo XP', 500], [
      ['2026-11-10', 'Cartão Banco X', null, null, 200, null],
      ['2026-11-12', 'Conta de água', null, null, 50, 50],
    ]);
    const r = interpretarAba(novembro, { hoje: HOJE });
    assert.deepEqual(r.erros, []);
    const cartao = r.lancamentos.find((l) => l.descricao === 'Cartão Banco X');
    assert.equal(cartao.status, 'realizado');
    assert.equal(cartao.statusPlanilha, 'previsto');
    assert.match(textos(r.avisos), /"Cartão Banco X" prevista em mês fechado/);
  });

  test('data fora do mês da aba é erro, para ser corrigida na planilha', () => {
    const aba = abaMensal('12-2026', ['2026-12-01', 'Saldo', 0], [['2029-12-08', 'Conta de luz', null, null, 10, 10]]);
    const r = interpretarAba(aba, { hoje: HOJE });
    assert.match(textos(r.erros), /data 2029-12-08 fora do mês da aba/);
  });

  test('valor efetivado diferente do previsto e receita com despesa na mesma linha são erro', () => {
    const aba = abaMensal('12-2026', ['2026-12-01', 'Saldo', 0], [
      ['2026-12-02', 'Parcial', 100, 90, null, null],
      ['2026-12-03', 'Misturada', 10, null, 5, null],
    ]);
    const r = interpretarAba(aba, { hoje: HOJE });
    assert.match(textos(r.erros), /"Parcial" com valor efetivado diferente do previsto/);
    assert.match(textos(r.erros), /receita e despesa na mesma linha/);
  });

  test('a soma da planilha que não bate com as linhas é erro', () => {
    const aba = dezembro();
    const ultima = 8;
    aba.celulas.set(`E${ultima + 1}`, { valor: 1, formula: `SUM(E2:E${ultima})` });
    const r = interpretarAba(aba, { hoje: HOJE });
    assert.equal(r.conferencia.somas, false);
    assert.match(textos(r.erros), /a soma da coluna E não bate/);
  });

  test('a soma que não cobre todas as linhas é erro', () => {
    const aba = dezembro();
    aba.celulas.set('C9', { valor: aba.celulas.get('C9').valor, formula: 'SUM(C3:C8)' });
    const r = interpretarAba(aba, { hoje: HOJE });
    assert.match(textos(r.erros), /a soma da coluna C não cobre as linhas 2 a 8/);
  });

  test('o S.Acumulado que não bate com a âncora mais os previstos é erro', () => {
    const aba = dezembro();
    aba.celulas.set('G8', { valor: 1, formula: null });
    const r = interpretarAba(aba, { hoje: HOJE });
    assert.equal(r.conferencia.saldo, false);
    assert.match(textos(r.erros), /o S.Acumulado não bate/);
  });

  test('a linha só com Recebido ou só com Pago tem aviso, e o saldo da planilha não bate', () => {
    const aba = abaMensal('12-2026', ['2026-12-01', 'Saldo', 1000], [
      ['2026-12-02', 'Pix recebido', null, 100, null, null],
      ['2026-12-03', 'Padaria', null, null, null, 20],
    ]);
    const r = interpretarAba(aba, { hoje: HOJE });
    assert.deepEqual(
      r.avisos.map((a) => a.linha),
      [3, 4],
    );
    assert.match(textos(r.avisos), /"Pix recebido" com Recebido e sem A Receber: o S.Acumulado da planilha desconta/);
    assert.match(textos(r.avisos), /"Padaria" com Pago e sem A Pagar: o S.Acumulado da planilha soma/);
    assert.equal(r.conferencia.saldo, false);
    assert.deepEqual(
      r.lancamentos.map((l) => [l.descricao, l.valorCentavos, l.status]),
      [
        ['Pix recebido', 10000, 'realizado'],
        ['Padaria', -2000, 'realizado'],
      ],
    );
  });

  test('cabeçalho diferente é erro', () => {
    const aba = dezembro();
    aba.celulas.set('C1', { valor: 'Receber', formula: null });
    const r = interpretarAba(aba, { hoje: HOJE });
    assert.match(textos(r.erros), /cabeçalho C1 diferente de "A Receber"/);
    assert.deepEqual(r.lancamentos, []);
  });
});

describe('lerPlanilha', () => {
  test('interpreta as abas mensais do .xlsx e lista as outras', () => {
    const notas = { nome: 'Notas', celulas: new Map([['A1', { valor: 'qualquer', formula: null }]]) };
    const buf = montarXlsx([dezembro(), notas], { comprimir: true });
    const { abas, ignoradas } = lerPlanilha(buf, { regras: REGRAS, hoje: HOJE });
    assert.deepEqual(ignoradas, ['Notas']);
    assert.equal(abas.length, 1);
    assert.deepEqual(abas[0].erros, []);
    assert.equal(abas[0].lancamentos.length, 5);
  });
});
