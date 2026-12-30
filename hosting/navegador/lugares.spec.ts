import { type BrowserContext, expect, type Page } from '@playwright/test';
import { mesPorExtenso, reais } from '../src/telas/formatos.ts';
import { criarContaGoogle, gravar, lerColecao, SO_LEITURA, trocarRegras, type Valor } from './emuladores.ts';
import { botao, cabe, cabeNoPainel, entrar, linha, linhas, paineis, painel, preencher, prender, test } from './pagina.ts';

/*
 * O nome que o casal dá a um lugar do push, com o que a página grava conferido no servidor, com as regras do
 * `firestore.rules`. O dia é 10/12/2026, e a fatura de dezembro do cartão Azul fecha em 20/12. "JOTASILVA" é uma
 * compra em cada fatura e uma despesa sem conta, todas do push, e uma compra à mão.
 */

const CASA = 'households/casa1';
const NOME = 'Lava Rápido do Jota';
const DICA = 'No aviso do banco: JOTASILVA. O nome vale para tudo deste lugar.';
const doPush = { origem: 'captura', descricao: 'JOTASILVA' };
const compra = { cartao: 'azul', parcelas: 1 };
const COMPRAS: Record<string, Record<string, Valor>> = {
  'cap-c1': { ...compra, ...doPush, data: '2026-11-10', valorCentavos: -5000, categoria: 'carro', captura: 'c1' },
  'cap-c2': { ...compra, ...doPush, data: '2026-12-02', valorCentavos: -6000, captura: 'c2' },
  manual: { ...compra, data: '2026-12-03', descricao: 'JOTASILVA', valorCentavos: -7000, origem: 'manual' },
};
const DEBITO = { ...doPush, data: '2026-12-09', valorCentavos: -4000, status: 'realizado', natureza: 'despesa', captura: 'l1' };
const LUGAR = { Sk9UQVNJTFZB: { lugar: 'JOTASILVA', nome: NOME } };

