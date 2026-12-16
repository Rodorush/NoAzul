// Testes do import do histórico para a casa, com dado sintético.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { interpretarAba } from './interpretar.mjs';
import { abaMensal } from './montar-xlsx.mjs';
import { CAMPOS_DO_IMPORT, lancamentosDoImport, planoDeSincronia } from './importar.mjs';

const HOJE = '2026-12-14';
const REGRAS = {
  transferencias: {
    'Reserva Viagem': { destino: 'Reserva Viagem', tipo: 'investimento', banco: 'Banco Y', titular: 'Bia' },
  },
};
const CONTAS = [
  { id: 'corrente', nome: 'Corrente', tipo: 'caixa', arquivada: false },
  { id: 'reserva', nome: 'Reserva Viagem', tipo: 'investimento', arquivada: false },
];

/** Aba interpretada a partir de `[data, descrição, aReceber, recebido, aPagar, pago]`. */
function aba(nome, linhas, regras = REGRAS) {
  const [mm, aaaa] = nome.split('-');
  return interpretarAba(abaMensal(nome, [`${aaaa}-${mm}-01`, 'Saldo', 1000], linhas), { regras, hoje: HOJE });
}

const novembro = () =>
  aba('11-2026', [
    ['2026-11-05', 'Salário Ana', 2500, 2500, null, null],
    ['2026-11-10', 'Uber', null, null, 20, 20],
    ['2026-11-10', 'Uber', null, null, 35.5, 35.5],
    ['2026-11-15', 'Reserva Viagem', null, null, 300, 300],
  ]);

const dezembro = (luz = 120.1) =>
  aba('12-2026', [
    ['2026-12-03', 'Conta de luz', null, null, luz, luz],
    ['2026-12-10', 'Cartão Banco X', null, null, 800.55, null],
  ]);

const janeiro = () => aba('01-2027', [['2027-01-05', 'Salário Ana', 2500, null, null, null]]);

const importar = (abas, opcoes = {}) => lancamentosDoImport(abas, { contas: CONTAS, ate: '2026-12', ...opcoes });

describe('lancamentosDoImport', () => {
  test('grava os campos do import, com origem import e o sinal do caixa', () => {
    const { lancamentos, meses, fora, erros } = importar([novembro(), dezembro(), janeiro()]);
    assert.deepEqual(erros, []);
    assert.deepEqual(meses, ['2026-11', '2026-12']);
    assert.deepEqual(fora, ['2027-01']);
    const lista = [...lancamentos.values()];
    assert.equal(lista.length, 6);
    assert.ok(lista.every((c) => c.origem === 'import'));
    assert.ok(lista.every((c) => Object.keys(c).every((k) => CAMPOS_DO_IMPORT.includes(k))));
    const luz = lista.find((c) => c.descricao === 'Conta de luz');
    assert.deepEqual(luz, {
      data: '2026-12-03',
      descricao: 'Conta de luz',
      valorCentavos: -12010,
      status: 'realizado',
      natureza: 'despesa',
      origem: 'import',
    });
    const fatura = lista.find((c) => c.natureza === 'fatura');
    assert.equal(fatura.status, 'previsto');
    assert.equal(fatura.valorCentavos, -80055);
  });

  test('o id é estável entre leituras, e as linhas de mesma data e descrição ganham k pela linha', () => {
    const a = importar([novembro()]).lancamentos;
    const b = importar([novembro()]).lancamentos;
    assert.deepEqual([...a.keys()], [...b.keys()]);
    const ubers = [...a].filter(([, c]) => c.descricao === 'Uber');
    assert.deepEqual(
      ubers.map(([id, c]) => [id.slice(-2), c.valorCentavos]),
      [['-0', -2000], ['-1', -3550]],
    );
    assert.ok([...a.keys()].every((id) => /^imp-2026-11-[0-9a-f]{12}-\d+$/.test(id)));
  });

  test('a transferência acha a contraConta pelo nome e pelo tipo do destino', () => {
    const { lancamentos } = importar([novembro()]);
    const aporte = [...lancamentos.values()].find((c) => c.natureza === 'transferencia');
    assert.equal(aporte.contraConta, 'reserva');
    assert.equal(aporte.valorCentavos, -30000);
  });

  test('sem a conta do destino, ou com mais de uma, nada se grava', () => {
    const semConta = importar([novembro()], { contas: CONTAS.filter((c) => c.id !== 'reserva') });
    assert.match(semConta.erros.join(' | '), /"Reserva Viagem" pede uma conta investimento ativa com esse nome na casa, e há 0/);

    const duplicada = { id: 'reserva2', nome: 'Reserva Viagem', tipo: 'investimento', arquivada: false };
    assert.match(importar([novembro()], { contas: [...CONTAS, duplicada] }).erros.join(' | '), /e há 2/);

    const arquivada = CONTAS.map((c) => (c.id === 'reserva' ? { ...c, arquivada: true } : c));
    assert.match(importar([novembro()], { contas: arquivada }).erros.join(' | '), /e há 0/);

    const outroTipo = CONTAS.map((c) => (c.id === 'reserva' ? { ...c, tipo: 'caixa' } : c));
    assert.match(importar([novembro()], { contas: outroTipo }).erros.join(' | '), /e há 0/);
  });

  test('a aba com erro dentro do intervalo impede o import, e a de fora não', () => {
    const comErro = { ...dezembro(), erros: [{ linha: 3, texto: 'qualquer' }] };
    assert.match(importar([novembro(), comErro]).erros.join(' | '), /12-2026: a aba tem erro/);
    assert.deepEqual(importar([novembro(), comErro], { ate: '2026-11' }).erros, []);
  });

  test('a descrição tem até 200 caracteres, como na regra', () => {
    const cabe = aba('12-2026', [['2026-12-03', 'ç'.repeat(200), null, null, 10, 10]]);
    assert.deepEqual(importar([cabe]).erros, []);
    const longa = aba('12-2026', [['2026-12-03', 'd'.repeat(201), null, null, 10, 10]]);
    assert.match(importar([longa]).erros.join(' | '), /linha 3: descrição com mais de 200 caracteres/);
  });

  test('a fatura positiva, que a regra recusa, para o import', () => {
    const estorno = aba('12-2026', [['2026-12-10', 'Cartão Banco X', 50, 50, null, null]]);
    assert.match(importar([estorno]).erros.join(' | '), /fatura com valor positivo/);
  });
});

