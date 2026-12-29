import { afterEach, expect, test, vi } from 'vitest';
import { VERSAO, versaoNoAr } from './versao.ts';

afterEach(() => vi.unstubAllGlobals());

const responder = (resposta: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(resposta));

test('a versão do build vem do git, sem o "v" da tag', () => {
  expect(VERSAO).toMatch(/^[0-9a-f]/);
  expect(VERSAO).not.toContain('sem git');
});

test('a versão no ar é a do arquivo que a publicação grava', async () => {
  responder(async () => Response.json({ versao: '0.2.0' }));
  expect(await versaoNoAr()).toBe('0.2.0');
  expect(fetch).toHaveBeenCalledWith('/versao.json', { cache: 'no-store' });
});

test('sem internet, ou sem o arquivo, não há versão a comparar', async () => {
  responder(() => Promise.reject(new TypeError('Failed to fetch')));
  expect(await versaoNoAr()).toBeNull();
  // Sem o arquivo, o Hosting entrega a própria página.
  responder(async () => new Response('<!doctype html>'));
  expect(await versaoNoAr()).toBeNull();
  responder(async () => Response.json({ versao: '0.2.0' }, { status: 503 }));
  expect(await versaoNoAr()).toBeNull();
  for (const corpo of [null, {}, { versao: 2 }]) {
    responder(async () => Response.json(corpo));
    expect(await versaoNoAr()).toBeNull();
  }
});
