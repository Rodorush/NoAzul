import { expect, type Page } from '@playwright/test';
import { reais } from '../src/telas/formatos.ts';
import { apagar, criarContaGoogle, gravar, lerColecao, SO_LEITURA, trocarRegras, type Valor } from './emuladores.ts';
import { botao, cabe, cabeNoPainel, desfazer, entrar, paineis, painel, preencher, prender, recusaAVista, test } from './pagina.ts';

/*
 * A conferência dos saldos, com as âncoras que ela grava lidas de volta do servidor, com as regras do
 * `firestore.rules`. O dia é 10/12/2026, e a última conferência de todas foi em 09/12.
 */

const CASA = 'households/casa1';
const conta = { titular: 'p1', arquivada: false, tipo: 'caixa', fluxoDeCaixa: true };
const corrente = { ...conta, nome: 'Banco da Ana' };
const carteira = { ...conta, nome: 'Carteira' };
const manual = { natureza: 'despesa', origem: 'manual', status: 'realizado' };
const ANTES = {
  'conta-corrente-2026-12-08': { conta: 'corrente', data: '2026-12-08', valorCentavos: 100000 },
  'conta-carteira-2026-12-08': { conta: 'carteira', data: '2026-12-08', valorCentavos: 2000 },
  'caixa-2026-12-08': { data: '2026-12-08', valorCentavos: 0 },
};

