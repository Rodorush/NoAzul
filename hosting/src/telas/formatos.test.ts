import { expect, test } from 'vitest';
import { corDoSaldo, corDoValor, diaDaSemana, diaEHora, diaEMes, diaMesEAno, mesCurto, mesPorExtenso, reais } from './formatos.ts';

test('os centavos viram reais sem passar por fração', () => {
  const comum = (centavos: number) => reais(centavos).replaceAll('\u00a0', ' ');
  expect([0, -0, 5, -5, 50, 100, -100, 123456, -123456].map(comum)).toEqual([
    'R$ 0,00',
    'R$ 0,00',
    'R$ 0,05',
    '-R$ 0,05',
    'R$ 0,50',
    'R$ 1,00',
    '-R$ 1,00',
    'R$ 1.234,56',
    '-R$ 1.234,56',
  ]);
  // Dividido por 100, este já sairia com outros centavos.
  expect(comum(Number.MAX_SAFE_INTEGER)).toBe('R$ 90.071.992.547.409,91');
});

test('a cor é a do sinal: verde e vermelho no valor e no saldo real, azul e laranja na projeção, e nenhuma no zero', () => {
  expect([1, -1, 0].map(corDoValor)).toEqual(['entra', 'negativo', undefined]);
  expect([1, -1, 0].map((centavos) => corDoSaldo(centavos, false))).toEqual(['entra', 'negativo', undefined]);
  expect([1, -1, 0].map((centavos) => corDoSaldo(centavos, true))).toEqual(['noAzul', 'noLaranja', undefined]);
});

test('a hora do aviso é a de Brasília, com o dia dela', () => {
  expect(diaEHora(Date.parse('2026-12-21T02:30:00Z'))).toBe('20/12 23:30');
  expect(diaEHora(Date.parse('2026-12-21T03:05:00Z'))).toBe('21/12 00:05');
});

test('os dias e os meses como no app', () => {
  expect(diaEMes('2027-01-05')).toBe('05/01');
  expect(diaMesEAno('2027-01-05')).toBe('05/01/2027');
  expect(['2027-01-04', '2027-01-05', '2027-01-09', '2027-01-10'].map(diaDaSemana)).toEqual(['segunda', 'terça', 'sábado', 'domingo']);
  expect(mesPorExtenso('2027-01')).toBe('janeiro de 2027');
  expect(mesPorExtenso('2026-12')).toBe('dezembro de 2026');
  expect(['2026-12', '2027-01'].map(mesCurto)).toEqual(['dez', 'jan']);
});
