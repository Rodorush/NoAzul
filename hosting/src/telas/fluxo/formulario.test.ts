import { describe, expect, test } from 'vitest';
import type { Item } from '../../casa/gravacao.ts';
import type { Categoria, Compra, Conta, Lancamento } from '../../regras/modelos.ts';
import {
  type Campos,
  camposDe,
  camposNovos,
  comTipo,
  dataValida,
  diaDoNovo,
  itemDe,
  opcoesDeCartao,
  opcoesDeCategoria,
  opcoesDeConta,
  opcoesDeTransferencia,
  podeSalvar,
  statusDe,
} from './formulario.ts';

const HOJE = '2026-12-10';

const conta = (id: string, resto: Partial<Conta> = {}): Conta => ({ id, nome: id, tipo: 'caixa', arquivada: false, fluxoDeCaixa: true, ...resto });
const CONTAS = [
  conta('banco'),
  conta('carteira'),
  conta('reserva', { tipo: 'investimento', fluxoDeCaixa: false }),
  conta('antiga', { arquivada: true }),
];

const mercado: Lancamento = {
  id: 'm1',
  data: '2026-12-08',
  descricao: 'Mercado',
  valorCentavos: -123456,
  status: 'realizado',
  natureza: 'despesa',
  origem: 'manual',
  conta: 'banco',
  categoria: 'casa',
  contraConta: null,
  recorrencia: null,
  cartao: null,
  captura: null,
};
const loja: Compra = {
  id: 'k1',
  cartao: 'azul',
  data: '2026-12-08',
  descricao: 'Loja',
  valorCentavos: -9000,
  parcelas: 3,
  categoria: null,
  origem: 'manual',
  captura: null,
  estornadaEm: '2026-12-09',
};
const lancamento = (resto: Partial<Lancamento> = {}): Item => ({ parte: 'lancamentos', valor: { ...mercado, ...resto } });
const compra = (resto: Partial<Compra> = {}): Item => ({ parte: 'compras', valor: { ...loja, ...resto } });

const novo = (campos: Partial<Campos>) => camposNovos({ data: HOJE, descricao: 'X', valor: '10', ...campos });
const gravaria = (campos: Partial<Campos>) => itemDe(novo(campos), 'n1', null, CONTAS, HOJE);

test.each([
  ['despesa', lancamento()],
  ['receita sem conta nem categoria', lancamento({ natureza: 'receita', valorCentavos: 100, conta: null, categoria: null })],
  ['previsto da recorrência', lancamento({ status: 'previsto', recorrencia: 'r1' })],
  ['aporte', lancamento({ natureza: 'transferencia', contraConta: 'reserva', categoria: null })],
  ['resgate', lancamento({ natureza: 'transferencia', valorCentavos: 5000, contraConta: 'reserva', categoria: null })],
  ['importado sem conta', lancamento({ origem: 'import', natureza: 'transferencia', conta: null, contraConta: 'reserva' })],
  ['do push', lancamento({ origem: 'captura', captura: 'x1' })],
  ['compra', compra()],
  ['compra do push', compra({ origem: 'captura', captura: 'x1', estornadaEm: null })],
])('abrir e salvar sem mexer grava o mesmo: %s', (_, item) => {
  expect(itemDe(camposDe(item), item.valor.id, item, CONTAS, HOJE)).toEqual(item);
});

describe('o que o formulário grava', () => {
  test('a despesa sai, a receita entra, e a compra sai do cartão', () => {
    expect(gravaria({ tipo: 'despesa', conta: 'banco' })).toMatchObject({ parte: 'lancamentos', valor: { id: 'n1', valorCentavos: -1000, conta: 'banco', origem: 'manual' } });
    expect(gravaria({ tipo: 'receita' })).toMatchObject({ valor: { natureza: 'receita', valorCentavos: 1000, conta: null } });
    expect(gravaria({ tipo: 'cartao', cartao: 'azul', parcelas: ' 12 ' })).toMatchObject({ parte: 'compras', valor: { id: 'n1', cartao: 'azul', valorCentavos: -1000, parcelas: 12, estornadaEm: null } });
  });

  test('a transferência não leva a categoria escolhida antes, e a despesa não leva o De e o Para', () => {
    const campos = { conta: 'carteira', categoria: 'casa', de: 'reserva', para: 'banco' };
    expect(gravaria({ ...campos, tipo: 'transferencia' })).toMatchObject({ valor: { conta: 'banco', contraConta: 'reserva', valorCentavos: 1000, categoria: null } });
    expect(gravaria({ ...campos, tipo: 'despesa' })).toMatchObject({ valor: { conta: 'carteira', contraConta: null, categoria: 'casa' } });
  });

  test('a descrição perde o espaço das pontas', () => {
    expect(gravaria({ descricao: '  Feira ' })).toMatchObject({ valor: { descricao: 'Feira' } });
  });

  test('no que veio do push e da planilha, só a categoria muda, e na compra também o estorno', () => {
    const campos = { valor: '1', descricao: 'Outra', data: HOJE, categoria: 'lazer' };
    const doPush = lancamento({ origem: 'captura' });
    expect(itemDe({ ...camposDe(doPush), ...campos }, 'm1', doPush, CONTAS, HOJE)).toEqual(lancamento({ origem: 'captura', categoria: 'lazer' }));
    const daLoja = compra({ origem: 'captura' });
    expect(itemDe({ ...camposDe(daLoja), ...campos, estornadaEm: null }, 'k1', daLoja, CONTAS, HOJE)).toEqual(compra({ origem: 'captura', categoria: 'lazer', estornadaEm: null }));
  });
});

