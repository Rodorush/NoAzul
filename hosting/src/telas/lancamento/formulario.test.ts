import { describe, expect, test } from 'vitest';
import type { Item } from '../../casa/gravacao.ts';
import { SEM_FINAL } from '../../regras/finalDoCartao.ts';
import type { Cartao, Compra, Conta, Lancamento } from '../../regras/modelos.ts';
import {
  type Campos,
  camposDe,
  camposNovos,
  comTipo,
  itemDe,
  opcoesDeCartao,
  opcoesDeFinal,
  podeSalvar,
  statusDe,
} from './formulario.ts';

const HOJE = '2026-12-10';

const conta = (id: string, resto: Partial<Conta> = {}): Conta => ({
  id,
  nome: id,
  tipo: 'caixa',
  titular: 'p1',
  banco: null,
  arquivada: false,
  fluxoDeCaixa: true,
  mae: null,
  recebeCashback: false,
  chequeEspecialCentavos: null,
  ...resto,
});
const CONTAS = [
  conta('banco'),
  conta('carteira'),
  conta('reserva', { tipo: 'investimento', fluxoDeCaixa: false }),
  conta('antiga', { arquivada: true }),
];
const cartao = (id: string, finais: string[] = [], arquivada = false): Cartao => ({
  id,
  nome: id,
  titular: 'p1',
  banco: null,
  finais,
  limiteCentavos: null,
  contaDebito: 'banco',
  diaFechamento: 20,
  diaVencimento: 28,
  arquivada,
});
const CASA = { contas: CONTAS, cartoes: [cartao('azul'), cartao('duplo', ['1111', '2222']), cartao('unico', ['3333'])] };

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
  valorConfirmado: false,
};
const loja: Compra = {
  id: 'k1',
  cartao: 'azul',
  final: null,
  data: '2026-12-08',
  descricao: 'Loja',
  valorCentavos: -9000,
  parcelas: 3,
  categoria: null,
  origem: 'manual',
  captura: null,
  estornadaEm: '2026-12-09',
  foraDaMedia: false,
  prevista: false,
};
const lancamento = (resto: Partial<Lancamento> = {}): Item => ({ parte: 'lancamentos', valor: { ...mercado, ...resto } });
const compra = (resto: Partial<Compra> = {}): Item => ({ parte: 'compras', valor: { ...loja, ...resto } });

const novo = (campos: Partial<Campos>) => camposNovos({ data: HOJE, descricao: 'X', valor: '10', ...campos });
const gravaria = (campos: Partial<Campos>) => itemDe(novo(campos), 'n1', null, CASA, HOJE);