const lugares = () => lerColecao(`${CASA}/places`);
const compras = () => lerColecao(`${CASA}/purchases`);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  const ana = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [ana] });
  const documentos: [string, Record<string, Valor>][] = [
    ['people/p1', { nome: 'Ana', arquivada: false }],
    ['accounts/corrente', { nome: 'Banco da Ana', titular: 'p1', arquivada: false, tipo: 'caixa', fluxoDeCaixa: true }],
    ['cards/azul', { nome: 'Azul', titular: 'p1', arquivada: false, contaDebito: 'corrente', diaFechamento: 20, diaVencimento: 28 }],
    ['categories/carro', { nome: 'Carro', arquivada: false }],
    ['anchors/conta-corrente-2026-12-08', { conta: 'corrente', data: '2026-12-08', valorCentavos: 100000 }],
    ['transactions/cap-l1', DEBITO],
    ...Object.entries(COMPRAS).map(([id, campos]): [string, Record<string, Valor>] => [`purchases/${id}`, campos]),
  ];
  await Promise.all(documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

test.afterEach(() => trocarRegras());

const darNoServidor = (nome = NOME) => gravar(`${CASA}/places/Sk9UQVNJTFZB`, { lugar: 'JOTASILVA', nome });
const campo = (page: Page) => painel(page).getByLabel('Nome do lugar');
const daFatura = (page: Page, texto: string) => painel(page).getByRole('listitem').filter({ hasText: texto });

async function abrir(page: Page, descricao: string) {
  await linhas(page).getByRole('button', { name: descricao, exact: true }).click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(descricao);
}

async function salvar(page: Page, sobram = 0) {
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(sobram);
}

/**
 * Salva com a escuta caída antes de o servidor gravar, e a resposta da gravação não volta. A página fica sem saber do
 * que muda no servidor até soltar o que este devolve.
 */
async function salvarSemResposta(page: Page, context: BrowserContext) {
  const escuta = await prender(context, /Listen\/channel/);
  await context.route(/documents:commit/, async (rota) => {
    await context.setOffline(true);
    await rota.fetch();
    await rota.abort();
    await context.setOffline(false);
  });
  await botao(page, 'Salvar').click();
  await expect(painel(page).getByRole('alert')).toContainText('não dá para saber se salvou', { timeout: 15_000 });
  await context.unroute(/documents:commit/);
  return escuta;
}

test('o nome dado numa compra vale para tudo o que veio do push do lugar, e o texto do banco fica', async ({ page }) => {
  await entrar(page, 'Ana');
  await abrir(page, 'Fatura Azul');
  await daFatura(page, 'push').getByRole('button', { name: 'JOTASILVA' }).click();
  await expect(painel(page)).toContainText('Valor e data vêm dele, e aqui mudam só o nome do lugar, a categoria, o estorno e a marca da média.');
  await expect(painel(page).getByLabel('Descrição')).toHaveCount(0);
  await expect(campo(page)).toHaveValue('JOTASILVA');
  await expect(painel(page)).toContainText(DICA);
  await preencher(page, { 'Nome do lugar': ` ${NOME} `, Categoria: 'Carro' });
  await salvar(page, 1);
  expect(await lugares()).toEqual(LUGAR);
  expect(await compras()).toEqual({ ...COMPRAS, 'cap-c2': { ...COMPRAS['cap-c2'], categoria: 'carro' } });

  // Na fatura, a do push muda, e a lançada à mão não.
  await expect(painel(page).getByRole('listitem')).toHaveText([
    new RegExp(`^${NOME}02/12/2026 · push: JOTASILVA · Carro`),
    /^JOTASILVA03\/12\/2026/,
    /^Estimativa até 19\/12/,
  ]);
  await botao(page, 'Cancelar').click();
  await expect(linha(page, NOME)).toContainText('push: JOTASILVA');
  await abrir(page, NOME);
  await expect(campo(page)).toHaveValue(NOME);
  await expect(painel(page)).toContainText(DICA);
  await botao(page, 'Cancelar').click();

  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(page.getByText(mesPorExtenso('2026-11')).first()).toBeVisible();
  await abrir(page, 'Fatura Azul');
  await expect(daFatura(page, NOME)).toContainText('10/11/2026 · push: JOTASILVA · Carro');
});

for (const [como, digitado] of [['vazio', ''], ['com o texto do banco', 'JOTASILVA']]) {
  test(`o campo ${como} tira o nome, e volta o do banco`, async ({ page }) => {
    await darNoServidor();
    await entrar(page, 'Ana');
    await abrir(page, NOME);
    await preencher(page, { 'Nome do lugar': digitado });
    await salvar(page);
    expect(await lugares()).toEqual({});
    await expect(linha(page, 'JOTASILVA')).toHaveCount(1);
    await expect(linha(page, NOME)).toHaveCount(0);
    expect(await lerColecao(`${CASA}/transactions`)).toEqual({ 'cap-l1': DEBITO });
  });
}

test('quem não mexe no nome não grava nada no lugar, mesmo que ele mude em outro aparelho', async ({ page }) => {
  await darNoServidor('Lavagem');
  await entrar(page, 'Ana');
  await abrir(page, 'Lavagem');
  await darNoServidor();
  await expect(campo(page)).toHaveValue(NOME);
  await preencher(page, { Categoria: 'Carro' });
  await salvar(page);
  expect(await lugares()).toEqual(LUGAR);
  await expect(linha(page, NOME)).toContainText('Carro');
});

test('o nome comprido demais e a recusa do servidor não gravam nada, e o digitado fica', async ({ page }) => {
  await entrar(page, 'Ana');
  await abrir(page, 'JOTASILVA');
  await preencher(page, { 'Nome do lugar': 'x'.repeat(61) });
  await expect(painel(page)).toContainText('O nome tem até 60 caracteres.');
  await expect(botao(page, 'Salvar')).toBeDisabled();
  await trocarRegras(SO_LEITURA);
  await preencher(page, { 'Nome do lugar': NOME, Categoria: 'Carro' });
  await botao(page, 'Salvar').click();
  await expect(painel(page).getByRole('alert')).not.toBeEmpty();
  await expect(campo(page)).toHaveValue(NOME);
  await trocarRegras();
  expect(await lugares()).toEqual({});
  await salvar(page);
  expect(await lugares()).toEqual(LUGAR);
});

test('sem conexão, nem o nome nem a categoria são gravados', async ({ page, context }) => {
  await entrar(page, 'Ana');
  await abrir(page, 'JOTASILVA');
  await preencher(page, { 'Nome do lugar': NOME, Categoria: 'Carro' });
  const rede = await prender(context, /documents:(batchGet|commit)/);
  await botao(page, 'Salvar').click();
  await expect(painel(page).getByRole('alert')).not.toBeEmpty({ timeout: 15_000 });
  await rede.soltar();
  expect(await lugares()).toEqual({});
  expect(await lerColecao(`${CASA}/transactions`)).toEqual({ 'cap-l1': DEBITO });
});

test('desfazer o nome depois da resposta perdida o tira do servidor, mesmo sem a página saber que ele valeu', async ({ page, context }) => {
  await entrar(page, 'Ana');
  await abrir(page, 'JOTASILVA');
  await preencher(page, { 'Nome do lugar': 'Engano' });
  const escuta = await salvarSemResposta(page, context);
  expect(await lugares()).toEqual({ Sk9UQVNJTFZB: { lugar: 'JOTASILVA', nome: 'Engano' } });
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('JOTASILVA');
  await preencher(page, { 'Nome do lugar': 'JOTASILVA' });
  await salvar(page);
  expect(await lugares()).toEqual({});
  await escuta.soltar();
});

test('salvar de novo depois da resposta perdida não desfaz o nome de outro aparelho, se este não mandou nenhum', async ({ page, context }) => {
  await darNoServidor('Lavagem');
  await entrar(page, 'Ana');
  await abrir(page, 'Lavagem');
  // Mexeu e voltou: não há nome a mandar.
  await preencher(page, { 'Nome do lugar': 'Engano' });
  await preencher(page, { 'Nome do lugar': 'Lavagem', Categoria: 'Carro' });
  const escuta = await salvarSemResposta(page, context);
  await darNoServidor();
  await expect(campo(page)).toHaveValue('Lavagem');
  await salvar(page);
  expect(await lugares()).toEqual(LUGAR);
  await escuta.soltar();
});

test('o nome dado vai para as sugestões, a conferência e o relatório, e completa a descrição', async ({ page }) => {
  await darNoServidor();
  await gravar(`${CASA}/transactions/cap-l2`, { ...DEBITO, data: '2026-12-10', valorCentavos: -4500, captura: 'l2' });
  await gravar(`${CASA}/transactions/cap-l3`, { ...DEBITO, data: '2026-12-10', valorCentavos: -4600, captura: 'l3' });
  await entrar(page, 'Ana');

  await page.locator('.faixa').last().click();
  await expect(painel(page).getByRole('listitem').first()).toHaveText(new RegExp(`^${NOME}\\d\\d/12 · push: JOTASILVA · Carro`));
  await botao(page, 'Cancelar').click();

  await page.getByRole('group', { name: 'Contas' }).getByRole('button', { name: /Banco da Ana/ }).click();
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  await expect(painel(page).getByRole('listitem').first()).toHaveText(new RegExp(`^${NOME}\\d\\d/12 · push: JOTASILVA`));
  await botao(page, 'Cancelar').click();

  // Quem escreve o nome, e não o do banco, acha o lugar e a categoria que ele aprendeu com o push.
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await preencher(page, { Descrição: 'lava' });
  await expect(painel(page).getByRole('option').first()).toContainText(NOME);
  await preencher(page, { Descrição: NOME });
  await expect(painel(page).getByRole('button', { name: 'Aceitar a categoria sugerida: Carro' })).toBeVisible();
  await botao(page, 'Cancelar').click();

  await page.getByRole('navigation', { name: 'Telas' }).getByRole('button', { name: 'Relatórios' }).click();
  await page.getByRole('button', { name: /Sem categoria/ }).first().click();
  await expect(painel(page).getByRole('listitem').filter({ hasText: reais(4000) })).toHaveText(new RegExp(`^${NOME}09/12/2026 · push: JOTASILVA`));
});

test('com o nome e o texto do banco compridos, a tela do celular continua sem rolar para o lado', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const texto = 'ESTABELECIMENTODENOMEMUITOCOMPRIDOSEMESPACOS';
  await gravar(`${CASA}/transactions/cap-l1`, { ...DEBITO, descricao: texto });
  await gravar(`${CASA}/places/${Buffer.from(texto).toString('base64url')}`, { lugar: texto, nome: 'Nome'.repeat(15) });
  await entrar(page, 'Ana');
  await expect(linha(page, 'Nome'.repeat(15))).toContainText(`push: ${texto}`);
  expect(await cabe(page)).toBe(true);
  await abrir(page, 'Nome'.repeat(15));
  expect(await cabeNoPainel(page)).toBe(true);
});
