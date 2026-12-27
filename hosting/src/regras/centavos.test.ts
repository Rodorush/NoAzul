import { expect, test } from 'vitest';
import { dividir } from './centavos.ts';

test('a divisão corta a fração em direção ao zero, como a do Long', () => {
  expect(dividir(-10_000, 3)).toBe(-3_333);
  expect(dividir(10_000, 3)).toBe(3_333);
  expect(dividir(-9_000, 3)).toBe(-3_000);
});

test('a divisão nunca dá zero negativo', () => {
  expect(dividir(-1, 3)).toBe(0);
  expect(dividir(0, -3)).toBe(0);
});
