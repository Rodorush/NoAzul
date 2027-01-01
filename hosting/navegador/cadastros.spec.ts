import { type BrowserContext, expect, type Page } from '@playwright/test';
import { mesPorExtenso, reais } from '../src/telas/formatos.ts';
import { criarContaGoogle, gravar, lerColecao, SO_LEITURA, trocarRegras, type Valor } from './emuladores.ts';
import { barra, botao, cabe, cabeNoPainel, entrar, linha, paineis, painel, passarOToqueDuplo, preencher, prender, recusaAVista, test } from './pagina.ts';

/*
 * Os cadastros da casa e a troca de tela pelo menu, com os documentos lidos de volta do servidor, com as regras do
 * `firestore.rules`. O dia é 10/12/2026.
 */

const CASA = 'households/casa1';
type Documentos = Record<string, Record<string, Valor>>;

const mercado = { data: '2026-12-10', descricao: 'Mercado', valorCentavos: -5000, natureza: 'despesa', origem: 'manual', status: 'realizado', conta: 'corrente' };
const ANTES = {
  people: { bia: { nome: 'Bia', nomeCompleto: 'Bia Exemplo de Tal', arquivada: false } },
  accounts: {
    corrente: { nome: 'Banco da Ana', tipo: 'caixa', titular: 'ana', banco: 'inter', fluxoDeCaixa: true, arquivada: false },
    carteira: { nome: 'Carteira', tipo: 'caixa', titular: 'ana', fluxoDeCaixa: true, arquivada: false },
    reserva: { nome: 'Reserva', tipo: 'investimento', titular: 'bia', fluxoDeCaixa: false, arquivada: false },
  },
  cards: {
    azul: { nome: 'Azul', titular: 'ana', contaDebito: 'corrente', diaFechamento: 20, diaVencimento: 28, banco: 'inter', finais: '0001,5678', arquivada: false },
    velho: { nome: 'Velho', titular: 'ana', contaDebito: 'corrente', diaFechamento: 5, diaVencimento: 12, banco: 'inter', finais: '0002', arquivada: true },
  },
  categories: {
    transporte: { nome: 'Transporte', arquivada: false },
    uber: { nome: 'Uber', mae: 'transporte', arquivada: false },
    lazer: { nome: 'Lazer', arquivada: false },
  },
} satisfies Record<string, Documentos>;
type Colecao = keyof typeof ANTES;
const COLECOES = Object.keys(ANTES) as Colecao[];
const NENHUMA = 'Nenhuma: é uma categoria';
const NOME_REPETIDO = 'Já existe uma categoria com este nome no mesmo nível.';

let uidDaAna: string;
const antes = (): Record<Colecao, Documentos> => ({
  ...ANTES,
  people: { ana: { nome: 'Ana', uid: uidDaAna, arquivada: false }, ...ANTES.people },
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  uidDaAna = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [uidDaAna] });
  const documentos = COLECOES.flatMap((c) => Object.entries(antes()[c]).map(([id, campos]) => [`${c}/${id}`, campos] as const));
  await Promise.all([
    ...documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)),
    gravar(`${CASA}/anchors/conta-corrente-2026-12-08`, { conta: 'corrente', data: '2026-12-08', valorCentavos: 100000 }),
    gravar(`${CASA}/transactions/mercado`, mercado),
  ]);
});

test.afterEach(() => trocarRegras());

const ler = async () => Object.fromEntries(await Promise.all(COLECOES.map(async (c) => [c, await lerColecao(`${CASA}/${c}`)])));
/** O único documento que a coleção ganhou, fora os que o teste [gravados] pôs nela. */
async function oNovo(colecao: Colecao, gravados: string[] = []) {
  const novos = Object.entries(await lerColecao(`${CASA}/${colecao}`)).filter(([id]) => !(id in antes()[colecao]) && !gravados.includes(id));
  expect(novos).toHaveLength(1);
  return { id: novos[0][0], campos: novos[0][1] };
}

const menu = (page: Page, tela: string) => page.getByRole('navigation', { name: 'Telas' }).getByRole('button', { name: tela });
const aba = (page: Page, nome: string) => page.getByRole('group', { name: 'Tipo de cadastro' }).getByRole('button', { name: nome });
const itens = (page: Page) => page.locator('.linhas').getByRole('button');
const item = (page: Page, nome: string) => itens(page).filter({ has: page.getByText(nome, { exact: true }) });
const adicionar = (page: Page) => page.getByRole('button', { name: 'Adicionar' });
const alerta = (page: Page) => painel(page).getByRole('alert');
const titulo = (page: Page) => painel(page).getByRole('heading', { level: 2 });

async function abrirCadastros(page: Page, nome = 'Pessoas') {
  await entrar(page, 'Ana');
  await menu(page, 'Cadastros').click();
  await aba(page, nome).click();
}

/** Troca de aba e abre o cadastro ou, sem o [nome], um novo. */
async function abrir(page: Page, daAba: string, nome?: string) {
  await aba(page, daAba).click();
  await (nome ? item(page, nome) : adicionar(page)).click();
  await expect(paineis(page)).toHaveCount(1);
}

async function clicarEFechar(page: Page, nome: string) {
  await botao(page, nome).click();
  await expect(paineis(page)).toHaveCount(0);
  await passarOToqueDuplo(page);
}

/** Conta o que a página manda gravar. */
async function contarGravacoes(context: BrowserContext) {
  const enviadas: string[] = [];
  await context.route(/documents:commit/, (rota) => {
    enviadas.push(rota.request().postData() ?? '');
    return rota.continue();
  });
  return enviadas;
}