const ancoras = () => lerColecao(`${CASA}/anchors`);
const ancora = (valorCentavos: number, id?: string, data = '2026-12-09') => ({ ...(id && { conta: id }), data, valorCentavos });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  const ana = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [ana] });
  const documentos: [string, Record<string, Valor>][] = [
    ['people/p1', { nome: 'Ana', arquivada: false }],
    ['accounts/corrente', corrente],
    ['accounts/carteira', carteira],
    ['accounts/reserva', { ...conta, nome: 'Reserva', tipo: 'investimento', fluxoDeCaixa: false }],
    ...Object.entries(ANTES).map(([id, campos]): [string, Record<string, Valor>] => [`anchors/${id}`, campos]),
    ['transactions/mercado', { ...manual, data: '2026-12-10', descricao: 'Mercado', valorCentavos: -5000, conta: 'corrente' }],
    ['transactions/feira', { ...manual, data: '2026-12-09', descricao: 'Feira', valorCentavos: -1000 }],
    ['transactions/padaria', { ...manual, data: '2026-12-10', descricao: 'Padaria', valorCentavos: -700 }],
    ['transactions/luz', { ...manual, data: '2026-12-15', descricao: 'Luz', valorCentavos: -8000, conta: 'corrente', status: 'previsto' }],
  ];
  await Promise.all(documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

test.afterEach(() => trocarRegras());

const contas = (page: Page) => page.getByRole('group', { name: 'Contas' });
const saldoDe = (page: Page, nome: string) => contas(page).getByRole('button', { name: nome });
const conferir = (page: Page) => page.getByRole('button', { name: 'Conferir', exact: true });
const campo = (page: Page, nome: string) => painel(page).getByRole('textbox', { name: nome });
const trocarSinal = (page: Page, nome: string) => painel(page).getByRole('button', { name: `Trocar o sinal do saldo: ${nome}` });
/** O que está embaixo do campo, ligado a ele. */
const embaixo = async (page: Page, nome: string) => painel(page).locator(`[id="${await campo(page, nome).getAttribute('aria-describedby')}"]`);

/** Abre a conferência de todas as contas ou, com o [nome], a de uma só. */
async function abrirConferencia(page: Page, nome?: string) {
  if (nome) await saldoDe(page, nome).click();
  await conferir(page).click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(nome ? `Conferir ${nome}` : 'Conferir os saldos');
}

async function salvar(page: Page) {
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(0);
}

test.describe('conferir todas', () => {
  test('mostra a diferença de cada conta e a do total, e grava as âncoras no fim de ontem', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(saldoDe(page, 'Todas')).toContainText(reais(95300));
    await abrirConferencia(page);
    await expect(campo(page, 'Banco da Ana')).toBeFocused();
    await expect(painel(page).getByRole('textbox')).toHaveCount(2);
    // Cada campo já vem com o que o app espera, e só a diferença aparece embaixo dele.
    await expect(campo(page, 'Banco da Ana')).toHaveValue('950,00');
    await expect(campo(page, 'Carteira')).toHaveValue('20,00');
    await expect(campo(page, 'Banco da Ana')).not.toHaveAttribute('aria-describedby');
    await expect(painel(page)).not.toContainText('O app espera:');
    await expect(painel(page)).toContainText(`Sem conta, desde a última conferência de todas: ${reais(-1700)}`);
    await expect(painel(page)).toContainText(`Total pelo app: ${reais(95300)}`);
    // Os sem conta saem do total ao salvar, e o painel diz isso antes.
    await expect(painel(page)).toContainText(`Diferença no total: +${reais(1700)}`);
    await expect(painel(page)).not.toContainText('Lançamentos sem conta');

    await preencher(page, { 'Banco da Ana': '940' });
    await expect(await embaixo(page, 'Banco da Ana')).toHaveText(`Diferença: ${reais(-1000)}`);
    await preencher(page, { Carteira: '' });
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Carteira: '30' });
    await expect(await embaixo(page, 'Carteira')).toContainText(`Diferença: +${reais(1000)}`);
    await expect(painel(page)).toContainText(`Diferença no total: +${reais(1700)}`);
    await preencher(page, { Carteira: '13' });
    await expect(painel(page)).not.toContainText('Diferença no total');
    await expect(painel(page)).toContainText('A diferença é o que falta lançar ou marcar com ✓. A diferença de uma conta pode ser um lançamento sem conta');
    await salvar(page);

    // O saldo digitado sem o que os realizados de hoje movem: o mercado na conta, a padaria no caixa todo.
    expect(await ancoras()).toEqual({
      ...ANTES,
      'conta-corrente-2026-12-09': ancora(99000, 'corrente'),
      'conta-carteira-2026-12-09': ancora(1300, 'carteira'),
      'caixa-2026-12-09': ancora(700),
    });
    await expect(saldoDe(page, 'Banco da Ana')).toContainText(reais(94000));
    await expect(saldoDe(page, 'Carteira')).toContainText(reais(1300));
    await expect(saldoDe(page, 'Todas')).toContainText(reais(95300));
    await expect(page.getByText('No banco hoje, pelo app. Conferido em 10/12.')).toBeVisible();
  });

  test('conferir de novo no mesmo dia troca os saldos daquele dia', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirConferencia(page);
    await preencher(page, { 'Banco da Ana': '940', Carteira: '13' });
    await salvar(page);
    await abrirConferencia(page);
    // O que foi salvo volta preenchido, e o sem conta já descontado sai da conta.
    await expect(campo(page, 'Banco da Ana')).toHaveValue('940,00');
    await expect(painel(page)).not.toContainText('Sem conta, desde');
    await expect(painel(page)).not.toContainText('Diferença');
    await preencher(page, { 'Banco da Ana': '900', Carteira: '0' });
    // O Enter num campo salva.
    await campo(page, 'Carteira').press('Enter');
    await expect(paineis(page)).toHaveCount(0);
    expect(await ancoras()).toEqual({
      ...ANTES,
      'conta-corrente-2026-12-09': ancora(95000, 'corrente'),
      'conta-carteira-2026-12-09': ancora(0, 'carteira'),
      'caixa-2026-12-09': ancora(700),
    });
    await expect(saldoDe(page, 'Carteira')).toContainText(reais(0));
  });

  test('mudar só uma conta mantém o saldo das outras, e o campo não tocado acompanha o aviso que chega', async ({ page }) => {
    await apagar(`${CASA}/transactions/feira`);
    await apagar(`${CASA}/transactions/padaria`);
    await entrar(page, 'Ana');
    await abrirConferencia(page);
    // O foco marca o valor todo, e o que se digita entra no lugar dele.
    await page.keyboard.type('940');
    await expect(campo(page, 'Banco da Ana')).toHaveValue('940');
    await gravar(`${CASA}/transactions/pao`, { ...manual, data: '2026-12-10', descricao: 'Pão', valorCentavos: -300, conta: 'carteira' });
    await expect(campo(page, 'Carteira')).toHaveValue('17,00');
    await expect(campo(page, 'Banco da Ana')).toHaveValue('940');
    await salvar(page);
    expect(await ancoras()).toEqual({
      ...ANTES,
      'conta-corrente-2026-12-09': ancora(99000, 'corrente'),
      'conta-carteira-2026-12-09': ancora(2000, 'carteira'),
      'caixa-2026-12-09': ancora(0),
    });
    await expect(saldoDe(page, 'Banco da Ana')).toContainText(reais(94000));
    await expect(saldoDe(page, 'Carteira')).toContainText(reais(1700));
  });

  test('a primeira conferência vira o ponto de partida', async ({ page }) => {
    await Promise.all([...Object.keys(ANTES).map((id) => apagar(`${CASA}/anchors/${id}`)), apagar(`${CASA}/transactions/padaria`)]);
    await entrar(page, 'Ana');
    await expect(page.getByText('Nenhum saldo conferido', { exact: true })).toBeVisible();
    await abrirConferencia(page);
    await expect(campo(page, 'Banco da Ana')).toHaveValue('');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { 'Banco da Ana': '1.234,56', Carteira: '-0' });
    await expect(await embaixo(page, 'Banco da Ana')).toHaveText('Primeira conferência: o saldo vira o ponto de partida.');
    await expect(painel(page)).not.toContainText('Total pelo app');
    await salvar(page);
    expect(await ancoras()).toEqual({
      'conta-corrente-2026-12-09': ancora(128456, 'corrente'),
      'conta-carteira-2026-12-09': ancora(0, 'carteira'),
      'caixa-2026-12-09': ancora(0),
    });
    await expect(saldoDe(page, 'Todas')).toContainText(reais(123456));
  });

  test('com o dia virado e o painel aberto, vale o dia de salvar', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-11T02:59:00Z'));
    await entrar(page, 'Ana');
    await abrirConferencia(page);
    await preencher(page, { 'Banco da Ana': '940', Carteira: '13' });
    await page.clock.setFixedTime(new Date('2026-12-11T03:01:00Z'));
    await salvar(page);
    // O mercado e a padaria são de ontem agora, e já estão no saldo digitado.
    expect(await ancoras()).toEqual({
      ...ANTES,
      'conta-corrente-2026-12-10': ancora(94000, 'corrente', '2026-12-10'),
      'conta-carteira-2026-12-10': ancora(1300, 'carteira', '2026-12-10'),
      'caixa-2026-12-10': ancora(0, undefined, '2026-12-10'),
    });
  });

  test('sem conta no fluxo de caixa, não há o que conferir', async ({ page }) => {
    await gravar(`${CASA}/accounts/corrente`, { ...corrente, fluxoDeCaixa: false });
    await gravar(`${CASA}/accounts/carteira`, { ...carteira, arquivada: true });
    await entrar(page, 'Ana');
    await abrirConferencia(page);
    await expect(painel(page)).toContainText('Nenhuma conta está no fluxo de caixa. Marque uma em Cadastros.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
  });
});

