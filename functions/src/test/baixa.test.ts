// Que previsto o aviso do banco paga. Fixtures sintéticas.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { previstoDoAviso, type Previsto } from '../baixa.js';

const DIA = '2027-01-10';

function previsto(id: string, extra: Partial<Previsto> = {}): Previsto {
  return { id, data: DIA, natureza: 'despesa', origem: 'manual', conta: 'nu', ...extra };
}

const achado = (previstos: Previsto[]) => previstoDoAviso(previstos, 'nu', 'despesa', DIA)?.id;

describe('previsto do aviso', () => {
  test('é o da mesma conta e da mesma natureza', () => {
    assert.equal(achado([previsto('luz')]), 'luz');
    assert.equal(achado([previsto('luz', { conta: 'inter' })]), undefined);
    assert.equal(achado([previsto('luz', { conta: undefined })]), undefined);
    assert.equal(achado([previsto('luz', { natureza: 'transferencia' })]), undefined);
    assert.equal(achado([]), undefined);
  });

  test('a entrada paga a receita prevista, como o salário, e não a despesa', () => {
    const salario = previsto('salario', { natureza: 'receita' });
    assert.equal(previstoDoAviso([salario, previsto('luz')], 'nu', 'receita', DIA)?.id, 'salario');
    assert.equal(previstoDoAviso([previsto('luz')], 'nu', 'receita', DIA), null);
  });

  test('o da planilha não muda', () => {
    assert.equal(achado([previsto('luz', { origem: 'import' })]), undefined);
  });

  test('vai até 10 dias antes ou depois, também na virada do ano', () => {
    assert.equal(achado([previsto('luz', { data: '2026-12-31' })]), 'luz');
    assert.equal(achado([previsto('luz', { data: '2026-12-30' })]), undefined);
    assert.equal(achado([previsto('luz', { data: '2027-01-20' })]), 'luz');
    assert.equal(achado([previsto('luz', { data: '2027-01-21' })]), undefined);
  });

  test('de dois, vale o mais próximo, e à mesma distância, nenhum', () => {
    assert.equal(achado([previsto('a', { data: '2027-01-06' }), previsto('b', { data: '2027-01-13' })]), 'b');
    assert.equal(achado([previsto('a', { data: '2027-01-07' }), previsto('b', { data: '2027-01-13' })]), undefined);
    assert.equal(achado([previsto('a'), previsto('b')]), undefined);
  });
});