test.describe('criar', () => {
  test('cada um dos quatro grava só o que o formulário tem, e vale na hora no fluxo de caixa', async ({ page }) => {
    await abrirCadastros(page);
    await abrir(page, 'Pessoas');
    await expect(titulo(page)).toHaveText('Nova pessoa');
    await expect(painel(page).getByLabel('Nome', { exact: true })).toBeFocused();
    await preencher(page, { Nome: '  Dani ', 'Nome completo (opcional)': 'Dani Exemplo' });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Dani')).toContainText('Nenhuma conta · Ainda não entrou no app');
    expect((await oNovo('people')).campos).toEqual({ nome: 'Dani', nomeCompleto: 'Dani Exemplo', arquivada: false });

    await abrir(page, 'Contas');
    // Com duas pessoas ativas ou mais, o titular se escolhe.
    await preencher(page, { Nome: 'Poupança' });
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Titular: 'Dani', Banco: 'Itaú' });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Poupança')).toContainText('Conta corrente · Dani · Itaú · no fluxo de caixa');
    const daniEm = (await oNovo('people')).id;
    const poupanca = await oNovo('accounts');
    expect(poupanca.campos).toEqual({ nome: 'Poupança', tipo: 'caixa', titular: daniEm, banco: 'itau', fluxoDeCaixa: true, arquivada: false });

    await abrir(page, 'Cartões');
    await preencher(page, { Nome: 'Verde', Titular: 'Ana', 'Débito da fatura': 'Poupança', 'Dia do fechamento': '3', 'Dia do vencimento': '10', 'Finais do cartão': '1111, 2222 1111', 'Limite do cartão (opcional)': '5.000,00' });
    // O banco é o da conta de débito até ser tocado.
    await expect(painel(page).getByLabel('Banco')).toHaveValue('itau');
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Verde')).toContainText(`Itaú · Ana · fecha dia 3, vence dia 10 · débito em Poupança · finais 1111, 2222 · limite de ${reais(500000)}`);
    expect((await oNovo('cards')).campos).toEqual({
      nome: 'Verde', titular: 'ana', contaDebito: poupanca.id, diaFechamento: 3, diaVencimento: 10, banco: 'itau', finais: '1111,2222', limiteCentavos: 500000, arquivada: false,
    });

    await abrir(page, 'Categorias');
    await preencher(page, { Nome: 'Casa' });
    await clicarEFechar(page, 'Salvar');
    const casa = await oNovo('categories');
    expect(casa.campos).toEqual({ nome: 'Casa', arquivada: false });
    await abrir(page, 'Categorias');
    await preencher(page, { Nome: 'Aluguel', 'Dentro de': 'Casa' });
    await clicarEFechar(page, 'Salvar');
    await expect(itens(page)).toContainText(['Casa', 'Aluguel', 'Lazer', 'Transporte', 'Uber']);
    expect(Object.values(await lerColecao(`${CASA}/categories`))).toContainEqual({ nome: 'Aluguel', mae: casa.id, arquivada: false });

    // O fluxo de caixa já conhece os quatro.
    await menu(page, 'Fluxo de caixa').click();
    await expect(page.getByRole('group', { name: 'Contas' })).toContainText('Poupança');
    await adicionar(page).click();
    await preencher(page, { Categoria: 'Casa › Aluguel', Conta: 'Poupança' });
    await painel(page).getByLabel('Cartão', { exact: true }).check();
    await painel(page).getByRole('combobox', { name: 'Cartão' }).selectOption('Verde');
  });

  test('a marca do fluxo segue o tipo, e o banco segue o débito, até serem tocados', async ({ page }) => {
    await abrirCadastros(page);
    await abrir(page, 'Contas');
    const fluxo = painel(page).getByLabel('Fluxo de caixa');
    await expect(fluxo).toBeChecked();
    await painel(page).getByLabel('Investimento').check();
    await expect(fluxo).not.toBeChecked();
    await fluxo.check();
    await painel(page).getByLabel('Conta corrente').check();
    await painel(page).getByLabel('Investimento').check();
    await expect(fluxo).toBeChecked();
    await preencher(page, { Nome: 'Caixinha', Titular: 'Ana' });
    await clicarEFechar(page, 'Salvar');
    expect((await oNovo('accounts')).campos).toEqual({ nome: 'Caixinha', tipo: 'investimento', titular: 'ana', fluxoDeCaixa: true, arquivada: false });

    await abrir(page, 'Cartões');
    const banco = painel(page).getByLabel('Banco');
    await expect(banco).toHaveValue('');
    // O investimento não debita fatura, nem no fluxo de caixa.
    await expect(painel(page).getByLabel('Débito da fatura').getByRole('option')).toHaveText(['Escolha a conta', 'Banco da Ana', 'Carteira']);
    await preencher(page, { 'Débito da fatura': 'Banco da Ana' });
    await expect(banco).toHaveValue('inter');
    await preencher(page, { 'Débito da fatura': 'Carteira' });
    await expect(banco).toHaveValue('');
    await preencher(page, { Banco: 'XP', 'Débito da fatura': 'Banco da Ana' });
    await expect(banco).toHaveValue('xp');
  });

  test('a subconta vem embaixo da conta corrente, leva o nome dela para as outras telas e sai dela depois', async ({ page }) => {
    await abrirCadastros(page);
    await abrir(page, 'Contas');
    const subcontaDe = painel(page).getByLabel('Subconta de');
    await expect(subcontaDe).toHaveCount(0);
    await painel(page).getByLabel('Investimento').check();
    await expect(subcontaDe.getByRole('option')).toHaveText(['Nenhuma', 'Banco da Ana', 'Carteira']);
    await painel(page).getByLabel('Fluxo de caixa').check();
    await preencher(page, { Nome: 'Um cofre', Titular: 'Ana', 'Subconta de': 'Banco da Ana' });
    await clicarEFechar(page, 'Salvar');
    const cofre = await oNovo('accounts');
    const campos = { nome: 'Um cofre', tipo: 'investimento', titular: 'ana', fluxoDeCaixa: true, arquivada: false };
    expect(cofre.campos).toEqual({ ...campos, mae: 'corrente' });
    await expect(itens(page)).toContainText(['Banco da Ana', 'Um cofre', 'Carteira', 'Reserva']);
    await expect(item(page, 'Um cofre')).toContainText('Subconta de Banco da Ana · Investimento · Ana · no fluxo de caixa');

    // A mãe arquivada continua à vista por causa dela.
    await gravar(`${CASA}/accounts/corrente`, { ...ANTES.accounts.corrente, arquivada: true });
    await expect(item(page, 'Banco da Ana')).toContainText('Arquivado');

    await menu(page, 'Fluxo de caixa').click();
    await expect(page.getByRole('group', { name: 'Contas' })).toContainText('Banco da Ana › Um cofre');
    await adicionar(page).click();
    await expect(painel(page).getByLabel('Conta', { exact: true }).getByRole('option')).toHaveText(['Sem conta', 'Banco da Ana › Um cofre', 'Carteira']);
    await clicarEFechar(page, 'Cancelar');

    await menu(page, 'Cadastros').click();
    await abrir(page, 'Contas', 'Um cofre');
    await expect(painel(page).getByLabel('Subconta de').getByRole('option')).toHaveText(['Nenhuma', 'Banco da Ana', 'Carteira']);
    await preencher(page, { 'Subconta de': 'Nenhuma' });
    await clicarEFechar(page, 'Salvar');
    expect((await oNovo('accounts')).campos).toEqual(campos);
  });

  test('o cheque especial é só da conta corrente, recusa o zero e sai do documento ao esvaziar o campo', async ({ page }) => {
    await abrirCadastros(page);
    await abrir(page, 'Contas', 'Reserva');
    const cheque = painel(page).getByLabel('Cheque especial (opcional)');
    await expect(cheque).toHaveCount(0);
    await clicarEFechar(page, 'Cancelar');

    await abrir(page, 'Contas', 'Banco da Ana');
    await cheque.fill('0');
    await expect(cheque).toHaveAccessibleDescription(/maior que zero/);
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await cheque.fill('1.500,00');
    await clicarEFechar(page, 'Salvar');
    const corrente = async () => (await lerColecao(`${CASA}/accounts`)).corrente;
    expect(await corrente()).toEqual({ ...ANTES.accounts.corrente, chequeEspecialCentavos: 150000 });
    await expect(item(page, 'Banco da Ana')).toContainText(`cheque especial de ${reais(150000)}`);

    await abrir(page, 'Contas', 'Banco da Ana');
    await expect(cheque).toHaveValue('1500,00');
    await cheque.fill('');
    await clicarEFechar(page, 'Salvar');
    expect(await corrente()).toEqual(ANTES.accounts.corrente);
  });

  test('só uma subconta de cada conta recebe o cashback, e a marca sai do documento ao desmarcar', async ({ page }) => {
    await abrirCadastros(page);
    await abrir(page, 'Contas', 'Reserva');
    const cashback = painel(page).getByLabel('Recebe o cashback');
    await expect(cashback).toHaveCount(0);
    await preencher(page, { 'Subconta de': 'Banco da Ana' });
    await cashback.check();
    await clicarEFechar(page, 'Salvar');
    const reserva = async () => (await lerColecao(`${CASA}/accounts`)).reserva;
    expect(await reserva()).toEqual({ ...ANTES.accounts.reserva, mae: 'corrente', recebeCashback: true });

    await abrir(page, 'Contas');
    await painel(page).getByLabel('Investimento').check();
    await preencher(page, { Nome: 'Outra', Titular: 'Ana', 'Subconta de': 'Banco da Ana' });
    await cashback.check();
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('Outra subconta desta conta já recebe o cashback.');
    await preencher(page, { 'Subconta de': 'Carteira' });
    await clicarEFechar(page, 'Salvar');
    expect((await oNovo('accounts')).campos).toMatchObject({ mae: 'carteira', recebeCashback: true });

    await abrir(page, 'Contas', 'Reserva');
    await cashback.uncheck();
    await clicarEFechar(page, 'Salvar');
    expect(await reserva()).toEqual({ ...ANTES.accounts.reserva, mae: 'corrente' });
  });

  test('com uma pessoa e uma conta só, elas já vêm escolhidas', async ({ page }) => {
    await gravar(`${CASA}/people/bia`, { ...ANTES.people.bia, arquivada: true });
    await gravar(`${CASA}/accounts/carteira`, { ...ANTES.accounts.carteira, arquivada: true });
    await abrirCadastros(page);
    await abrir(page, 'Cartões');
    await expect(painel(page).getByLabel('Titular')).toHaveValue('ana');
    await expect(painel(page).getByLabel('Débito da fatura')).toHaveValue('corrente');
  });

  test('o que falta cadastrar antes toma o lugar do Adicionar', async ({ page }) => {
    await gravar(`${CASA}/accounts/corrente`, { ...ANTES.accounts.corrente, arquivada: true });
    await gravar(`${CASA}/accounts/carteira`, { ...ANTES.accounts.carteira, fluxoDeCaixa: false });
    await abrirCadastros(page, 'Cartões');
    await expect(page.getByText('Cadastre antes uma conta corrente no fluxo de caixa, onde a fatura é debitada.')).toBeVisible();
    await expect(adicionar(page)).toHaveCount(0);
    await aba(page, 'Contas').click();
    await expect(adicionar(page)).toBeVisible();
    await gravar(`${CASA}/people/bia`, { ...ANTES.people.bia, arquivada: true });
    await gravar(`${CASA}/people/ana`, { nome: 'Ana', uid: uidDaAna, arquivada: true });
    await expect(page.getByText('Cadastre antes uma pessoa, que é a titular.')).toBeVisible();
    await expect(adicionar(page)).toHaveCount(0);
    await aba(page, 'Pessoas').click();
    await expect(page.getByText('Nenhuma pessoa cadastrada.')).toBeVisible();
    await expect(adicionar(page)).toBeVisible();
  });
});