test.describe('conferir uma conta', () => {
  test('grava só a âncora dela, e as outras ficam como estão', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirConferencia(page, 'Carteira');
    await expect(painel(page).getByRole('textbox')).toHaveCount(1);
    await expect(painel(page)).toContainText('As outras contas ficam como estão.');
    await expect(painel(page)).not.toContainText('Total pelo app');
    await preencher(page, { Carteira: '15,50' });
    await expect(await embaixo(page, 'Carteira')).toContainText(`Diferença: ${reais(-450)}`);
    await salvar(page);
    expect(await ancoras()).toEqual({ ...ANTES, 'conta-carteira-2026-12-09': ancora(1550, 'carteira') });
    await expect(page.getByText('No banco hoje, pelo app. Conferido em 10/12.')).toBeVisible();
    await saldoDe(page, 'Todas').click();
    await expect(page.getByText('Conferência mais antiga: 09/12.')).toBeVisible();
  });

  test('o lançamento sem conta ganha a conta por cima, e o saldo digitado fica', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirConferencia(page, 'Banco da Ana');
    const itens = painel(page).getByRole('listitem');
    await expect(itens).toHaveText([`Feira09/12${reais(-1000)}`, `Padaria10/12${reais(-700)}`]);
    await preencher(page, { 'Banco da Ana': '943' });
    await expect(await embaixo(page, 'Banco da Ana')).toContainText(`Diferença: ${reais(-700)}`);
    await itens.filter({ hasText: 'Padaria' }).click();
    await expect(paineis(page)).toHaveCount(2);
    await preencher(page, { Conta: 'Banco da Ana' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    await expect(itens).toHaveCount(1);
    await expect(campo(page, 'Banco da Ana')).toHaveValue('943');
    await expect(campo(page, 'Banco da Ana')).not.toHaveAttribute('aria-describedby');

    // O apagado por engano volta pelo Desfazer, que aparece no próprio painel.
    await painel(page).getByRole('button', { name: 'Feira' }).click();
    await botao(page, 'Apagar').click();
    await expect(itens).toHaveCount(0);
    await desfazer(page);
    await expect(itens).toHaveCount(1);
    await expect(campo(page, 'Banco da Ana')).toHaveValue('943');

    // A lista avisa e não trava.
    await salvar(page);
    expect(await ancoras()).toEqual({ ...ANTES, 'conta-corrente-2026-12-09': ancora(100000, 'corrente') });
    await expect(saldoDe(page, 'Banco da Ana')).toContainText(reais(94300));
  });
});

