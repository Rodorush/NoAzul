import { type BrowserContext, expect, type Page } from '@playwright/test';
import { apagar, criarContaGoogle, gravar, lerColecao, SO_LEITURA, trocarRegras, type Valor } from './emuladores.ts';
import { barra, cabe, desfazer, entrar, linhas, paineis, test } from './pagina.ts';

/*
 * A baixa do previsto pelo lançamento que veio do aviso do banco, com o que a página grava conferido no servidor campo
 * a campo, com as regras do `firestore.rules`. O dia é 10/12/2026.
 */

const CASA = 'households/casa1';
type Documentos = Record<string, Record<string, Valor>>;

const luz = {
  data: '2026-12-15', descricao: 'Luz', valorCentavos: -20000, status: 'previsto', natureza: 'despesa', origem: 'manual', conta: 'corrente',
};
const doBanco = {
  ...luz, data: '2026-12-09', descricao: 'COMPANHIA EXEMPLO', valorCentavos: -21540, status: 'realizado', origem: 'captura', captura: 'x1', categoria: 'casa',
};
const LANCAMENTOS: Documentos = {
  luz,
  'cap-x1': doBanco,
  aluguel: { ...luz, data: '2026-12-11', descricao: 'Aluguel', valorCentavos: -150000, valorConfirmado: true },
  'cap-x2': { ...doBanco, descricao: 'IMOBILIARIA EXEMPLO', valorCentavos: -150001, captura: 'x2' },
};
const paga = { ...luz, data: '2026-12-09', valorCentavos: -21540, status: 'realizado', categoria: 'casa' };
const { 'cap-x1': _, ...semOAviso } = LANCAMENTOS;
const COM_BAIXA: Documentos = { ...semOAviso, luz: paga };