test.describe('editar', () => {
  test('troca só o que mudou de cada um, com o uid intacto, e o campo esvaziado sai do documento', async ({ page }) => {
    await abrirCadastros(page);
    await expect(item(page, 'Ana')).toContainText('2 contas · 1 cartão · Entrou no app');
    await abrir(page, 'Pessoas', 'Ana');
    await expect(titulo(page)).toHaveText('Ana');
    await preencher(page, { Nome: 'Ana Maria', 'Nome completo (opcional)': 'Ana Maria Exemplo' });
    await clicarEFechar(page, 'Salvar');
    await abrir(page, 'Pessoas', 'Bia');
    await preencher(page, { 'Nome completo (opcional)': ' ' });
    await clicarEFechar(page, 'Salvar');

    await abrir(page, 'Contas', 'Banco da Ana');
    await expect(painel(page).getByLabel('Investimento')).toBeDisabled();
    await expect(painel(page)).toContainText('O tipo não muda depois de criada.');
    await preencher(page, { Nome: 'Banco', Titular: 'Bia', Banco: 'Nenhum' });
    await clicarEFechar(page, 'Salvar');
    await abrir(page, 'Contas', 'Reserva');
    await painel(page).getByLabel('Fluxo de caixa').check();
    await clicarEFechar(page, 'Salvar');

    await abrir(page, 'Cartões', 'Azul');
    await expect(painel(page).getByLabel('Finais do cartão')).toHaveValue('0001, 5678');
    const mudam = 'Com essa mudança, as compras antigas deste cartão também mudam de fatura';
    await expect(painel(page)).not.toContainText(mudam);
    // O Inter só fecha em dia útil: sair dele muda o dia do fechamento, como os dias do cartão, e voltar desfaz.
    const diaUtil = 'A fatura deste banco só fecha em dia útil.';
    await expect(painel(page)).toContainText(diaUtil);
    await preencher(page, { Banco: 'Bradesco' });
    await expect(painel(page)).not.toContainText(diaUtil);
    await expect(painel(page)).toContainText(mudam);
    await preencher(page, { Banco: 'Inter' });
    await expect(painel(page)).toContainText(diaUtil);
    await expect(painel(page)).not.toContainText(mudam);
    await preencher(page, { 'Dia do fechamento': '21', 'Finais do cartão': '', Banco: 'Nenhum', 'Débito da fatura': 'Carteira' });
    await expect(painel(page)).toContainText(mudam);
    await clicarEFechar(page, 'Salvar');

    await abrir(page, 'Categorias', 'Transporte');
    await preencher(page, { Nome: 'Deslocamento' });
    await clicarEFechar(page, 'Salvar');
    await abrir(page, 'Categorias', 'Uber');
    await expect(painel(page).getByLabel('Dentro de').getByRole('option')).toHaveText([NENHUMA, 'Deslocamento', 'Lazer']);
    await preencher(page, { 'Dentro de': 'Lazer' });
    await clicarEFechar(page, 'Salvar');

    const { azul, velho } = ANTES.cards;
    const { banco: _, finais: __, ...semBanco } = azul;
    const { banco: ___, ...corrente } = ANTES.accounts.corrente;
    expect(await ler()).toEqual({
      people: {
        ana: { nome: 'Ana Maria', nomeCompleto: 'Ana Maria Exemplo', uid: uidDaAna, arquivada: false },
        bia: { nome: 'Bia', arquivada: false },
      },
      accounts: {
        ...ANTES.accounts,
        corrente: { ...corrente, nome: 'Banco', titular: 'bia' },
        reserva: { ...ANTES.accounts.reserva, fluxoDeCaixa: true },
      },
      cards: { velho, azul: { ...semBanco, diaFechamento: 21, contaDebito: 'carteira' } },
      categories: {
        lazer: ANTES.categories.lazer,
        transporte: { nome: 'Deslocamento', arquivada: false },
        uber: { nome: 'Uber', mae: 'lazer', arquivada: false },
      },
    });
  });

  test('a categoria vira subcategoria e volta, menos a que tem subcategorias, e o lançamento vai junto', async ({ page }) => {
    await gravar(`${CASA}/transactions/mercado`, { ...mercado, categoria: 'lazer' });
    await abrirCadastros(page);
    await abrir(page, 'Categorias', 'Transporte');
    await expect(painel(page).getByLabel('Dentro de').getByRole('option')).toHaveText([NENHUMA, 'Lazer']);
    await preencher(page, { 'Dentro de': 'Lazer' });
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText(
      'Esta categoria tem subcategorias, mesmo que arquivadas. Mova-as antes de pôr esta dentro de outra.',
    );
    await botao(page, 'Cancelar').click();

    await abrir(page, 'Categorias', 'Lazer');
    await preencher(page, { 'Dentro de': 'Transporte' });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Lazer')).toContainText('Subcategoria de Transporte');
    expect((await ler()).categories.lazer).toEqual({ nome: 'Lazer', mae: 'transporte', arquivada: false });

    await abrir(page, 'Categorias', 'Uber');
    await preencher(page, { 'Dentro de': NENHUMA });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Uber')).not.toContainText('Subcategoria');
    expect((await ler()).categories.uber).toEqual({ nome: 'Uber', arquivada: false });
    await menu(page, 'Fluxo de caixa').click();
    await expect(linha(page, 'Mercado')).toContainText('Transporte › Lazer');
  });

  test('a categoria não repete o nome de outra do mesmo nível, nem ao restaurar, e a repetida se arquiva', async ({ page }) => {
    await gravar(`${CASA}/categories/lazer2`, { nome: 'Lazer', arquivada: false });
    await abrirCadastros(page, 'Categorias');
    await adicionar(page).click();
    await preencher(page, { Nome: '  transporte ' });
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText(NOME_REPETIDO);
    // Dentro de outra categoria, o mesmo nome vale.
    await preencher(page, { 'Dentro de': 'Transporte' });
    await clicarEFechar(page, 'Salvar');
    expect((await oNovo('categories', ['lazer2'])).campos).toEqual({ nome: 'transporte', mae: 'transporte', arquivada: false });

    await item(page, 'Lazer').first().click();
    await clicarEFechar(page, 'Arquivar');
    await expect(item(page, 'Lazer')).toHaveCount(1);
    await page.getByLabel('Mostrar arquivados').check();
    await item(page, 'Lazer').filter({ hasText: 'arquivad' }).click();
    await botao(page, 'Restaurar').click();
    await expect(alerta(page)).toHaveText(NOME_REPETIDO);
    const { lazer, lazer2 } = (await ler()).categories;
    expect([lazer.arquivada, lazer2.arquivada].sort()).toEqual([false, true]);
  });

  test('o que muda em outro aparelho com o formulário aberto: fica o digitado, e o arquivamento é o de lá', async ({ page }) => {
    await abrirCadastros(page);
    await abrir(page, 'Categorias', 'Lazer');
    await gravar(`${CASA}/categories/lazer`, { nome: 'Diversão', arquivada: true });
    // A lista, por trás, já é a nova.
    await expect(page.locator('.linhas')).not.toContainText('Lazer');
    await expect(painel(page).getByLabel('Nome', { exact: true })).toHaveValue('Lazer');
    await preencher(page, { Nome: 'Passeios' });
    await clicarEFechar(page, 'Salvar');
    expect((await ler()).categories.lazer).toEqual({ nome: 'Passeios', arquivada: true });

    // Arquivar também não desfaz o que mudou lá.
    await abrir(page, 'Pessoas', 'Bia');
    await gravar(`${CASA}/people/bia`, { nome: 'Beatriz', arquivada: false });
    await expect(page.locator('.linhas')).toContainText('Beatriz');
    await clicarEFechar(page, 'Arquivar');
    expect((await ler()).people.bia).toEqual({ nome: 'Beatriz', arquivada: true });
  });
});

