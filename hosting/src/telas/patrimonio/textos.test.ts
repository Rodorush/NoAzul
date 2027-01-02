import { expect, test } from 'vitest';
import type { Conta } from '../../regras/modelos.ts';
import { detalheDa, textoSemConferencia } from './textos.ts';

const cofre: Conta = {
  id: 'cofre', nome: 'Cofre', tipo: 'investimento', titular: 'p1', banco: null, arquivada: false,
  fluxoDeCaixa: false, mae: null, recebeCashback: false, chequeEspecialCentavos: null,
};
const detalhe = (conta: Partial<Conta>, conferidaEm: string | null) =>
  detalheDa({ conta: { ...cofre, ...conta }, conferidaEm, esperadoNoBanco: null, movidoHoje: 0 });

test('o detalhe diz se a conta está no fluxo de caixa e de quando é o saldo', () => {
  expect(detalhe({}, '2026-12-05')).toBe('conferida em 05/12');
  expect(detalhe({ fluxoDeCaixa: true }, '2026-12-05')).toBe('no fluxo de caixa · conferida em 05/12');
  expect(detalhe({ arquivada: true }, '2026-12-05')).toBe('arquivada · conferida em 05/12');
  expect(detalhe({}, null)).toBe('sem conferência');
});

test('o aviso conta as que estão fora da soma', () => {
  expect(textoSemConferencia(0)).toBeNull();
  expect(textoSemConferencia(1)).toBe('1 conta sem conferência está fora da soma.');
  expect(textoSemConferencia(3)).toBe('3 contas sem conferência estão fora da soma.');
});