test.each([
  ['despesa', lancamento()],
  ['receita sem conta nem categoria', lancamento({ natureza: 'receita', valorCentavos: 100, conta: null, categoria: null })],
  ['previsto da recorrência', lancamento({ status: 'previsto', recorrencia: 'r1' })],
  ['previsto confirmado', lancamento({ status: 'previsto', valorConfirmado: true })],
  ['aporte', lancamento({ natureza: 'transferencia', contraConta: 'reserva', categoria: null })],
  ['resgate', lancamento({ natureza: 'transferencia', valorCentavos: 5000, contraConta: 'reserva', categoria: null })],
  ['importado sem conta', lancamento({ origem: 'import', natureza: 'transferencia', conta: null, contraConta: 'reserva' })],
  ['do push', lancamento({ origem: 'captura', captura: 'x1' })],
  ['compra', compra()],
  ['compra do push', compra({ origem: 'captura', captura: 'x1', estornadaEm: null })],
  ['compra à vista fora da média', compra({ parcelas: 1, foraDaMedia: true })],
  ['compra prevista', compra({ prevista: true, estornadaEm: null })],
  ['compra prevista atrasada', compra({ prevista: true, estornadaEm: null, data: '2026-01-05' })],
  ['compra com o final', compra({ cartao: 'duplo', final: '2222' })],
  ['compra sem final no cartão que tem mais de um', compra({ cartao: 'duplo' })],
  ['compra sem final no cartão que ficou com um só', compra({ cartao: 'unico' })],
  ['compra com o final que saiu do cadastro', compra({ cartao: 'duplo', final: '9999' })],
  ['compra do push com o final que saiu do cadastro', compra({ cartao: 'unico', final: '9999', origem: 'captura', captura: 'x1' })],
])('abrir e salvar sem mexer grava o mesmo: %s', (_, item) => {
  expect(itemDe(camposDe(item), item.valor.id, item, CASA, HOJE)).toEqual(item);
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

  test('no que veio do push e da planilha, só a categoria muda, e na compra também o estorno e a marca da média', () => {
    const campos = { valor: '1', descricao: 'Outra', data: HOJE, categoria: 'lazer' };
    const doPush = lancamento({ origem: 'captura' });
    expect(itemDe({ ...camposDe(doPush), ...campos }, 'm1', doPush, CASA, HOJE)).toEqual(lancamento({ origem: 'captura', categoria: 'lazer' }));
    const daLoja = compra({ origem: 'captura' });
    expect(itemDe({ ...camposDe(daLoja), ...campos, estornadaEm: null }, 'k1', daLoja, CASA, HOJE)).toEqual(compra({ origem: 'captura', categoria: 'lazer', estornadaEm: null }));
    const aVista = compra({ origem: 'captura', parcelas: 1 });
    expect(itemDe({ ...camposDe(aVista), ...campos, foraDaMedia: true }, 'k1', aVista, CASA, HOJE)).toEqual(compra({ origem: 'captura', parcelas: 1, categoria: 'lazer', foraDaMedia: true }));
  });

  test('o final é o escolhido ou o único do cartão, e o da compra do push não muda', () => {
    const comFinal = (campos: Partial<Campos>) => gravaria({ tipo: 'cartao', ...campos }).valor;
    expect(comFinal({ cartao: 'duplo', final: '2222' })).toMatchObject({ final: '2222' });
    expect(comFinal({ cartao: 'duplo', final: SEM_FINAL })).toMatchObject({ final: null });
    expect(comFinal({ cartao: 'unico' })).toMatchObject({ final: '3333' });
    expect(comFinal({ cartao: 'azul' })).toMatchObject({ final: null });
    const doPush = compra({ cartao: 'duplo', final: '1111', origem: 'captura', captura: 'x1' });
    expect(itemDe({ ...camposDe(doPush), final: '2222' }, 'k1', doPush, CASA, HOJE).valor).toMatchObject({ final: '1111' });
  });

  test('o final que saiu do cadastro não passa para outro cartão', () => {
    const antiga = compra({ cartao: 'duplo', final: '9999' });
    const noOutro = { ...camposDe(antiga), cartao: 'azul' };
    expect(itemDe(noOutro, 'k1', antiga, CASA, HOJE).valor).toMatchObject({ cartao: 'azul', final: null });
    expect(opcoesDeFinal(noOutro, antiga, CASA.cartoes)).toEqual([]);
  });

  test('a marca da média só vai na compra à vista', () => {
    const marcada = (parcelas: string) => gravaria({ tipo: 'cartao', cartao: 'azul', parcelas, foraDaMedia: true }).valor;
    expect(marcada('1')).toMatchObject({ parcelas: 1, foraDaMedia: true });
    expect(marcada('2')).toMatchObject({ parcelas: 2, foraDaMedia: false });
  });
});

describe('a compra prevista', () => {
  const futura = { tipo: 'cartao', cartao: 'azul', data: '2099-01-10' } as const;

  test('sem escolha, a de data futura é prevista, e a de hoje, feita', () => {
    expect(gravaria(futura)).toMatchObject({ valor: { prevista: true } });
    expect(gravaria({ ...futura, data: HOJE })).toMatchObject({ valor: { prevista: false } });
    expect(gravaria({ ...futura, data: HOJE, status: 'previsto' })).toMatchObject({ valor: { prevista: true } });
    expect(gravaria({ ...futura, status: 'realizado' })).toMatchObject({ valor: { prevista: false } });
  });

  test('a feita que passa a prevista perde o estorno, mesmo com o dia dele vazio', () => {
    const daLoja = compra();
    for (const estornadaEm of ['2026-12-09', '']) {
      const campos: Campos = { ...camposDe(daLoja), status: 'previsto', estornadaEm };
      expect(podeSalvar(campos, daLoja, CASA.cartoes)).toBe(true);
      expect(itemDe(campos, 'k1', daLoja, CASA, HOJE)).toEqual(compra({ prevista: true, estornadaEm: null }));
    }
  });

  test('a do push nunca fica prevista', () => {
    const doPush = compra({ origem: 'captura', captura: 'x1' });
    expect(itemDe({ ...camposDe(doPush), status: 'previsto' }, 'k1', doPush, CASA, HOJE)).toMatchObject({ valor: { prevista: false } });
  });
});