test('sem escolha, o status segue a data', () => {
  expect(statusDe(novo({ data: '2026-12-11' }), HOJE)).toBe('previsto');
  expect(statusDe(novo({ data: HOJE }), HOJE)).toBe('realizado');
  expect(statusDe(novo({ data: '2026-12-11', status: 'realizado' }), HOJE)).toBe('realizado');
  expect(statusDe(novo({ data: '2026-12-01', status: 'previsto' }), HOJE)).toBe('previsto');
});

test('a conta escolhida vira a origem da transferência, menos quando já há uma', () => {
  expect(comTipo(novo({ conta: 'banco' }), 'transferencia')).toMatchObject({ tipo: 'transferencia', de: 'banco' });
  expect(comTipo(novo({ conta: 'banco', de: 'reserva' }), 'transferencia').de).toBe('reserva');
  expect(comTipo(novo({ conta: 'banco' }), 'receita').de).toBe('');
});

test('o lançamento novo nasce hoje, ou no primeiro dia do mês à vista', () => {
  expect(diaDoNovo('2026-12', HOJE)).toBe(HOJE);
  expect(diaDoNovo('2027-01', HOJE)).toBe('2027-01-01');
  expect(diaDoNovo('2026-11', HOJE)).toBe('2026-11-01');
});

describe('o Salvar', () => {
  test.each<[string, Partial<Campos>, boolean]>([
    ['com valor e descrição', {}, true],
    ['sem valor', { valor: '' }, false],
    ['com valor zero', { valor: '0,00' }, false],
    ['com texto no valor', { valor: 'dez' }, false],
    ['sem descrição', { descricao: ' ' }, false],
    ['sem data', { data: '' }, false],
    ['com o ano pela metade', { data: '0202-12-10' }, false],
    ['transferência sem o Para', { tipo: 'transferencia', de: 'banco' }, false],
    ['transferência para a mesma conta', { tipo: 'transferencia', de: 'banco', para: 'banco' }, false],
    ['transferência', { tipo: 'transferencia', de: 'banco', para: 'reserva' }, true],
    ['compra sem cartão', { tipo: 'cartao' }, false],
    ['compra', { tipo: 'cartao', cartao: 'azul' }, true],
    ['compra com parcelas demais', { tipo: 'cartao', cartao: 'azul', parcelas: '49' }, false],
    ['compra com parcelas em fração', { tipo: 'cartao', cartao: 'azul', parcelas: '1,5' }, false],
    ['compra com o dia do estorno vazio', { tipo: 'cartao', cartao: 'azul', estornadaEm: '' }, false],
  ])('%s', (_, campos, vale) => {
    expect(podeSalvar(novo(campos), null)).toBe(vale);
  });

  test('no que só muda a categoria, sempre', () => {
    const antiga = lancamento({ origem: 'import', descricao: '' });
    expect(podeSalvar(camposDe(antiga), antiga)).toBe(true);
    const doPush = compra({ origem: 'captura' });
    expect(podeSalvar({ ...camposDe(doPush), estornadaEm: '' }, doPush)).toBe(false);
  });
});

test('a data vai de 2000 a 2099, e tem de existir', () => {
  expect(['1999-12-31', '2000-01-01', '2099-12-31', '2100-01-01', '2026-02-30', ''].map(dataValida)).toEqual([false, true, true, false, false, false]);
});

describe('as opções', () => {
  const nomes = (opcoes: { nome: string }[]) => opcoes.map((o) => o.nome);

  test('a conta é do fluxo de caixa e ativa, ou a que o lançamento já tem', () => {
    expect(nomes(opcoesDeConta(CONTAS, null))).toEqual(['banco', 'carteira']);
    expect(nomes(opcoesDeConta(CONTAS, 'antiga'))).toEqual(['banco', 'carteira', 'antiga']);
  });

  test('a transferência tem todas as ativas, e diz qual está fora do fluxo', () => {
    expect(nomes(opcoesDeTransferencia(CONTAS, null))).toEqual(['banco', 'carteira', 'reserva (fora do fluxo)']);
    expect(nomes(opcoesDeTransferencia(CONTAS, 'antiga'))).toContain('antiga');
  });

  test('o cartão é ativo, ou o que a compra já tem', () => {
    const cartao = (id: string, arquivada: boolean) => ({ id, nome: id, contaDebito: 'banco', diaFechamento: 20, diaVencimento: 28, arquivada });
    const cartoes = [cartao('azul', false), cartao('velho', true)];
    expect(nomes(opcoesDeCartao(cartoes, null))).toEqual(['azul']);
    expect(nomes(opcoesDeCartao(cartoes, 'velho'))).toEqual(['azul', 'velho']);
  });

  test('a categoria vem seguida das subcategorias, sem as arquivadas', () => {
    const categoria = (id: string, mae: string | null = null, arquivada = false): Categoria => ({ id, nome: id, mae, arquivada });
    const todas = [
      categoria('Casa'), categoria('Luz', 'Casa'), categoria('Solta', 'sumiu'), categoria('Transporte'),
      categoria('Uber', 'Transporte'), categoria('Velha', null, true), categoria('Água', 'Casa', true),
    ];
    expect(nomes(opcoesDeCategoria(todas, null))).toEqual(['Casa', 'Casa › Luz', 'Transporte', 'Transporte › Uber', '(não encontrado) › Solta']);
    expect(nomes(opcoesDeCategoria(todas, 'Velha'))).toContain('Velha');
  });
});
