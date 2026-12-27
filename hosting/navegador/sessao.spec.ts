import { type BrowserContext, expect, type Page, test as base } from '@playwright/test';
import { criarContaGoogle, gravar, limpar, trocarRegras } from './emuladores.ts';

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

/** A casa de Ana e a de Bia prontas, e o que saiu no console. Nenhum teste pode esbarrar na política. */
const test = base.extend<{ console_: string[] }>({
  console_: [
    async ({ context, page }, usar) => {
      const linhas: string[] = [];
      page.on('console', (m) => linhas.push(m.text()));
      await limpar();
      const [ana, bia] = [await criarContaGoogle('Ana'), await criarContaGoogle('Bia')];
      await criarContaGoogle('Caio');
      await gravar('households/casa1', { memberIds: [ana] });
      await gravar('households/casa1/accounts/c1', { nome: 'Corrente da Ana', arquivada: false });
      await gravar('households/casa1/accounts/c2', { nome: 'água e luz', arquivada: false });
      await gravar('households/casa1/accounts/c3', { nome: 'Conta antiga', arquivada: true });
      await gravar('households/casa2', { memberIds: [bia] });
      await gravar('households/casa2/accounts/c4', { nome: 'Corrente da Bia', arquivada: false });
      await liberarEmuladores(context);
      await usar(linhas);
      const barradas = linhas.filter((l) => /content security policy/i.test(l) && !l.includes(ESTATISTICA_DO_GOOGLE));
      expect(barradas).toEqual([]);
    },
    { auto: true },
  ],
});

const botaoEntrar = (page: Page) => page.getByRole('button', { name: 'Entrar com Google' });

async function entrar(page: Page, nome: string) {
  await page.goto('/');
  await escolherConta(page, nome);
}

/** Clica em Entrar e escolhe [nome] na janela do emulador. */
async function escolherConta(page: Page, nome: string) {
  const abrindo = page.waitForEvent('popup');
  await botaoEntrar(page).click();
  const janela = await abrindo;
  // A lista de contas aparece antes de o script da janela carregar, e o clique dado nesse intervalo se perde.
  await janela.waitForLoadState('load');
  await janela.getByText(`${nome.toLowerCase()}@exemplo.com`).click();
}

test('quem é da casa entra e vê as contas ativas, em ordem de nome', async ({ page }) => {
  await entrar(page, 'Ana');
  await expect(page.getByText('Conectado como Ana')).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveText(['água e luz', 'Corrente da Ana']);
  await expect(page.locator('body')).not.toContainText('exemplo.com');
});

test('a conta que muda no celular aparece sem recarregar', async ({ page }) => {
  await entrar(page, 'Ana');
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await gravar('households/casa1/accounts/c5', { nome: 'Dinheiro', arquivada: false });
  await expect(page.getByRole('listitem')).toHaveText(['água e luz', 'Corrente da Ana', 'Dinheiro']);
});

test('quem não é de nenhuma casa vê isso escrito, e nada de casa alguma', async ({ page }) => {
  await entrar(page, 'Caio');
  await expect(page.getByRole('heading', { name: 'Esta conta não está em nenhuma casa' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Corrente|água|Conta antiga/);
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(botaoEntrar(page)).toBeVisible();
});

test('fechar a janela do Google volta ao botão, sem erro', async ({ page }) => {
  await page.goto('/');
  const janela = page.waitForEvent('popup');
  await botaoEntrar(page).click();
  await expect(page.getByText('Continue na janela do Google.')).toBeVisible();
  await (await janela).close();
  await expect(page.getByText('Continue na janela do Google.')).toBeHidden({ timeout: 20_000 });
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(botaoEntrar(page)).toBeEnabled();
});

test('a janela bloqueada pelo navegador é explicada', async ({ page }) => {
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await page.goto('/');
  await botaoEntrar(page).click();
  await expect(page.getByRole('alert')).toContainText('bloqueou a janela do Google');
});

test('sem internet, diz "Sem conexão", e tentar de novo resolve quando ela volta', async ({ page, context }) => {
  await entrar(page, 'Ana');
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await context.route('http://127.0.0.1:8080/**', (rota) => rota.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sem conexão' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('nenhuma casa');
  await context.unroute('http://127.0.0.1:8080/**');
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('entrar sem internet diz "Sem conexão", e funciona quando ela volta', async ({ page, context }) => {
  await page.goto('/');
  await expect(botaoEntrar(page)).toBeVisible();
  await context.setOffline(true);
  await botaoEntrar(page).click();
  await expect(page.getByRole('alert')).toContainText('Sem conexão');
  await context.setOffline(false);
  await escolherConta(page, 'Ana');
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('sem a configuração do Firebase, diz "Sem conexão" e se recupera', async ({ page, context }) => {
  await context.route('**/__/firebase/init.json', (rota) => rota.abort('internetdisconnected'));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sem conexão' })).toBeVisible();
  await context.unroute('**/__/firebase/init.json');
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(botaoEntrar(page)).toBeVisible();
});

test('a leitura negada mostra a falha e não se repete sozinha', async ({ page, console_ }) => {
  await trocarRegras(`rules_version = '2';
    service cloud.firestore { match /databases/{d}/documents { match /households/{h} { allow read: if request.auth != null; } } }`);
  try {
    await entrar(page, 'Ana');
    await expect(page.getByRole('heading', { name: 'Não foi possível abrir a casa' })).toBeVisible();
    await page.waitForTimeout(2000);
    expect(console_.filter((l) => l.startsWith('observarContas'))).toEqual(['observarContas: permission-denied']);
  } finally {
    await trocarRegras();
  }
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('recarregar mantém o login, e nenhum dado da casa fica no navegador', async ({ page }) => {
  await entrar(page, 'Ana');
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.reload();
  await expect(page.getByRole('listitem')).toHaveCount(2);

  const guardado = await page.evaluate(async () => ({
    bancos: (await indexedDB.databases()).map((b) => b.name ?? ''),
    textos: JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
    caches: await caches.keys(),
  }));
  expect(guardado.bancos.filter((b) => b.startsWith('firestore'))).toEqual([]);
  expect(guardado.textos).not.toMatch(/casa1|Corrente/);
  expect(guardado.caches).toEqual([]);

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(botaoEntrar(page)).toBeVisible();
  await page.reload();
  await expect(botaoEntrar(page)).toBeVisible();
});

for (const largura of [1280, 360]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`cabe em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
      const cabe = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      const foto = (nome: string) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`) });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await page.goto('/');
      await expect(botaoEntrar(page)).toBeVisible();
      expect(await cabe()).toBe(true);
      await foto('login');
      await entrar(page, 'Ana');
      await expect(page.getByRole('listitem')).toHaveCount(2);
      expect(await cabe()).toBe(true);
      await foto('casa');
    });
  }
}
