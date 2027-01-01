import { describe, expect, test } from 'vitest';
import type { Cadastro, Cadastros } from '../../regras/cadastros.ts';
import type { Cartao, Conta, Pessoa } from '../../regras/modelos.ts';
import {
  acharCadastro,
  bancoDos,
  cadastroDe,
  type Campos,
  camposDe,
  camposNovos,
  contasDeDebito,
  contasMaes,
  diaDigitado,
  maes,
  mudaAFatura,
  noFluxo,
  podeSalvar,
  titulares,
} from './formulario.ts';

const pessoa = (id: string, resto: Partial<Pessoa> = {}): Pessoa => ({
  id,
  nome: id,
  nomeCompleto: null,
  entrouNoApp: false,
  arquivada: false,
  ...resto,
});
const conta = (id: string, resto: Partial<Conta> = {}): Conta => ({
  id,
  nome: id,
  tipo: 'caixa',
  titular: 'ana',
  banco: null,
  arquivada: false,
  fluxoDeCaixa: true,
  mae: null,
  recebeCashback: false,
  chequeEspecialCentavos: null,
  ...resto,
});
const azul: Cartao = {
  id: 'azul',
  nome: 'Azul',
  titular: 'ana',
  banco: 'bb',
  finais: ['0001', '5678'],
  limiteCentavos: 500000,
  contaDebito: 'corrente',
  diaFechamento: 20,
  diaVencimento: 28,
  arquivada: true,
};
const categoria = (id: string, mae: string | null = null, arquivada = false) => ({ id, nome: id, mae, arquivada });

const CASA: Cadastros = {
  pessoas: [pessoa('ana', { entrouNoApp: true }), pessoa('bia', { arquivada: true, nomeCompleto: 'Bia Exemplo' })],
  contas: [
    conta('corrente', { banco: 'inter', chequeEspecialCentavos: 150000 }),
    conta('antiga', { arquivada: true }),
    conta('paralela', { fluxoDeCaixa: false }),
    conta('reserva', { tipo: 'investimento', fluxoDeCaixa: false }),
    conta('cofre', { tipo: 'investimento', fluxoDeCaixa: false, mae: 'antiga', recebeCashback: true }),
  ],
  cartoes: [azul],
  categorias: [categoria('transporte'), categoria('uber', 'transporte'), categoria('velha', null, true)],
};
const com = (campos: Partial<Campos>): Campos => ({ ...camposNovos(CASA), nome: 'Novo', ...campos });
const ids = (opcoes: { id: string }[]) => opcoes.map((o) => o.id);

test('salvar sem mudar nada devolve cada cadastro como estava', () => {
  const todos: Cadastro[] = [
    ...CASA.pessoas.map((valor): Cadastro => ({ parte: 'pessoas', valor })),
    ...CASA.contas.map((valor): Cadastro => ({ parte: 'contas', valor })),
    ...CASA.cartoes.map((valor): Cadastro => ({ parte: 'cartoes', valor })),
    ...CASA.categorias.map((valor): Cadastro => ({ parte: 'categorias', valor })),
  ];
  for (const c of todos) {
    expect(acharCadastro(CASA, c.parte, c.valor.id)).toEqual(c);
    expect(podeSalvar(c.parte, camposDe(c))).toBe(true);
    expect(cadastroDe(c.parte, camposDe(c), c.valor.id, c, CASA)).toEqual(c);
  }
  expect(acharCadastro(CASA, 'pessoas', 'corrente')).toBeNull();
});

test('a subconta fica dentro de uma conta corrente ativa, ou da que ela já tem', () => {
  expect(ids(contasMaes(CASA, null))).toEqual(['corrente', 'paralela']);
  expect(ids(contasMaes(CASA, 'antiga'))).toEqual(['corrente', 'antiga', 'paralela']);
  const contaDe = (campos: Partial<Campos>) => cadastroDe('contas', com(campos), 'x', null, CASA).valor;
  expect(contaDe({ tipo: 'investimento', contaMae: 'corrente' })).toMatchObject({ mae: 'corrente', fluxoDeCaixa: false });
  expect(contaDe({ tipo: 'investimento' })).toMatchObject({ mae: null });
  // Ao voltar o tipo para conta corrente, a mãe escolhida antes não vai.
  expect(contaDe({ tipo: 'caixa', contaMae: 'corrente' })).toMatchObject({ mae: null });
});

