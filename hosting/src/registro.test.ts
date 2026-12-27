import { afterEach, expect, test, vi } from 'vitest';
import { registrarFalha } from './registro.ts';

afterEach(() => void vi.restoreAllMocks());

test('o console recebe o lugar e o código, sem a mensagem do erro', () => {
  const console_ = vi.spyOn(console, 'warn').mockImplementation(() => {});
  registrarFalha('casaDe', Object.assign(new Error('ana@exemplo.com sem acesso'), { code: 'permission-denied' }));
  registrarFalha('ligar', new Error('ana@exemplo.com'));
  expect(console_.mock.calls).toEqual([['casaDe: permission-denied'], ['ligar: erro sem código']]);
});