describe('planoDeSincronia', () => {
  const existentesDe = (lancamentos) => new Map([...lancamentos].map(([id, c]) => [id, { ...c }]));

  test('na casa vazia, tudo é novo', () => {
    const { lancamentos, meses } = importar([novembro(), dezembro()]);
    const plano = planoDeSincronia(lancamentos, new Map(), meses);
    assert.equal(plano.criar.length, 6);
    assert.deepEqual([plano.atualizar, plano.iguais, plano.remover], [[], [], []]);
  });

  test('o reimport igual não muda nada, e a categoria posta pelo app não conta', () => {
    const { lancamentos, meses } = importar([novembro(), dezembro()]);
    const existentes = existentesDe(lancamentos);
    const [id] = existentes.keys();
    existentes.get(id).categoria = 'lazer';
    const plano = planoDeSincronia(lancamentos, existentes, meses);
    assert.equal(plano.iguais.length, 6);
    assert.deepEqual([plano.criar, plano.atualizar, plano.remover], [[], [], []]);
  });

  test('o valor ou o status mudado atualiza o mesmo documento', () => {
    const antes = importar([dezembro(120.1)]);
    const depois = importar([dezembro(150)]);
    const plano = planoDeSincronia(depois.lancamentos, existentesDe(antes.lancamentos), depois.meses);
    assert.equal(plano.atualizar.length, 1);
    assert.equal(depois.lancamentos.get(plano.atualizar[0]).valorCentavos, -15000);
    assert.deepEqual([plano.criar, plano.remover], [[], []]);
  });

  test('a descrição mudada remove o documento antigo e cria outro', () => {
    const antes = importar([dezembro()]);
    const renomeada = aba('12-2026', [
      ['2026-12-03', 'Luz', null, null, 120.1, 120.1],
      ['2026-12-10', 'Cartão Banco X', null, null, 800.55, null],
    ]);
    const depois = importar([renomeada]);
    const plano = planoDeSincronia(depois.lancamentos, existentesDe(antes.lancamentos), depois.meses);
    assert.equal(plano.criar.length, 1);
    assert.equal(plano.remover.length, 1);
    assert.equal(plano.iguais.length, 1);
    assert.equal(antes.lancamentos.get(plano.remover[0]).descricao, 'Conta de luz');
  });

  test('a linha que virou transferência ganha a contraConta, e a que deixou de ser a perde', () => {
    const comoDespesa = importar([aba('11-2026', [['2026-11-15', 'Reserva Viagem', null, null, 300, 300]], {})]);
    const comoTransferencia = importar([aba('11-2026', [['2026-11-15', 'Reserva Viagem', null, null, 300, 300]])]);
    const ida = planoDeSincronia(comoTransferencia.lancamentos, existentesDe(comoDespesa.lancamentos), ['2026-11']);
    assert.equal(ida.atualizar.length, 1);
    const volta = planoDeSincronia(comoDespesa.lancamentos, existentesDe(comoTransferencia.lancamentos), ['2026-11']);
    assert.equal(volta.atualizar.length, 1);
  });

  test('o importado de um mês fora do import e o manual nunca são removidos', () => {
    const { lancamentos } = importar([novembro(), dezembro()]);
    const existentes = existentesDe(lancamentos);
    existentes.set('manual1', { data: '2026-12-20', descricao: 'Mercado', origem: 'manual' });
    const soDezembro = importar([dezembro()]);
    const plano = planoDeSincronia(soDezembro.lancamentos, existentes, soDezembro.meses);
    assert.deepEqual(plano.remover, []);
    assert.equal(plano.iguais.length, 2);
  });

  test('a aba futura fica intocada', () => {
    const { lancamentos, meses } = importar([novembro(), dezembro(), janeiro()]);
    const existentes = new Map([['imp-2027-01-abc-0', { data: '2027-01-05', descricao: 'X', origem: 'import' }]]);
    assert.deepEqual(planoDeSincronia(lancamentos, existentes, meses).remover, []);
  });
});
