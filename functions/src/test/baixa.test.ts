// Que previsto o aviso do banco paga e que compra prevista ele confirma. Fixtures sintéticas.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { previstaDoAviso, previstoDoAviso, type CompraPrevista, type Previsto } from '../baixa.js';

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

describe('compra prevista do aviso', () => {
  const prevista = (id: string, extra: Partial<CompraPrevista> = {}): CompraPrevista => ({ id, data: DIA, parcelas: 1, final: '1111', ...extra });
  const daCompra = (previstas: CompraPrevista[], final: string | undefined = '1111') => previstaDoAviso(previstas, final, DIA)?.id;

  test('é a do mesmo final, ou sem ele de um dos lados', () => {
    assert.equal(daCompra([prevista('a')]), 'a');
    assert.equal(daCompra([prevista('a', { final: '2222' })]), undefined);
    assert.equal(daCompra([prevista('a', { final: undefined })]), 'a');
    assert.equal(previstaDoAviso([prevista('a')], undefined, DIA)?.id, 'a');
    assert.equal(daCompra([]), undefined);
  });

  test('vai até 3 dias antes ou depois', () => {
    assert.equal(daCompra([prevista('a', { data: '2027-01-07' })]), 'a');
    assert.equal(daCompra([prevista('a', { data: '2027-01-06' })]), undefined);
    assert.equal(daCompra([prevista('a', { data: '2027-01-13' })]), 'a');
    assert.equal(daCompra([prevista('a', { data: '2027-01-14' })]), undefined);
  });

  test('a parcelada não se confirma sozinha', () => {
    assert.equal(daCompra([prevista('a', { parcelas: 3 })]), undefined);
  });

  test('de duas, vale a mais próxima, e à mesma distância, nenhuma', () => {
    assert.equal(daCompra([prevista('a', { data: '2027-01-08' }), prevista('b', { data: '2027-01-11' })]), 'b');
    assert.equal(daCompra([prevista('a', { data: '2027-01-08' }), prevista('b', { data: '2027-01-12' })]), undefined);
    assert.equal(daCompra([prevista('a'), prevista('b')]), undefined);
    // A de outro final não empata.
    assert.equal(daCompra([prevista('a'), prevista('b', { final: '2222' })]), 'a');
  });
});