test('só a subconta leva a marca do cashback', () => {
  const recebe = (campos: Partial<Campos>) => cadastroDe('contas', com({ ...campos, recebeCashback: true }), 'x', null, CASA).valor;
  expect(recebe({ tipo: 'investimento', contaMae: 'corrente' })).toMatchObject({ recebeCashback: true });
  expect(recebe({ tipo: 'investimento' })).toMatchObject({ recebeCashback: false });
  expect(recebe({ tipo: 'caixa', contaMae: 'corrente' })).toMatchObject({ recebeCashback: false });
});

test('o cheque especial é um valor maior que zero ou nada, e só a conta corrente o leva', () => {
  const digitado = (chequeEspecial: string, campos: Partial<Campos> = {}) => com({ ...campos, chequeEspecial });
  const pode = (campos: Campos) => podeSalvar('contas', campos);
  expect(['', '  ', '1.500,00', '0,01'].map((texto) => pode(digitado(texto)))).toEqual([true, true, true, true]);
  expect(['0', '0,00', '-1', 'mil', '1,234'].map((texto) => pode(digitado(texto)))).toEqual([false, false, false, false, false]);
  const gravado = (campos: Campos) => cadastroDe('contas', campos, 'x', null, CASA).valor;
  expect(gravado(digitado('1.500,00'))).toMatchObject({ chequeEspecialCentavos: 150000 });
  expect(gravado(digitado(' '))).toMatchObject({ chequeEspecialCentavos: null });
  // O que ficou no campo, escondido, não trava nem vai no investimento.
  expect(pode(digitado('mil', { tipo: 'investimento' }))).toBe(true);
  expect(gravado(digitado('1.500,00', { tipo: 'investimento' }))).toMatchObject({ chequeEspecialCentavos: null });
});

test('o nome vai sem espaço nas pontas, e o nome completo vazio não vai', () => {
  const campos = com({ nome: '  Dani ', nomeCompleto: '  ' });
  expect(cadastroDe('pessoas', campos, 'x', null, CASA)).toEqual({ parte: 'pessoas', valor: pessoa('x', { nome: 'Dani' }) });
});

describe('o que já vem preenchido', () => {
  test('o titular e a conta de débito, quando só há um', () => {
    expect(camposNovos(CASA)).toMatchObject({ titular: 'ana', contaDebito: 'corrente' });
    const dois: Cadastros = { ...CASA, pessoas: [...CASA.pessoas, pessoa('dani')], contas: [...CASA.contas, conta('outra')] };
    expect(camposNovos(dois)).toMatchObject({ titular: '', contaDebito: '' });
    expect(camposNovos({ ...CASA, pessoas: [], contas: [] })).toMatchObject({ titular: '', contaDebito: '' });
  });

  test('a marca do fluxo segue o tipo até ser tocada', () => {
    expect(noFluxo(com({}))).toBe(true);
    expect(noFluxo(com({ tipo: 'investimento' }))).toBe(false);
    expect(noFluxo(com({ tipo: 'investimento', fluxoDeCaixa: true }))).toBe(true);
    expect(noFluxo(com({ fluxoDeCaixa: false }))).toBe(false);
  });

  test('o banco do cartão segue o da conta de débito até ser tocado', () => {
    expect(bancoDos(com({}), CASA)).toBe('inter');
    expect(bancoDos(com({ contaDebito: '' }), CASA)).toBe('');
    expect(bancoDos(com({ banco: '' }), CASA)).toBe('');
    expect(bancoDos(com({ banco: 'xp' }), CASA)).toBe('xp');
    const { banco: _, ...semBanco } = azul;
    expect(bancoDos(camposDe({ parte: 'cartoes', valor: { ...semBanco, banco: null } }), CASA)).toBe('');
  });
});

