import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { comPrazo, FalhaDeRede } from './rede.ts';

describe('comPrazo', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  test('devolve a resposta que chega a tempo', async () => {
    await expect(comPrazo(Promise.resolve('casa1'), 1000)).resolves.toBe('casa1');
  });

  test('repassa a falha da promessa', async () => {
    await expect(comPrazo(Promise.reject(new Error('negado')), 1000)).rejects.toThrow('negado');
  });

  test('passado o prazo, é falha de rede', async () => {
    const espera = expect(comPrazo(new Promise(() => {}), 1000)).rejects.toBeInstanceOf(FalhaDeRede);
    await vi.advanceTimersByTimeAsync(1000);
    await espera;
  });
});