test.describe('o que se digita', () => {
  test('o saldo negativo vai com o "-" do teclado ou com o botão, e o que não é valor trava o Salvar', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirConferencia(page, 'Carteira');
    const digitar = (texto: string) => page.keyboard.type(texto);
    await digitar('abc');
    await expect(campo(page, 'Carteira')).toHaveAttribute('aria-invalid', 'true');
    await expect(await embaixo(page, 'Carteira')).toHaveText('Exemplo: 1.234,56, ou -50,00 no negativo');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Carteira: '' });

    // O botão não tira o foco do campo, e o que vem depois entra no fim.
    await trocarSinal(page, 'Carteira').click();
    await expect(campo(page, 'Carteira')).toBeFocused();
    await digitar('50');
    await expect(campo(page, 'Carteira')).toHaveValue('-50');
    await campo(page, 'Carteira').press('Home');
    await trocarSinal(page, 'Carteira').click();
    await digitar(',5');
    await expect(campo(page, 'Carteira')).toHaveValue('50,5');
    await trocarSinal(page, 'Carteira').click();
    await expect(await embaixo(page, 'Carteira')).toContainText(`Diferença: ${reais(-7050)}`);
    await salvar(page);
    expect((await ancoras())['conta-carteira-2026-12-09']).toEqual(ancora(-5050, 'carteira'));
    await expect(saldoDe(page, 'Carteira')).toContainText(reais(-5050));
  });

  test('o Tab vai de um saldo ao outro', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirConferencia(page);
    await page.keyboard.type('940');
    await page.keyboard.press('Tab');
    await expect(campo(page, 'Carteira')).toBeFocused();
    await page.keyboard.type('13');
    await page.keyboard.press('Tab');
    await expect(botao(page, 'Cancelar')).toBeFocused();
  });

  test('o clique fora fecha só enquanto nada mudou, e o cancelado não volta', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirConferencia(page);
    await page.mouse.click(20, 400);
    await expect(paineis(page)).toHaveCount(0);
    await expect(conferir(page)).toBeFocused();
    await abrirConferencia(page);
    await preencher(page, { Carteira: '13' });
    await page.mouse.click(20, 400);
    await page.waitForTimeout(300);
    await expect(campo(page, 'Carteira')).toHaveValue('13');
    await page.goBack();
    await expect(paineis(page)).toHaveCount(0);
    await abrirConferencia(page);
    await expect(campo(page, 'Carteira')).toHaveValue('20,00');
    await page.keyboard.press('Escape');
    await expect(paineis(page)).toHaveCount(0);
    expect(await ancoras()).toEqual(ANTES);
  });

  test('dois cliques em Salvar enviam um só', async ({ page, context }) => {
    let envios = 0;
    await context.route(/documents:commit/, (rota) => {
      envios++;
      return rota.continue();
    });
    await entrar(page, 'Ana');
    await abrirConferencia(page);
    await preencher(page, { 'Banco da Ana': '940', Carteira: '13' });
    await botao(page, 'Salvar').dblclick();
    await expect(paineis(page)).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(envios).toBe(1);
  });
});

test.describe('a conta que sai do fluxo de caixa em outro aparelho', () => {
  test('na conferência só dela, a tela diz isso e não salva', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirConferencia(page, 'Carteira');
    await preencher(page, { Carteira: '13' });
    await gravar(`${CASA}/accounts/carteira`, { ...carteira, fluxoDeCaixa: false });
    await expect(painel(page).getByRole('alert')).toHaveText('Esta conta saiu do fluxo de caixa em outro aparelho.');
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Conferir Carteira');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await botao(page, 'Cancelar').click();
    await expect(paineis(page)).toHaveCount(0);
    expect(await ancoras()).toEqual(ANTES);
  });

  test('na de todas, o campo dela some, e o resto fica', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirConferencia(page);
    await preencher(page, { 'Banco da Ana': '940', Carteira: '' });
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await gravar(`${CASA}/accounts/carteira`, { ...carteira, arquivada: true });
    await expect(painel(page).getByRole('textbox')).toHaveCount(1);
    await expect(campo(page, 'Banco da Ana')).toHaveValue('940');
    await salvar(page);
    expect(await ancoras()).toEqual({
      ...ANTES,
      'conta-corrente-2026-12-09': ancora(99000, 'corrente'),
      'caixa-2026-12-09': ancora(700),
    });
  });
});