describe('o que falta para salvar', () => {
  const pronto = { diaFechamento: '3', diaVencimento: '10', finais: '0001' };

  test.each<[Parameters<typeof podeSalvar>[0], Partial<Campos>, boolean]>([
    ['pessoas', { nome: ' ' }, false],
    ['pessoas', { nome: 'n'.repeat(61) }, false],
    ['pessoas', { nomeCompleto: 'n'.repeat(101) }, false],
    ['contas', {}, true],
    ['contas', { titular: '' }, false],
    ['cartoes', pronto, true],
    ['cartoes', { ...pronto, finais: '' }, true],
    ['cartoes', { ...pronto, finais: '12' }, false],
    ['cartoes', { ...pronto, limite: '5.000,00' }, true],
    ['cartoes', { ...pronto, limite: '0' }, false],
    ['cartoes', { ...pronto, limite: 'muito' }, false],
    ['cartoes', { ...pronto, titular: '' }, false],
    ['cartoes', { ...pronto, contaDebito: '' }, false],
    ['cartoes', { ...pronto, diaFechamento: '' }, false],
    ['cartoes', { ...pronto, diaVencimento: '32' }, false],
    ['categorias', {}, true],
  ])('%s com %j: %s', (parte, campos, pode) => {
    expect(podeSalvar(parte, com(campos))).toBe(pode);
  });

  test('o dia digitado vai de 1 a 31', () => {
    expect(['1', ' 03 ', '31', '0', '32', '003', '1,5', 'x', ''].map(diaDigitado)).toEqual([1, 3, 31, null, null, null, null, null, null]);
  });
});

test('o aviso da troca de fatura só vale no cartão gravado, com os dois dias válidos e um diferente', () => {
  const gravado: Cadastro = { parte: 'cartoes', valor: azul };
  const iguais = camposDe(gravado);
  expect(mudaAFatura(iguais, gravado)).toBe(false);
  expect(mudaAFatura({ ...iguais, diaFechamento: '5' }, gravado)).toBe(true);
  expect(mudaAFatura({ ...iguais, diaVencimento: '5' }, gravado)).toBe(true);
  expect(mudaAFatura({ ...iguais, diaVencimento: '' }, gravado)).toBe(false);
  expect(mudaAFatura({ ...iguais, diaFechamento: '5' }, null)).toBe(false);
});

test('o banco do cartão só muda a fatura quando muda o dia em que ela fecha', () => {
  const de = (banco: Cartao['banco']): Cadastro => ({ parte: 'cartoes', valor: { ...azul, banco } });
  const troca = (antes: Cartao['banco'], depois: Cartao['banco']) =>
    mudaAFatura({ ...camposDe(de(antes)), banco: depois ?? '' }, de(antes));
  expect(troca(null, 'inter')).toBe(true);
  expect(troca('inter', null)).toBe(true);
  expect(troca('inter', 'nubank')).toBe(true);
  expect(troca('inter', 'inter')).toBe(false);
  expect(troca(null, 'nubank')).toBe(false);
  expect(troca('nubank', 'mercadopago')).toBe(false);
});

test('as opções são só do que está ativo, mais o que já estava escolhido', () => {
  expect(ids(titulares(CASA, null))).toEqual(['ana']);
  expect(ids(titulares(CASA, 'bia'))).toEqual(['ana', 'bia']);
  expect(ids(contasDeDebito(CASA, null))).toEqual(['corrente']);
  expect(ids(contasDeDebito(CASA, 'antiga'))).toEqual(['corrente', 'antiga']);
  // A que saiu do fluxo não volta: a fatura não pode mais ser debitada nela.
  expect(ids(contasDeDebito(CASA, 'paralela'))).toEqual(['corrente']);
  expect(ids(maes(CASA, 'nova', null))).toEqual(['transporte']);
  expect(ids(maes(CASA, 'uber', 'velha'))).toEqual(['transporte', 'velha']);
  // Nenhuma categoria fica dentro dela mesma.
  expect(ids(maes(CASA, 'transporte', null))).toEqual([]);
});