test('a conta fora do fluxo de caixa mostra o saldo e se confere no formulário, e o que entra nela não aparece no fluxo', async ({ page }) => {
  const cashback = { ...mercado, descricao: 'Cashback', valorCentavos: 47, natureza: 'receita', conta: 'reserva' };
  await gravar(`${CASA}/transactions/cashback`, cashback);
  await gravar(`${CASA}/transactions/de-ontem`, { ...cashback, data: '2026-12-09' });
  await abrirCadastros(page, 'Contas');
  await expect(item(page, 'Reserva')).toContainText('Investimento · Bia');
  await expect(item(page, 'Reserva')).not.toContainText('saldo de');
  await expect(item(page, 'Banco da Ana')).not.toContainText('saldo de');

  await abrir(page, 'Contas', 'Reserva');
  await expect(painel(page)).toContainText('Esta conta ainda não foi conferida.');
  await gravar(`${CASA}/anchors/conta-reserva-2026-12-08`, { conta: 'reserva', data: '2026-12-08', valorCentavos: 5000 });
  await expect(painel(page)).toContainText(/Saldo pelo app: R\$\s50,94/);

  await botao(page, 'Conferir saldo').click();
  await expect(titulo(page)).toHaveText('Conferir Reserva');
  const saldo = painel(page).getByLabel('Reserva', { exact: true });
  await expect(saldo).toHaveValue('50,94');
  await saldo.fill('52,00');
  await expect(painel(page)).toContainText(/Diferença: \+R\$\s1,06/);
  await expect(painel(page)).not.toContainText('falta lançar');
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(1);
  await expect(painel(page)).toContainText(/Saldo pelo app: R\$\s52,00/);
  expect((await lerColecao(`${CASA}/anchors`))['conta-reserva-2026-12-09']).toEqual({ conta: 'reserva', data: '2026-12-09', valorCentavos: 5153 });
  await passarOToqueDuplo(page);
  await clicarEFechar(page, 'Cancelar');
  await expect(item(page, 'Reserva')).toContainText(/saldo de R\$\s52,00/);

  await menu(page, 'Fluxo de caixa').click();
  await expect(linha(page, 'Mercado')).toBeVisible();
  await expect(linha(page, 'Cashback')).toHaveCount(0);
});