test('o valor confirmado só vai no previsto', () => {
  const item = lancamento({ status: 'previsto', valorConfirmado: true });
  const gravado = (campos: Partial<Campos>) => itemDe({ ...camposDe(item), ...campos }, item.valor.id, item, CASA, HOJE)?.valor;
  expect(gravado({})).toMatchObject({ status: 'previsto', valorConfirmado: true });
  expect(gravado({ status: 'realizado' })).toMatchObject({ status: 'realizado', valorConfirmado: false });
  expect(gravado({ valorConfirmado: false })).toMatchObject({ status: 'previsto', valorConfirmado: false });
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
    ['compra sem dizer o final', { tipo: 'cartao', cartao: 'duplo' }, false],
    ['compra com o final', { tipo: 'cartao', cartao: 'duplo', final: '1111' }, true],
    ['compra sem final nenhum', { tipo: 'cartao', cartao: 'duplo', final: SEM_FINAL }, true],
    ['compra no cartão de um final só', { tipo: 'cartao', cartao: 'unico' }, true],
    ['compra com parcelas demais', { tipo: 'cartao', cartao: 'azul', parcelas: '49' }, false],
    ['compra com parcelas em fração', { tipo: 'cartao', cartao: 'azul', parcelas: '1,5' }, false],
    ['compra com o dia do estorno vazio', { tipo: 'cartao', cartao: 'azul', estornadaEm: '' }, false],
  ])('%s', (_, campos, vale) => {
    expect(podeSalvar(novo(campos), null, CASA.cartoes)).toBe(vale);
  });

  test('no que só muda a categoria, sempre', () => {
    const antiga = lancamento({ origem: 'import', descricao: '' });
    expect(podeSalvar(camposDe(antiga), antiga, CASA.cartoes)).toBe(true);
    const doPush = compra({ origem: 'captura' });
    expect(podeSalvar({ ...camposDe(doPush), estornadaEm: '' }, doPush, CASA.cartoes)).toBe(false);
  });
});

describe('as opções', () => {
  const nomes = (opcoes: { nome: string }[]) => opcoes.map((o) => o.nome);

  test('o cartão é ativo, ou o que a compra já tem', () => {
    const cartoes = [cartao('azul'), cartao('velho', [], true)];
    expect(nomes(opcoesDeCartao(cartoes, null))).toEqual(['azul']);
    expect(nomes(opcoesDeCartao(cartoes, 'velho'))).toEqual(['azul', 'velho']);
  });

  test('o final se escolhe no cartão com mais de um e, na compra já gravada, também no que só tem um', () => {
    const finais = (original: Item | null, campos = {}) => nomes(opcoesDeFinal(novo({ tipo: 'cartao', ...campos }), original, CASA.cartoes));
    expect(finais(null)).toEqual([]);
    expect(finais(null, { cartao: 'unico' })).toEqual([]);
    expect(finais(null, { cartao: 'duplo' })).toEqual(['1111', '2222', 'Sem final']);
    expect(finais(compra({ cartao: 'unico', final: '9999' }), { cartao: 'unico' })).toEqual(['3333', '9999', 'Sem final']);
    // A gravada sem final pode ganhar o único do cartão, e a que o tem, voltar a ficar sem ele.
    expect(finais(compra({ cartao: 'unico' }), { cartao: 'unico' })).toEqual(['3333', 'Sem final']);
    expect(finais(compra({ cartao: 'unico', final: '3333' }), { cartao: 'unico' })).toEqual(['3333', 'Sem final']);
  });
});
