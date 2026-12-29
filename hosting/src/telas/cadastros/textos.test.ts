import { describe, expect, test } from 'vitest';
import type { Cadastros } from '../../regras/cadastros.ts';
import type { Cartao, Conta } from '../../regras/modelos.ts';
import { linhasDe, oQueFalta } from './textos.ts';

const conta = (id: string, nome: string, resto: Partial<Conta> = {}): Conta => ({
  id,
  nome,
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
const cartao = (id: string, resto: Partial<Cartao> = {}): Cartao => ({
  id,
  nome: id,
  titular: 'ana',
  banco: null,
  finais: [],
  limiteCentavos: null,
  contaDebito: 'c1',
  diaFechamento: 3,
  diaVencimento: 10,
  arquivada: false,
  ...resto,
});
const categoria = (id: string, mae: string | null = null, arquivada = false) => ({ id, nome: id, mae, arquivada });

const CASA: Cadastros = {
  pessoas: [
    { id: 'ana', nome: 'Ana', nomeCompleto: null, entrouNoApp: true, arquivada: false },
    { id: 'bia', nome: 'Bia', nomeCompleto: null, entrouNoApp: false, arquivada: false },
    { id: 'caio', nome: 'Caio', nomeCompleto: null, entrouNoApp: false, arquivada: true },
  ],
  contas: [
    conta('c1', 'Corrente', { banco: 'inter' }),
    conta('c2', 'Reserva', { tipo: 'investimento', fluxoDeCaixa: false }),
    conta('c3', 'Carteira', { titular: 'sumiu', arquivada: true }),
    conta('c4', 'Cofre', { tipo: 'investimento', fluxoDeCaixa: false, mae: 'c3' }),
  ],
  cartoes: [cartao('Azul', { banco: 'bb', finais: ['0001', '5678'] }), cartao('Verde', { titular: 'bia', contaDebito: 'sumiu' })],
  categorias: [
    categoria('Lazer'),
    categoria('Transporte'),
    categoria('Uber', 'Transporte'),
    categoria('Ônibus', 'Transporte', true),
    categoria('Velha', null, true),
    categoria('Ativa da velha', 'Velha'),
    categoria('Sozinha', null, true),
    categoria('Órfã', 'sumiu'),
  ],
};

const linhas = (parte: Parameters<typeof linhasDe>[0], comArquivados = false) =>
  linhasDe(parte, CASA, comArquivados).map((l) => `${l.sub ? '  ' : ''}${l.cadastro.valor.nome}: ${l.detalhe}`);

describe('a linha', () => {
  test('da pessoa diz o que ela tem ativo e se entrou no app', () => {
    expect(linhas('pessoas')).toEqual(['Ana: 3 contas · 1 cartão · Entrou no app', 'Bia: Nenhuma conta · 1 cartão · Ainda não entrou no app']);
    expect(linhas('pessoas', true)[2]).toBe('Caio: Arquivado · Nenhuma conta · Ainda não entrou no app');
  });

  test('da conta diz a mãe, o tipo, o titular, o banco e se está no fluxo', () => {
    expect(linhas('contas', true)).toEqual([
      'Corrente: Conta corrente · Ana · Inter · no fluxo de caixa',
      'Reserva: Investimento · Ana',
      'Carteira: Arquivado · Conta corrente · (não encontrado) · no fluxo de caixa',
      '  Cofre: Subconta de Carteira · Investimento · Ana',
    ]);
    // A mãe arquivada continua à vista enquanto tiver subconta ativa.
    expect(linhas('contas')).toEqual(linhas('contas', true));
    const semCofre = { ...CASA, contas: CASA.contas.slice(0, 3) };
    expect(linhasDe('contas', semCofre, false)).toHaveLength(2);
  });

  test('da conta fora do fluxo diz o saldo dela, se já foi conferida', () => {
    const comSaldo = (conta: Conta, esperadoNoBanco: number | null) =>
      [conta.id, { conta, esperadoNoBanco, conferidaEm: null, movidoHoje: 0 }] as const;
    const saldos = new Map([comSaldo(CASA.contas[1], -12_34), comSaldo(CASA.contas[3], null)]);
    const detalhes = linhasDe('contas', CASA, false, saldos).map((l) => l.detalhe.replace(/\s/g, ' '));
    expect(detalhes[1]).toBe('Investimento · Ana · saldo de -R$ 12,34');
    expect(detalhes[3]).toBe('Subconta de Carteira · Investimento · Ana');
  });

  test('do cartão diz o banco, o titular, os dias, o débito e os finais', () => {
    expect(linhas('cartoes')).toEqual([
      'Azul: Banco do Brasil · Ana · fecha dia 3, vence dia 10 · débito em Corrente · finais 0001, 5678',
      'Verde: Bia · fecha dia 3, vence dia 10 · débito em (não encontrado)',
    ]);
  });

  test('da subcategoria vem logo abaixo da categoria, e a arquivada fica enquanto tiver subcategoria ativa', () => {
    expect(linhas('categorias')).toEqual([
      'Lazer: Categoria',
      'Transporte: Categoria',
      '  Uber: Subcategoria de Transporte',
      'Velha: Arquivado · Categoria',
      '  Ativa da velha: Subcategoria de Velha',
      '  Órfã: Subcategoria de (não encontrado)',
    ]);
    expect(linhas('categorias', true)).toHaveLength(CASA.categorias.length);
    expect(linhas('categorias', true)).toContain('  Ônibus: Arquivado · Subcategoria de Transporte');
  });
});

test('a conta pede uma pessoa ativa, e o cartão, também uma conta corrente ativa no fluxo', () => {
  const semPessoa = { ...CASA, pessoas: CASA.pessoas.slice(2) };
  const semConta = { ...CASA, contas: CASA.contas.slice(1) };
  expect(['pessoas', 'contas', 'cartoes', 'categorias'].map((p) => oQueFalta(p as 'pessoas', semPessoa) !== null)).toEqual([false, true, true, false]);
  expect(oQueFalta('contas', semConta)).toBeNull();
  expect(oQueFalta('cartoes', semConta)).toContain('uma conta corrente no fluxo de caixa');
  expect(oQueFalta('cartoes', CASA)).toBeNull();
});