test('arquivar e restaurar gravam só isso, sem o que foi digitado, e o arquivado volta pela chave', async ({ page }) => {
  await abrirCadastros(page);
  const chave = page.getByLabel('Mostrar arquivados');
  await expect(chave).toHaveCount(0);
  const cada: [string, string, Colecao, string][] = [
    ['Pessoas', 'Ana', 'people', 'ana'],
    ['Contas', 'Carteira', 'accounts', 'carteira'],
    ['Cartões', 'Azul', 'cards', 'azul'],
    ['Categorias', 'Uber', 'categories', 'uber'],
  ];
  const como = (arquivada: boolean) => {
    const casa = antes();
    for (const [, , colecao, id] of cada) casa[colecao] = { ...casa[colecao], [id]: { ...casa[colecao][id], arquivada } };
    return casa;
  };
  for (const [daAba, nome] of cada) {
    await abrir(page, daAba, nome);
    await preencher(page, { Nome: 'Digitado' });
    await clicarEFechar(page, 'Arquivar');
    await expect(item(page, nome)).toHaveCount(0);
  }
  expect(await ler()).toEqual(como(true));

  // A conta arquivada sai do topo do fluxo de caixa.
  await menu(page, 'Fluxo de caixa').click();
  await expect(page.getByRole('group', { name: 'Contas' })).toContainText('Banco da Ana');
  await expect(page.getByRole('group', { name: 'Contas' })).not.toContainText('Carteira');
  await menu(page, 'Cadastros').click();
  await aba(page, 'Contas').click();
  await chave.check();
  for (const [daAba, nome] of cada) {
    await aba(page, daAba).click();
    await expect(item(page, nome)).toContainText('Arquivado · ');
    await abrir(page, daAba, nome);
    await clicarEFechar(page, 'Restaurar');
    await expect(item(page, nome)).not.toContainText('Arquivado');
  }
  expect(await ler()).toEqual(antes());
});