const lancamentos = () => lerColecao(`${CASA}/transactions`);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  const ana = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [ana] });
  const captura = {
    pacote: 'com.nu.production', texto: 'Aviso inventado.', status: 'lancada', userId: ana, postedAt: { instante: '2026-12-09T15:00:00Z' },
  };
  const documentos: [string, Record<string, Valor>][] = [
    ['people/p1', { nome: 'Ana', arquivada: false }],
    ['accounts/corrente', { nome: 'Banco da Ana', titular: 'p1', arquivada: false, tipo: 'caixa', fluxoDeCaixa: true }],
    ['categories/casa', { nome: 'Casa', arquivada: false }],
    ['anchors/conta-corrente-2026-12-08', { conta: 'corrente', data: '2026-12-08', valorCentavos: 500000 }],
    ['captures/x1', { ...captura, lancamento: 'transactions/cap-x1' }],
    ['captures/x2', { ...captura, lancamento: 'transactions/cap-x2' }],
    ...Object.entries(LANCAMENTOS).map(([id, campos]): [string, Record<string, Valor>] => [`transactions/${id}`, campos]),
  ];
  await Promise.all(documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

test.afterEach(() => trocarRegras());

const botoes = (page: Page) => page.getByRole('button', { name: /^Dar baixa em / });
const daLuz = (page: Page) => page.getByRole('button', { name: 'Dar baixa em Luz de 15/12?' });
const descricoes = (page: Page) => linhas(page).locator('.abrir');

test('o aviso perto de um previsto que pode mudar dá baixa nele, e o Desfazer devolve os dois', async ({ page }) => {
  await entrar(page, 'Ana');
  // O confirmado não aceita valor diferente, nem por um centavo.
  await expect(botoes(page)).toHaveCount(1);
  await daLuz(page).click();
  await expect(barra(page)).toContainText('Baixa dada em Luz.');
  await expect(botoes(page)).toHaveCount(0);
  await expect(paineis(page)).toHaveCount(0);
  await expect(descricoes(page)).toHaveText(['Luz', 'IMOBILIARIA EXEMPLO', 'Aluguel']);
  expect(await lancamentos()).toEqual(COM_BAIXA);

  await desfazer(page);
  await expect(daLuz(page)).toBeVisible();
  await expect(barra(page)).toBeEmpty();
  expect(await lancamentos()).toEqual(LANCAMENTOS);
});

test('o previsto confirmado volta confirmado no Desfazer, e a baixa tira a marca', async ({ page }) => {
  await gravar(`${CASA}/transactions/aluguel`, { ...LANCAMENTOS.aluguel, valorCentavos: -150001 });
  const antes = await lancamentos();
  await entrar(page, 'Ana');
  await page.getByRole('button', { name: 'Dar baixa em Aluguel de 11/12?' }).click();
  await expect(barra(page)).toContainText('Baixa dada em Aluguel.');
  const { valorConfirmado: __, ...aluguel } = antes.aluguel;
  const { 'cap-x2': ___, ...resto } = antes;
  expect(await lancamentos()).toEqual({ ...resto, aluguel: { ...aluguel, data: '2026-12-09', status: 'realizado', categoria: 'casa' } });
  await desfazer(page);
  await expect(botoes(page)).toHaveCount(2);
  expect(await lancamentos()).toEqual(antes);
});

test('a recusa do servidor e a falta de internet não mudam nada', async ({ page, context }) => {
  await entrar(page, 'Ana');
  await expect(botoes(page)).toHaveCount(1);
  await trocarRegras(SO_LEITURA);
  await daLuz(page).click();
  await expect(barra(page)).toContainText('O servidor recusou. Nada foi salvo.');
  await trocarRegras();
  await context.setOffline(true);
  await daLuz(page).click();
  await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.');
  await context.setOffline(false);
  expect(await lancamentos()).toEqual(LANCAMENTOS);
});

test('com a resposta perdida, a página diz que não sabe, e a baixa vale uma vez', async ({ page, context }) => {
  await entrar(page, 'Ana');
  await expect(botoes(page)).toHaveCount(1);
  await context.route(/documents:commit/, async (rota) => {
    await rota.fetch();
    await rota.abort();
  });
  await daLuz(page).click();
  await expect(barra(page)).toContainText('não dá para saber se salvou', { timeout: 20_000 });
  await expect(botoes(page)).toHaveCount(0);
  expect(await lancamentos()).toEqual(COM_BAIXA);
});

/** Faz o que [mudar] manda, como outro aparelho, entre o clique e a leitura da transação dele. */
async function antesDaLeitura(context: BrowserContext, mudar: () => Promise<unknown>) {
  let mudou: Promise<unknown> | undefined;
  await context.route(/documents:batchGet/, async (rota) => {
    await (mudou ??= mudar());
    await rota.continue();
  });
}

test('a baixa já dada em outro aparelho não se repete nem falha', async ({ page, context }) => {
  await entrar(page, 'Ana');
  await expect(botoes(page)).toHaveCount(1);
  await antesDaLeitura(context, async () => {
    await gravar(`${CASA}/transactions/luz`, paga);
    await apagar(`${CASA}/transactions/cap-x1`);
  });
  await daLuz(page).click();
  await expect(barra(page)).toContainText('Baixa dada em Luz.');
  expect(await lancamentos()).toEqual(COM_BAIXA);
});

test('o previsto pago à mão em outro aparelho não recebe a baixa, e o lançamento do aviso fica', async ({ page, context }) => {
  await entrar(page, 'Ana');
  await expect(botoes(page)).toHaveCount(1);
  const aMao = { ...luz, data: '2026-12-10', status: 'realizado' };
  await antesDaLeitura(context, () => gravar(`${CASA}/transactions/luz`, aMao));
  await daLuz(page).click();
  await expect(barra(page)).toContainText('mudou em outro aparelho. Nada foi salvo.');
  expect(await lancamentos()).toEqual({ ...LANCAMENTOS, luz: aMao });
});

for (const [largura, altura, tema] of [
  [360, 740, 'light'],
  [360, 740, 'dark'],
  [1280, 800, 'light'],
] as const) {
  test(`o botão cabe em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
    await page.setViewportSize({ width: largura, height: altura });
    await page.emulateMedia({ colorScheme: tema });
    await entrar(page, 'Ana');
    await expect(daLuz(page)).toBeVisible();
    expect(await cabe(page)).toBe(true);
    await page.screenshot({ path: info.outputPath(`baixa-${largura}-${tema}.png`) });
    await daLuz(page).click();
    await expect(barra(page)).toContainText('Baixa dada em Luz.');
  });
}
