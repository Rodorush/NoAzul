import { type BrowserContext, expect, type Page, test as base } from '@playwright/test';
import { limpar } from './emuladores.ts';

/** A estatística de uso que a biblioteca de login do Google às vezes manda. Fica barrada, e o login não precisa dela. */
const ESTATISTICA_DO_GOOGLE = 'https://apis.google.com/js/gen_204';
const EMULADORES = 'http://127.0.0.1:9099 http://127.0.0.1:8080';

/** Soma os endereços dos emuladores à política de segurança da página, e só isso: o resto é o que vai ao ar. */
export async function liberarEmuladores(contexto: BrowserContext) {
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

/* A lista do mês, os painéis e a barra, para os testes do que a página grava. */

export const linhas = (page: Page) => page.getByRole('table').getByRole('row').filter({ has: page.getByRole('cell') });
export const linha = (page: Page, texto: string | RegExp) => linhas(page).filter({ hasText: texto });
export const painel = (page: Page) => page.getByRole('dialog').last();
export const paineis = (page: Page) => page.getByRole('dialog');
export const botao = (page: Page, name: string) => painel(page).getByRole('button', { name, exact: true });
export const barra = (page: Page) => page.locator('.barra');

/** Espera o tempo em que a página toma o segundo clique no mesmo lugar por um toque duplo. */
export const passarOToqueDuplo = (page: Page) => page.waitForTimeout(500);

/** Clica no Desfazer da barra, que aparece no lugar do botão recém-clicado. */
export async function desfazer(page: Page) {
  await passarOToqueDuplo(page);
  await barra(page).getByRole('button', { name: 'Desfazer' }).click();
}

/** Se o painel de cima cabe na largura dele, sem rolar para o lado. */
export const cabeNoPainel = (page: Page) => painel(page).evaluate((d) => d.scrollWidth <= d.clientWidth);

/** Preenche no painel de cima os campos pelo rótulo, digitando ou escolhendo da lista. */
export async function preencher(page: Page, campos: Record<string, string>) {
  for (const [rotulo, valor] of Object.entries(campos)) {
    const campo = painel(page).getByLabel(rotulo, { exact: true });
    if ((await campo.evaluate((c) => c.tagName)) === 'SELECT') await campo.selectOption(valor);
    else await campo.fill(valor);
  }
}

/**
 * Salva com o painel rolado para o topo e confere que a [recusa] está à vista sem rolar. A tela baixa faz o painel
 * rolar: sem isso, a recusa no fim dele também estaria à vista.
 */
export async function recusaAVista(page: Page, recusa: string) {
  await page.setViewportSize({ width: 360, height: 400 });
  const rolagem = () => painel(page).evaluate((d) => ({ topo: d.scrollTop, sobra: d.scrollHeight - d.clientHeight }));
  await painel(page).evaluate((d) => d.scrollTo(0, 0));
  expect((await rolagem()).sobra).toBeGreaterThan(0);
  await botao(page, 'Salvar').click();
  const alerta = painel(page).getByRole('alert');
  await expect(alerta).toHaveText(recusa);
  await expect(alerta).toBeInViewport({ ratio: 1 });
  // Nem embaixo dos botões, que ficam por cima do que rola.
  const noMeio = await alerta.evaluate((a) => {
    const { x, y, width, height } = a.getBoundingClientRect();
    return a.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  expect(noMeio).toBe(true);
  expect((await rolagem()).topo).toBe(0);
  expect(await cabeNoPainel(page)).toBe(true);
}

/** Segura os pedidos de [endereco] sem responder, como a conexão que trava sem cair, até soltar. */
export async function prender(context: BrowserContext, endereco: RegExp) {
  const presas: (() => Promise<void>)[] = [];
  await context.route(endereco, (rota) => void presas.push(() => rota.continue()));
  return {
    soltar: async () => {
      await context.unroute(endereco);
      // O pedido que o navegador já largou não tem mais como seguir.
      await Promise.all(presas.map((seguir) => seguir().catch(() => {})));
    },
  };
}