test.describe('a recusa diz o motivo, e nada é enviado', () => {
  test('nos campos, com o Salvar travado', async ({ page, context }) => {
    const enviadas = await contarGravacoes(context);
    await abrirCadastros(page);
    await abrir(page, 'Pessoas', 'Bia');
    await preencher(page, { Nome: 'n'.repeat(61) });
    await expect(painel(page)).toContainText('O nome tem até 60 caracteres.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Nome: ' ' });
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Nome: 'Bia', 'Nome completo (opcional)': 'n'.repeat(101) });
    await expect(painel(page)).toContainText('O nome tem até 100 caracteres.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    // O Enter no campo também não salva.
    await painel(page).getByLabel('Nome', { exact: true }).press('Enter');
    await clicarEFechar(page, 'Cancelar');

    await abrir(page, 'Cartões', 'Azul');
    for (const [campo, valor, certo, motivo] of [
      ['Dia do fechamento', '0', '20', 'O dia vai de 1 a 31.'],
      ['Dia do vencimento', '32', '28', 'O dia vai de 1 a 31.'],
      ['Finais do cartão', '0001, 56', '0001', 'Cada final tem 4 dígitos, separados por vírgula.'],
      ['Limite do cartão (opcional)', '0', '', 'Um valor maior que zero, como 1.234,56. Vazio é sem limite.'],
    ]) {
      await preencher(page, { [campo]: valor });
      await expect(painel(page)).toContainText(motivo);
      await expect(painel(page).getByLabel(campo)).toHaveAttribute('aria-invalid', 'true');
      await expect(botao(page, 'Salvar')).toBeDisabled();
      await preencher(page, { [campo]: certo });
      await expect(botao(page, 'Salvar')).toBeEnabled();
    }
    expect(enviadas).toEqual([]);
    expect(await ler()).toEqual(antes());
  });

  test('na tela baixa, com o formulário no topo, a recusa aparece sem rolar', async ({ page }) => {
    await abrirCadastros(page);
    await abrir(page, 'Contas', 'Banco da Ana');
    await painel(page).getByLabel('Fluxo de caixa').uncheck();
    await recusaAVista(page, 'Esta conta debita a fatura de um cartão ativo e não sai do fluxo de caixa.');
  });

  test('ao salvar e ao restaurar', async ({ page, context }) => {
    const enviadas = await contarGravacoes(context);
    await abrirCadastros(page);
    await abrir(page, 'Contas', 'Banco da Ana');
    await painel(page).getByLabel('Fluxo de caixa').uncheck();
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('Esta conta debita a fatura de um cartão ativo e não sai do fluxo de caixa.');
    await clicarEFechar(page, 'Cancelar');

    await abrir(page, 'Cartões');
    await preencher(page, { Nome: 'Novo', Titular: 'Ana', 'Débito da fatura': 'Banco da Ana', 'Dia do fechamento': '3', 'Dia do vencimento': '10', 'Finais do cartão': '5678' });
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('Um destes finais já é de outro cartão ativo do mesmo banco.');
    await preencher(page, { 'Finais do cartão': Array.from({ length: 11 }, (_, i) => String(3000 + i)).join(',') });
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('O cartão tem até 10 finais, de 4 dígitos cada.');
    await clicarEFechar(page, 'Cancelar');

    // O final do arquivado ficou com outro cartão enquanto ele estava fora de uso.
    await gravar(`${CASA}/cards/azul`, { ...ANTES.cards.azul, finais: '0002' });
    await page.getByLabel('Mostrar arquivados').check();
    await abrir(page, 'Cartões', 'Velho');
    await botao(page, 'Restaurar').click();
    await expect(alerta(page)).toHaveText('Um destes finais já é de outro cartão ativo do mesmo banco.');
    await clicarEFechar(page, 'Cancelar');

    // A conta de débito saiu do fluxo de caixa em outro aparelho.
    await gravar(`${CASA}/accounts/corrente`, { ...ANTES.accounts.corrente, fluxoDeCaixa: false });
    await abrir(page, 'Cartões', 'Azul');
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('Escolha uma conta corrente do fluxo de caixa para o débito.');
    expect(enviadas).toEqual([]);
  });
});

