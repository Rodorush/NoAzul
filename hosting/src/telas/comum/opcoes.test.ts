import { expect, test } from 'vitest';
import type { Categoria, Conta } from '../../regras/modelos.ts';
import { opcoesDeCategoria, opcoesDeConta, opcoesDeTransferencia } from './opcoes.ts';

const nomes = (opcoes: { nome: string }[]) => opcoes.map((o) => o.nome);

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
const contas = [
  conta('banco'),
  conta('carteira'),
  conta('reserva', { tipo: 'investimento', fluxoDeCaixa: false }),
  conta('antiga', { arquivada: true }),
];

test('a conta é do fluxo de caixa e ativa, ou a que o item já tem', () => {
  expect(nomes(opcoesDeConta(contas, null))).toEqual(['banco', 'carteira']);
  expect(nomes(opcoesDeConta(contas, 'antiga'))).toEqual(['banco', 'carteira', 'antiga']);
  expect(nomes(opcoesDeConta(contas, 'reserva'))).toEqual(['banco', 'carteira', 'reserva']);
  const caixinha = conta('caixinha', { tipo: 'investimento', mae: 'banco' });
  expect(nomes(opcoesDeConta([...contas, caixinha], null))).toEqual(['banco', 'carteira', 'banco › caixinha']);
});

test('a transferência tem todas as ativas, e diz qual está fora do fluxo', () => {
  expect(nomes(opcoesDeTransferencia(contas, null))).toEqual(['banco', 'carteira', 'reserva (fora do fluxo)']);
  expect(nomes(opcoesDeTransferencia(contas, 'antiga'))).toContain('antiga');
  const cofre = conta('cofre', { tipo: 'investimento', fluxoDeCaixa: false, mae: 'banco' });
  expect(nomes(opcoesDeTransferencia([...contas, cofre], null))).toContain('banco › cofre (fora do fluxo)');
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
