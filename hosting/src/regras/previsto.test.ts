import { expect, test } from 'vitest';
import { faturasDe } from './faturas.ts';
import type { Cartao, Compra } from './modelos.ts';
import { podeRealizar } from './previsto.ts';

/* O que um caso de `casos/` não alcança, porque ele lê as faturas e pergunta no mesmo dia. */

const azul: Cartao = {
  id: 'azul',
  nome: 'Azul',
  titular: 'p1',
  arquivada: false,
  contaDebito: 'corrente',
  diaFechamento: 20,
  diaVencimento: 28,
  banco: null,
  finais: [],
  limiteCentavos: null,
};

const feita: Compra = {
  id: 'a',
  cartao: 'azul',
  final: null,
  data: '2027-01-08',
  descricao: 'Loja',
  valorCentavos: -5000,
  parcelas: 1,
  origem: 'manual',
  categoria: null,
  captura: null,
  estornadaEm: null,
  foraDaMedia: false,
  prevista: false,
};

test('a fatura que fecha com a tela aberta só tem o ✓ depois de perder a prevista', () => {
  const compras = [feita, { ...feita, id: 'p', data: '2027-01-19', prevista: true }];
  const lidaEm = (dia: string) => faturasDe(compras, [azul], [], dia)[0];
  const daVespera = lidaEm('2027-01-19');
  expect(daVespera.previstas).toHaveLength(1);
  expect(podeRealizar(daVespera.noFluxo, daVespera, '2027-01-20')).toBe(false);
  const noDia = lidaEm('2027-01-20');
  expect(podeRealizar(noDia.noFluxo, noDia, '2027-01-20')).toBe(true);
});