test.describe('quando a gravação falha', () => {
  test('sem internet, nada é salvo nem arquivado, e com ela de volta vale', async ({ page, context }) => {
    await abrirCadastros(page);
    await abrir(page, 'Categorias', 'Lazer');
    await preencher(page, { Nome: 'Passeios' });
    await context.setOffline(true);
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('Sem conexão. Nada foi salvo.', { timeout: 15_000 });
    await botao(page, 'Arquivar').click();
    await expect(alerta(page)).toHaveText('Sem conexão. O cadastro continua como estava.', { timeout: 15_000 });
    expect(await ler()).toEqual(antes());
    await context.setOffline(false);
    await clicarEFechar(page, 'Salvar');
    expect((await ler()).categories.lazer).toEqual({ nome: 'Passeios', arquivada: false });
  });

  test('a recusa do servidor é dita, e nada muda', async ({ page }) => {
    await abrirCadastros(page);
    await expect(item(page, 'Bia')).toBeVisible();
    await trocarRegras(SO_LEITURA);
    await abrir(page, 'Pessoas', 'Bia');
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('O servidor recusou. Nada foi salvo.');
    await botao(page, 'Arquivar').click();
    await expect(alerta(page)).toHaveText('O servidor recusou. O cadastro continua como estava.');
    expect(await ler()).toEqual(antes());
  });

  test('a resposta perdida trava o tipo da conta, e salvar de novo deixa um só', async ({ page, context }) => {
    const perder = () =>
      context.route(/documents:commit/, async (rota) => {
        await rota.fetch();
        await rota.abort();
      });
    const semResposta = 'O servidor não respondeu, e não dá para saber se salvou. Tente de novo: nada se repete.';
    await abrirCadastros(page);
    await abrir(page, 'Contas');
    await preencher(page, { Nome: 'Nova', Titular: 'Ana' });
    await perder();
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText(semResposta, { timeout: 20_000 });
    await expect(painel(page).getByLabel('Investimento')).toBeDisabled();
    await context.unroute(/documents:commit/);
    await preencher(page, { Nome: 'Nova de novo' });
    await clicarEFechar(page, 'Salvar');
    expect((await oNovo('accounts')).campos).toEqual({ nome: 'Nova de novo', tipo: 'caixa', titular: 'ana', fluxoDeCaixa: true, arquivada: false });

    await abrir(page, 'Categorias');
    await preencher(page, { Nome: 'Táxi', 'Dentro de': 'Transporte' });
    await perder();
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText(semResposta, { timeout: 20_000 });
    await expect(painel(page).getByLabel('Dentro de').getByRole('option')).toHaveText([NENHUMA, 'Lazer', 'Transporte']);
    await context.unroute(/documents:commit/);
    await clicarEFechar(page, 'Salvar');
    expect((await oNovo('categories')).campos).toEqual({ nome: 'Táxi', mae: 'transporte', arquivada: false });
  });

  test('arquivar de novo depois da resposta perdida não restaura', async ({ page, context }) => {
    await abrirCadastros(page);
    await abrir(page, 'Categorias', 'Lazer');
    await context.route(/documents:commit/, async (rota) => {
      await rota.fetch();
      await rota.abort();
    });
    await botao(page, 'Arquivar').click();
    await expect(alerta(page)).toHaveText('O servidor não respondeu, e não dá para saber se arquivou. Tente de novo: nada se repete.', { timeout: 20_000 });
    await context.unroute(/documents:commit/);
    await clicarEFechar(page, 'Arquivar');
    expect((await ler()).categories.lazer).toEqual({ nome: 'Lazer', arquivada: true });
  });

  test('o clique duplo no Salvar e no Arquivar envia uma vez', async ({ page, context }) => {
    const enviadas = await contarGravacoes(context);
    await abrirCadastros(page);
    await abrir(page, 'Categorias');
    await preencher(page, { Nome: 'Casa' });
    await botao(page, 'Salvar').dblclick();
    await expect(paineis(page)).toHaveCount(0);
    await passarOToqueDuplo(page);
    await expect(paineis(page)).toHaveCount(0);
    expect(enviadas).toHaveLength(1);
    await oNovo('categories');
    await abrir(page, 'Categorias', 'Casa');
    await botao(page, 'Arquivar').dblclick();
    await expect(item(page, 'Casa')).toHaveCount(0);
    await passarOToqueDuplo(page);
    await expect(paineis(page)).toHaveCount(0);
    expect(enviadas).toHaveLength(2);
  });
});

