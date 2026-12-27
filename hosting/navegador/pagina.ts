import { type BrowserContext, expect, type Page, test as base } from '@playwright/test';
import { limpar } from './emuladores.ts';

/** A estatística de uso que a biblioteca de login do Google às vezes manda. Fica barrada, e o login não precisa dela. */
const ESTATISTICA_DO_GOOGLE = 'https://apis.google.com/js/gen_204';
const EMULADORES = 'http://127.0.0.1:9099 http://127.0.0.1:8080';

/** Soma os endereços dos emuladores à política de segurança da página, e só isso: o resto é o que vai ao ar. */
async function liberarEmuladores(contexto: BrowserContext) {
  await contexto.route('http://127.0.0.1:5000/', async (rota) => {
    const resposta = await rota.fetch();
    const politica = resposta.headers()['content-security-policy'] ?? '';
    const somada = politica
      .replace(/connect-src /, `connect-src ${EMULADORES} `)
      .replace(/frame-src /, `frame-src ${EMULADORES} `);
    await rota.fulfill({ response: resposta, headers: { ...resposta.headers(), 'content-security-policy': somada } });
  });
}

/** As bases vazias, e o que saiu no console. Nenhum teste pode esbarrar na política de segurança. */
export const test = base.extend<{ console_: string[] }>({
  console_: [
    async ({ context, page }, usar) => {
      const linhas: string[] = [];
      page.on('console', (m) => linhas.push(m.text()));
      await limpar();
      await liberarEmuladores(context);
      await usar(linhas);
      const barradas = linhas.filter((l) => /content security policy/i.test(l) && !l.includes(ESTATISTICA_DO_GOOGLE));
      expect(barradas).toEqual([]);
    },
    { auto: true },
  ],
});

export const botaoEntrar = (page: Page) => page.getByRole('button', { name: 'Entrar com Google' });

export async function entrar(page: Page, nome: string) {
  await page.goto('/');
  await escolherConta(page, nome);
}

/** Clica em Entrar e escolhe [nome] na janela do emulador. */
export async function escolherConta(page: Page, nome: string) {
  const abrindo = page.waitForEvent('popup');
  await botaoEntrar(page).click();
  const janela = await abrindo;
  // A lista de contas aparece antes de o script da janela carregar, e o clique dado nesse intervalo se perde.
  await janela.waitForLoadState('load');
  await janela.getByText(`${nome.toLowerCase()}@exemplo.com`).click();
}

/** Se a página inteira cabe na largura da tela, sem rolar para o lado. */
export const cabe = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
