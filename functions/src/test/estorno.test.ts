// Qual compra o estorno desfaz. Fixtures sintéticas: lojas e valores são inventados.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { compraDoEstorno, type Compra } from '../estorno.js';

const DIA = '2026-12-20';

function compra(id: string, extra: Partial<Compra> = {}): Compra {
  return { id, data: DIA, descricao: 'LOJA EXEMPLO', valorCentavos: -1000, ...extra };
}

const achada = (compras: Compra[], loja = 'LOJA EXEMPLO', valor = 1000) => compraDoEstorno(compras, loja, valor, DIA)?.id;

describe('compra do estorno', () => {
  test('é a de mesmo valor e mesma loja, sem diferença de caixa, acento e espaço', () => {
    assert.equal(achada([compra('a')]), 'a');
    assert.equal(achada([compra('a', { descricao: 'Café  do João' })], 'CAFE DO JOAO'), 'a');
  });

  test('outra loja, outro valor ou o estorno parcial não acham nenhuma', () => {
    assert.equal(achada([compra('a', { descricao: 'OUTRA LOJA' })]), undefined);
    assert.equal(achada([compra('a')], 'LOJA EXEMPLO', 400), undefined);
    assert.equal(achada([]), undefined);
  });

  test('a compra de depois do estorno não serve', () => {
    assert.equal(achada([compra('a', { data: '2026-12-21' })]), undefined);
  });

  test('de duas iguais, vale a mais recente, e no mesmo dia a de id menor', () => {
    assert.equal(achada([compra('a', { data: '2026-12-10' }), compra('b', { data: '2026-12-18' })]), 'b');
    assert.equal(achada([compra('c'), compra('b')]), 'b');
  });

  test('a prevista ainda não foi cobrada, e não se estorna', () => {
    assert.equal(achada([compra('a', { prevista: true })]), undefined);
    assert.equal(achada([compra('a', { prevista: true }), compra('b', { data: '2026-12-10' })]), 'b');
  });

  test('a já estornada dá a vez à outra igual', () => {
    const marcada = compra('a', { estornadaEm: DIA });
    assert.equal(achada([marcada, compra('b', { data: '2026-12-10' })]), 'b');
    assert.equal(achada([marcada]), undefined);
  });

  test('a loja com mais de 200 caracteres casa com a descrição cortada', () => {
    const longa = `LOJA ${'x'.repeat(300)}`;
    assert.equal(achada([compra('a', { descricao: longa.slice(0, 200) })], longa), 'a');
  });
});