test.describe('quando a gravação falha', () => {
  const DEPOIS = {
    ...ANTES,
    'conta-corrente-2026-12-09': ancora(99000, 'corrente'),
    'conta-carteira-2026-12-09': ancora(1300, 'carteira'),
    'caixa-2026-12-09': ancora(700),
  };

  async function digitarESalvar(page: Page) {
    await abrirConferencia(page);
    await preencher(page, { 'Banco da Ana': '940', Carteira: '13' });
    await botao(page, 'Salvar').click();
  }

  /** A falha dita, o que foi digitado no lugar e nenhuma âncora gravada. */
  async function nadaSalvo(page: Page, falha: string, espera = 10_000) {
    await expect(painel(page).getByRole('alert')).toHaveText(`${falha} Nada foi salvo.`, { timeout: espera });
    await expect(campo(page, 'Banco da Ana')).toHaveValue('940');
    await expect(campo(page, 'Carteira')).toHaveValue('13');
    expect(await ancoras()).toEqual(ANTES);
  }

  test('sem internet, nada é salvo, nem na volta dela', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(conferir(page)).toBeVisible();
    await context.setOffline(true);
    await digitarESalvar(page);
    await nadaSalvo(page, 'Sem conexão.');
    await context.setOffline(false);
    await page.waitForTimeout(3_000);
    expect(await ancoras()).toEqual(ANTES);
    await salvar(page);
    expect(await ancoras()).toEqual(DEPOIS);
  });

  test('a recusa do servidor é dita', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(conferir(page)).toBeVisible();
    await trocarRegras(SO_LEITURA);
    await digitarESalvar(page);
    await nadaSalvo(page, 'O servidor recusou.');
  });

  test('na tela baixa, com o painel no topo, ela aparece sem rolar', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirConferencia(page);
    await preencher(page, { 'Banco da Ana': '940', Carteira: '13' });
    await trocarRegras(SO_LEITURA);
    await recusaAVista(page, 'O servidor recusou. Nada foi salvo.');
  });

  test('a conexão que trava não grava, nem depois do prazo', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(conferir(page)).toBeVisible();
    const presas = await prender(context, /documents:batchGet/);
    await digitarESalvar(page);
    await expect(painel(page).getByRole('button', { name: 'Salvando…' })).toBeDisabled();
    await expect(campo(page, 'Carteira')).toBeDisabled();
    await expect(trocarSinal(page, 'Carteira')).toBeDisabled();
    // O Esc não fecha enquanto salva.
    await page.keyboard.press('Escape');
    await nadaSalvo(page, 'Sem conexão.', 15_000);
    await presas.soltar();
    await page.waitForTimeout(2_000);
    expect(await ancoras()).toEqual(ANTES);
  });

  test('a resposta perdida diz que não sabe, e salvar de novo deixa o mesmo', async ({ page, context }) => {
    test.setTimeout(60_000);
    await entrar(page, 'Ana');
    await expect(conferir(page)).toBeVisible();
    await context.route(/documents:commit/, async (rota) => {
      await rota.fetch();
      await rota.abort();
    });
    await digitarESalvar(page);
    await expect(painel(page).getByRole('alert')).toHaveText(
      'O servidor não respondeu, e não dá para saber se salvou. Tente de novo: nada se repete.', { timeout: 20_000 },
    );
    // A escuta já traz o saldo gravado.
    await expect(campo(page, 'Banco da Ana')).not.toHaveAttribute('aria-describedby');
    await context.unroute(/documents:commit/);
    await salvar(page);
    expect(await ancoras()).toEqual(DEPOIS);
  });
});

for (const largura of [1280, 360]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`a conferência cabe em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
      const comprido = 'ContaDeNomeCompridoSemEspaçoNenhumParaCaberNaTelaDoCelular123456789';
      await gravar(`${CASA}/accounts/comprida`, { ...conta, nome: comprido });
      await gravar(`${CASA}/transactions/longa`, { ...manual, data: '2026-12-10', descricao: comprido, valorCentavos: -123456789 });
      const foto = (nome: string) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`) });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await entrar(page, 'Ana');
      await expect(conferir(page)).toBeVisible();
      expect(await cabe(page)).toBe(true);
      await foto('linha');
      await abrirConferencia(page);
      await preencher(page, { 'Banco da Ana': '950', Carteira: '-9.999.999.999.999,99' });
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('todas');
      await preencher(page, { [comprido]: 'x' });
      await botao(page, 'Cancelar').scrollIntoViewIfNeeded();
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('todas-fim');
      await botao(page, 'Cancelar').click();
      await abrirConferencia(page, 'Banco da Ana');
      await preencher(page, { 'Banco da Ana': '943' });
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('uma');
    });
  }
}
