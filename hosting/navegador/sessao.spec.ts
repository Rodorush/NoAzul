import { expect, type Page } from '@playwright/test';
import { criarContaGoogle, gravar, trocarRegras } from './emuladores.ts';
import { botaoEntrar, cabe, entrar, escolherConta, test } from './pagina.ts';

const conta = (nome: string, arquivada = false) => ({ nome, tipo: 'caixa', titular: 'p1', arquivada, fluxoDeCaixa: true });

/** A casa de Ana e a de Bia, e Caio, que não está em nenhuma. */
test.beforeEach(async () => {
  const [ana, bia] = [await criarContaGoogle('Ana'), await criarContaGoogle('Bia')];
  await criarContaGoogle('Caio');
  await gravar('households/casa1', { memberIds: [ana] });
  await gravar('households/casa1/accounts/c1', conta('Corrente da Ana'));
  await gravar('households/casa1/accounts/c2', conta('água e luz'));
  await gravar('households/casa1/accounts/c3', conta('Conta antiga', true));
  await gravar('households/casa2', { memberIds: [bia] });
  await gravar('households/casa2/accounts/c4', conta('Corrente da Bia'));
});

/** "Todas" e as contas da casa, cada uma com o saldo dela. */
const contas = (page: Page) => page.getByRole('group', { name: 'Contas' }).getByRole('button');

test('quem é da casa entra e vê as contas ativas, em ordem de nome', async ({ page }) => {
  await entrar(page, 'Ana');
  await expect(page.getByText('Conectado como Ana')).toBeVisible();
  await expect(contas(page)).toHaveText([/^Todas/, /^água e luz/, /^Corrente da Ana/]);
  await expect(page.locator('body')).not.toContainText('exemplo.com');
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
  await expect(contas(page)).toHaveCount(3);
  await context.route('http://127.0.0.1:8080/**', (rota) => rota.abort('internetdisconnected'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sem conexão' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('nenhuma casa');
  await context.unroute('http://127.0.0.1:8080/**');
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(contas(page)).toHaveCount(3);
});

test('entrar sem internet diz "Sem conexão", e funciona quando ela volta', async ({ page, context }) => {
  await page.goto('/');
  await expect(botaoEntrar(page)).toBeVisible();
  await context.setOffline(true);
  await botaoEntrar(page).click();
  await expect(page.getByRole('alert')).toContainText('Sem conexão');
  await context.setOffline(false);
  await escolherConta(page, 'Ana');
  await expect(contas(page)).toHaveCount(3);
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
    expect(console_.filter((l) => l.startsWith('observarCasa'))).toEqual(['observarCasa: permission-denied']);
  } finally {
    await trocarRegras();
  }
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(contas(page)).toHaveCount(3);
});

test('recarregar mantém o login, e nenhum dado da casa fica no navegador', async ({ page }) => {
  await entrar(page, 'Ana');
  await expect(contas(page)).toHaveCount(3);
  await page.reload();
  await expect(contas(page)).toHaveCount(3);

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
      const foto = (nome: string) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`) });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await page.goto('/');
      await expect(botaoEntrar(page)).toBeVisible();
      expect(await cabe(page)).toBe(true);
      await foto('login');
      await entrar(page, 'Ana');
      await expect(contas(page)).toHaveCount(3);
      expect(await cabe(page)).toBe(true);
    });
  }
}

test('a versão aparece antes e depois de entrar, e a aba antiga avisa que há outra, sem recarregar sozinha', async ({ page }) => {
  const { versao } = await (await page.request.get('/versao.json')).json();
  const aviso = page.getByText('Há uma versão nova da página.');
  const voltarParaAAba = async () => {
    const lida = page.waitForResponse('**/versao.json');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await lida;
  };
  await page.goto('/');
  await expect(page.getByText(`versão ${versao}`, { exact: true })).toBeVisible();
  await escolherConta(page, 'Ana');
  await expect(contas(page)).toHaveCount(3);
  await expect(page.getByText(`versão ${versao}`, { exact: true })).toBeVisible();
  // Sem resposta que se leia, não há aviso. Os dois quadros dão tempo de ele aparecer.
  await page.route('**/versao.json', (rota) => rota.fulfill({ body: '<!doctype html>' }));
  await voltarParaAAba();
  await page.evaluate(() => new Promise((pronto) => requestAnimationFrame(() => requestAnimationFrame(pronto))));
  await expect(aviso).toBeHidden();
  await page.unrouteAll();

  // Publicada outra versão com um formulário aberto: o aviso aparece, e o que foi digitado continua.
  await page.route('**/versao.json', (rota) => rota.fulfill({ json: { versao: '99.0.0' } }));
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await page.getByRole('dialog').getByLabel('Descrição').fill('Feira');
  await voltarParaAAba();
  await expect(aviso).toBeVisible();
  await expect(page.getByRole('dialog').getByLabel('Descrição')).toHaveValue('Feira');
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await cabe(page)).toBe(true);
  }

  // O aviso acompanha a lista rolada.
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await page.setViewportSize({ width: 360, height: 400 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await expect(aviso).toBeInViewport();

  // Sem resposta, o que se sabia continua. Com a versão desta página, o aviso some.
  await page.route('**/versao.json', (rota) => rota.fulfill({ body: '<!doctype html>' }));
  await voltarParaAAba();
  await expect(aviso).toBeVisible();
  await page.unrouteAll();
  await voltarParaAAba();
  await expect(aviso).toBeHidden();

  await page.route('**/versao.json', (rota) => rota.fulfill({ json: { versao: '99.0.0' } }));
  await voltarParaAAba();
  await page.unrouteAll();
  await page.getByRole('button', { name: 'Recarregar' }).click();
  await expect(contas(page)).toHaveCount(3);
  await expect(aviso).toBeHidden();
});