test.describe('a troca de tela', () => {
  const mes = (page: Page, qual: string) => page.getByRole('heading', { name: mesPorExtenso(qual) });
  const daConta = (page: Page) => page.getByRole('group', { name: 'Contas' }).getByRole('button', { name: 'Banco da Ana' });

  test('volta ao mesmo mês e à mesma conta, pelo menu e pelo Voltar', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(menu(page, 'Fluxo de caixa')).toHaveAttribute('aria-current', 'page');
    await daConta(page).click();
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    const endereco = page.url();
    for (const voltarPor of [() => menu(page, 'Fluxo de caixa').click(), () => page.goBack()]) {
      await menu(page, 'Cadastros').click();
      await expect(menu(page, 'Cadastros')).toHaveAttribute('aria-current', 'page');
      await expect(aba(page, 'Pessoas')).toHaveAttribute('aria-pressed', 'true');
      await expect(mes(page, '2027-01')).toHaveCount(0);
      expect(page.url()).toBe(endereco);
      await voltarPor();
      await expect(mes(page, '2027-01')).toBeVisible();
      await expect(daConta(page)).toHaveAttribute('aria-pressed', 'true');
    }
    await page.goForward();
    await expect(aba(page, 'Pessoas')).toBeVisible();
  });

  test('o Voltar fecha o painel, depois a tela, e o clique duplo no menu não sai da página', async ({ page }) => {
    await abrirCadastros(page);
    await abrir(page, 'Pessoas', 'Bia');
    await page.goBack();
    await expect(paineis(page)).toHaveCount(0);
    await expect(item(page, 'Bia')).toBeVisible();
    await page.goForward();
    await page.waitForTimeout(500);
    await expect(paineis(page)).toHaveCount(0);
    await expect(item(page, 'Bia')).toBeVisible();
    await menu(page, 'Fluxo de caixa').dblclick();
    await page.waitForTimeout(500);
    await expect(linha(page, 'Mercado')).toBeVisible();
    await menu(page, 'Cadastros').dblclick();
    await page.waitForTimeout(500);
    await page.goBack();
    await expect(linha(page, 'Mercado')).toBeVisible();
  });

  test('a página recarregada volta na mesma tela, sem o painel, e o menu continua valendo', async ({ page }) => {
    await abrirCadastros(page);
    await page.reload();
    await expect(aba(page, 'Pessoas')).toBeVisible();
    await abrir(page, 'Pessoas', 'Bia');
    await page.reload();
    await expect(item(page, 'Bia')).toBeVisible();
    await expect(paineis(page)).toHaveCount(0);
    await menu(page, 'Fluxo de caixa').click();
    await expect(linha(page, 'Mercado')).toBeVisible();
  });

  test('a falha que chega depois da troca de tela é dita na outra', async ({ page, context }) => {
    await abrirCadastros(page);
    await abrir(page, 'Pessoas', 'Bia');
    await preencher(page, { Nome: 'Beatriz' });
    const presas = await prender(context, /documents:batchGet/);
    await botao(page, 'Salvar').click();
    await page.goBack();
    await expect(paineis(page)).toHaveCount(0);
    await page.goBack();
    await expect(linha(page, 'Mercado')).toBeVisible();
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.', { timeout: 15_000 });
    await presas.soltar();
    expect(await ler()).toEqual(antes());
  });

  test('a queda da conexão é dita nas duas telas', async ({ page, context }) => {
    await abrirCadastros(page);
    await expect(item(page, 'Bia')).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByText('Sem conexão. Estes cadastros são de antes de ela cair.')).toBeVisible({ timeout: 20_000 });
    await menu(page, 'Fluxo de caixa').click();
    await expect(page.getByText('Sem conexão. Estes números são de antes de ela cair.')).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText(/^Sem conexão/)).toHaveCount(0, { timeout: 20_000 });
  });
});

for (const largura of [1280, 360]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`os cadastros cabem em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
      const comprido = 'NomeCompridoSemEspaçoNenhumParaCaberNaTelaDoCelular123456789';
      await gravar(`${CASA}/people/comprida`, { nome: comprido, arquivada: false });
      await gravar(`${CASA}/accounts/comprida`, { ...ANTES.accounts.carteira, nome: comprido, titular: 'comprida' });
      await gravar(`${CASA}/cards/comprido`, { ...ANTES.cards.azul, nome: comprido, titular: 'comprida', contaDebito: 'comprida', finais: '1111,2222,3333,4444,5555,6666,7777,8888,9999,0000' });
      await gravar(`${CASA}/categories/comprida`, { nome: comprido, mae: 'transporte', arquivada: false });
      const foto = (nome: string) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`) });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await entrar(page, 'Ana');
      await expect(linha(page, 'Mercado')).toBeVisible();
      expect(await cabe(page)).toBe(true);
      await foto('fluxo');
      await menu(page, 'Cadastros').click();
      for (const daAba of ['Pessoas', 'Contas', 'Cartões', 'Categorias']) {
        await aba(page, daAba).click();
        await expect(item(page, comprido)).toBeVisible();
        expect(await cabe(page)).toBe(true);
        await foto(daAba);
        await item(page, comprido).click();
        await expect(paineis(page)).toHaveCount(1);
        expect(await cabeNoPainel(page)).toBe(true);
        await foto(`${daAba}-formulario`);
        await clicarEFechar(page, 'Cancelar');
      }
      await abrir(page, 'Contas', 'Reserva');
      await botao(page, 'Conferir saldo').scrollIntoViewIfNeeded();
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('saldo');
    });
  }
}
