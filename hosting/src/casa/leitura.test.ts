import { describe, expect, test } from 'vitest';
import { ancoraDe, type Campos, cartaoDe, categoriaDe, compraDe, contaDe, lancamentoDe } from './leitura.ts';

const CONTA = { nome: 'Corrente', tipo: 'caixa', titular: 'p1', arquivada: false, fluxoDeCaixa: true };
const CARTAO = { nome: 'Azul', titular: 'p1', contaDebito: 'c1', diaFechamento: 20, diaVencimento: 28, arquivada: false };
const LANCAMENTO = {
  data: '2026-12-10',
  descricao: 'Mercado',
  valorCentavos: -8000,
  status: 'realizado',
  natureza: 'despesa',
  origem: 'manual',
};
const COMPRA = { cartao: 'k1', data: '2026-12-10', descricao: 'Loja', valorCentavos: -5000, parcelas: 1, origem: 'captura' };
const ANCORA = { data: '2026-12-09', valorCentavos: 200000 };

describe('o documento completo', () => {
  test('a conta e o cartão deixam fora o que a página não usa', () => {
    expect(contaDe('c1', { ...CONTA, banco: 'inter' })).toEqual({
      id: 'c1',
      nome: 'Corrente',
      tipo: 'caixa',
      arquivada: false,
      fluxoDeCaixa: true,
    });
    expect(cartaoDe('k1', { ...CARTAO, finais: '0001' })).toEqual({
      id: 'k1',
      nome: 'Azul',
      contaDebito: 'c1',
      diaFechamento: 20,
      diaVencimento: 28,
      arquivada: false,
    });
  });

  test('o que falta e não é obrigatório vira null', () => {
    const vazios = { conta: null, categoria: null, contraConta: null, recorrencia: null, cartao: null, captura: null };
    expect(lancamentoDe('l1', LANCAMENTO)).toEqual({ id: 'l1', ...LANCAMENTO, ...vazios });
    expect(compraDe('a1', COMPRA)).toEqual({ id: 'a1', ...COMPRA, categoria: null, captura: null, estornadaEm: null });
    expect(ancoraDe('caixa-2026-12-09', ANCORA)).toEqual({ conta: null, ...ANCORA });
    expect(categoriaDe('t', { nome: 'Transporte' })).toEqual({ id: 't', nome: 'Transporte', mae: null, arquivada: false });
  });

  test('o que não falta passa inteiro', () => {
    const cheio = { conta: 'c1', categoria: 'u', contraConta: 'c2', recorrencia: 'r1', cartao: 'k1', captura: 'x' };
    expect(lancamentoDe('l1', { ...LANCAMENTO, ...cheio })).toEqual({ id: 'l1', ...LANCAMENTO, ...cheio });
    const estornada = { ...COMPRA, categoria: 'u', captura: 'x', estornadaEm: '2026-12-12' };
    expect(compraDe('a1', estornada)).toEqual({ id: 'a1', ...estornada });
    expect(ancoraDe('conta-c1-2026-12-09', { ...ANCORA, conta: 'c1' })).toEqual({ ...ANCORA, conta: 'c1' });
    expect(categoriaDe('u', { nome: 'Uber', mae: 't', arquivada: true })).toEqual({ id: 'u', nome: 'Uber', mae: 't', arquivada: true });
  });
});

describe('o documento que não serve fica de fora', () => {
  const sem = (d: Campos, campo: string) => Object.fromEntries(Object.entries(d).filter(([nome]) => nome !== campo));

  test.each([
    ['conta', contaDe, CONTA, ['nome', 'tipo', 'titular']],
    ['cartão', cartaoDe, CARTAO, ['nome', 'titular', 'contaDebito', 'diaFechamento', 'diaVencimento']],
    ['categoria', categoriaDe, { nome: 'Transporte' }, ['nome']],
    ['lançamento', lancamentoDe, LANCAMENTO, Object.keys(LANCAMENTO)],
    ['compra', compraDe, COMPRA, Object.keys(COMPRA)],
    ['âncora', ancoraDe, ANCORA, Object.keys(ANCORA)],
  ] as const)('%s sem um campo obrigatório, ou com ele de outro tipo', (_, ler, documento, obrigatorios) => {
    for (const campo of obrigatorios) {
      expect(ler('x', sem(documento, campo)), `sem ${campo}`).toBeNull();
      expect(ler('x', { ...documento, [campo]: null }), `${campo} null`).toBeNull();
      expect(ler('x', { ...documento, [campo]: ['x'] }), `${campo} de outro tipo`).toBeNull();
    }
  });

  test('o valor que a página não conhece, o dia que não existe e os centavos com fração', () => {
    expect(contaDe('c1', { ...CONTA, tipo: 'poupanca' })).toBeNull();
    expect(lancamentoDe('l1', { ...LANCAMENTO, status: 'cancelado' })).toBeNull();
    expect(lancamentoDe('l1', { ...LANCAMENTO, data: '2026-02-30' })).toBeNull();
    expect(lancamentoDe('l1', { ...LANCAMENTO, valorCentavos: -80.5 })).toBeNull();
    expect(ancoraDe('x', { ...ANCORA, data: '2026-12-9' })).toBeNull();
  });
});

test('a conta sem a marca do fluxo de caixa segue o tipo', () => {
  const { fluxoDeCaixa: _, ...antiga } = CONTA;
  expect(contaDe('c1', antiga)?.fluxoDeCaixa).toBe(true);
  expect(contaDe('c1', { ...antiga, tipo: 'investimento' })?.fluxoDeCaixa).toBe(false);
  expect(contaDe('c1', { ...CONTA, tipo: 'investimento' })?.fluxoDeCaixa).toBe(true);
});

test('o estorno com um dia que não existe não estorna a compra', () => {
  expect(compraDe('a1', { ...COMPRA, estornadaEm: '2026-02-30' })?.estornadaEm).toBeNull();
});
