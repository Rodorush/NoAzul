import { type BrowserContext, expect, type Page } from '@playwright/test';
import { reais } from '../src/telas/formatos.ts';
import { apagar, criarContaGoogle, gravar, lerColecao, SO_LEITURA, trocarRegras, type Valor } from './emuladores.ts';
import { barra, botao, cabe, cabeNoPainel, desfazer, entrar, linha, linhas, paineis, painel, passarOToqueDuplo, preencher, prender, test } from './pagina.ts';

/*
 * A caixa de entrada, com o que ela grava conferido no servidor campo a campo, com as regras do
 * `firestore.rules`. O dia é 10/12/2026. A Cloud Function não roda aqui: o que ela faria com o aviso lido de
 * novo, o teste grava no lugar dela.
 */

const CASA = 'households/casa1';
const DESFEITO = 'O aviso voltou para a caixa.';
const VAZIA = 'Nada para ver. O aviso do banco que não vira lançamento sozinho e a receita sem categoria aparecem aqui.';
const mercado = {
  data: '2026-12-10', descricao: 'Mercado', valorCentavos: -5000, status: 'realizado', natureza: 'despesa', origem: 'manual', conta: 'corrente',
};
/** Das 23h30 de 09/12 em Brasília, com a fração de segundo que o Android grava. */
const estorno = {
  pacote: 'com.mercadopago.wallet',
  titulo: 'Loja  te devolveu R$ 10,00',
  texto: 'Para mais detalhes,\nacesse aqui.',
  postedAt: { instante: '2026-12-10T02:30:00.123456Z' },
  userId: 'ana',
  status: 'naoEntendida',
};
const semCartao = {
  pacote: 'com.nu.production',
  titulo: 'LOJA EXEMPLO',
  texto: 'R$ 12,34 com cartão final 0000',
  canal: 'compras',
  postedAt: { instante: '2026-12-09T15:00:00Z' },
  userId: 'ana',
  status: 'semCadastro',
  motivo: 'semCartao',
};

const lancamentos = () => lerColecao(`${CASA}/transactions`);
const compras = () => lerColecao(`${CASA}/purchases`);
const avisos = () => lerColecao(`${CASA}/captures`);
const gravarAviso = (id: string, campos: Record<string, Valor>) => gravar(`${CASA}/captures/${id}`, campos);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  const ana = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [ana] });
  const conta = { titular: 'p1', arquivada: false, tipo: 'caixa', fluxoDeCaixa: true };
  const documentos: [string, Record<string, Valor>][] = [
    ['people/p1', { nome: 'Ana', arquivada: false }],
    ['accounts/corrente', { ...conta, nome: 'Banco da Ana' }],
    ['accounts/carteira', { ...conta, nome: 'Carteira' }],
    ['cards/azul', { nome: 'Azul', titular: 'p1', arquivada: false, contaDebito: 'corrente', diaFechamento: 20, diaVencimento: 28 }],
    ['categories/casa', { nome: 'Casa', arquivada: false }],
    ['anchors/conta-corrente-2026-12-08', { conta: 'corrente', data: '2026-12-08', valorCentavos: 100000 }],
    ['transactions/mercado', mercado],
    ['captures/estorno', estorno],
    ['captures/semCartao', semCartao],
    // O que a caixa não mostra.
    ['captures/jaLancada', { ...semCartao, titulo: 'JA LANCADA', status: 'lancada', lancamento: 'transactions/mercado' }],
    ['captures/propaganda', { ...semCartao, titulo: 'PROPAGANDA', status: 'ignorada', motivo: 'propaganda' }],
    ['captures/lendo', { ...semCartao, titulo: 'LENDO', status: 'nova' }],
  ];
  await Promise.all(documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

test.afterEach(() => trocarRegras());

const faixa = (page: Page) => page.getByRole('button', { name: /para ver .*na caixa de entrada/ });
const faixaDasReceitas = (page: Page) => page.getByRole('button', { name: /^\d+ receitas? sem categoria na caixa de entrada/ });
const itens = (page: Page) => painel(page).getByRole('listitem');
const naCaixa = (page: Page, texto: string) => itens(page).filter({ hasText: texto });
const acao = (page: Page, rotulo: string, titulo: string) => painel(page).getByRole('button', { name: `${rotulo}: ${titulo}` });
const noBanco = (page: Page) => page.getByRole('group', { name: 'Contas' }).getByRole('button', { name: /Banco da Ana/ });

async function abrirCaixa(page: Page) {
  await faixa(page).click();
  await expect(painel(page).getByRole('heading', { name: 'Caixa de entrada' })).toBeVisible();
}

/** Abre o formulário pelo aviso do [titulo], preenche os [campos] e salva. */
async function lancar(page: Page, titulo: string, campos: Record<string, string>) {
  await acao(page, 'Lançar', titulo).click();
  await preencher(page, campos);
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(1);
}

test.describe('a caixa', () => {
  test('a faixa conta os avisos e os mostra do mais novo para o mais antigo, com o texto e o motivo', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(faixa(page)).toContainText('2 avisos para ver na caixa de entrada');
    await abrirCaixa(page);
    await expect(itens(page)).toHaveCount(2);
    const [novo, antigo] = [itens(page).first(), itens(page).last()];
    await expect(novo).toContainText('Mercado Pago · 09/12 23:30');
    await expect(novo.getByRole('heading')).toHaveText('Loja te devolveu R$ 10,00');
    expect(await novo.innerText()).toContain('Para mais detalhes,\nacesse aqui.');
    await expect(novo).toContainText('Este aviso não foi reconhecido. Lance à mão ou descarte.');
    await expect(novo.getByRole('button')).toHaveText(['Descartar', 'Lançar']);
    await expect(antigo).toContainText('Nubank · 09/12 12:00');
    await expect(antigo).toContainText('Nenhum cartão ativo deste banco tem o final do aviso.');
    await expect(antigo.getByRole('button')).toHaveText(['Ler de novo', 'Descartar', 'Lançar']);
  });

  test('o aviso que chega ou é resolvido no celular muda a caixa sem recarregar', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await gravarAviso('chegou', {
      ...estorno, titulo: 'Aviso novo', postedAt: { instante: '2026-12-10T11:00:00Z' }, status: 'semCadastro', motivo: 'motivoDeAmanha',
    });
    await expect(itens(page)).toHaveCount(3);
    await expect(itens(page).first()).toContainText('Aviso novo');
    await expect(itens(page).first()).toContainText('O aviso não achou a conta ou o cartão onde cair.');
    for (const id of ['chegou', 'estorno', 'semCartao']) await gravarAviso(id, { ...estorno, status: 'lancada' });
    await expect(itens(page)).toHaveCount(0);
    await expect(painel(page)).toContainText(VAZIA);
    await botao(page, 'Fechar').click();
    await expect(paineis(page)).toHaveCount(0);
    await expect(linha(page, 'Mercado')).toBeVisible();
    await expect(faixa(page)).toHaveCount(0);
    await gravarAviso('chegou', estorno);
    await expect(faixa(page)).toContainText('1 aviso para ver na caixa de entrada');
  });

  test('o Voltar e o Esc fecham um painel por vez, e o clique fora fecha só a caixa', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    await expect(paineis(page)).toHaveCount(2);
    await preencher(page, { Valor: '12' });
    await page.mouse.click(20, 400);
    await page.waitForTimeout(300);
    await expect(painel(page).getByLabel('Valor')).toHaveValue('12');
    await page.goBack();
    await expect(paineis(page)).toHaveCount(1);
    await expect(acao(page, 'Lançar', 'LOJA EXEMPLO')).toBeFocused();
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    // O que foi cancelado não volta preenchido.
    await expect(painel(page).getByLabel('Valor')).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(paineis(page)).toHaveCount(1);
    await page.mouse.click(20, 400);
    await expect(paineis(page)).toHaveCount(0);
    await expect(faixa(page)).toBeFocused();
    expect(await avisos()).toMatchObject({ estorno, semCartao });
  });
});

test.describe('lançar', () => {
  test('a receita abre com o dia, o título e o texto do aviso, e tira o aviso da caixa', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(noBanco(page)).toContainText(reais(95000));
    await abrirCaixa(page);
    await acao(page, 'Lançar', 'Loja te devolveu R$ 10,00').click();
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Novo lançamento');
    await expect(painel(page)).toContainText('Aviso do banco');
    await expect(painel(page)).toContainText('Para mais detalhes,');
    await expect(painel(page).getByLabel('Valor')).toBeFocused();
    await expect(painel(page).getByLabel('Data')).toHaveValue('2026-12-09');
    await expect(painel(page).getByLabel('Descrição')).toHaveValue('Loja te devolveu R$ 10,00');
    await expect(painel(page).getByLabel('Conta')).toHaveValue('');
    await painel(page).getByLabel('Receita').check();
    await preencher(page, { Valor: '10', Conta: 'Banco da Ana', Categoria: 'Casa' });
    await botao(page, 'Salvar').click();
    // De volta à caixa, para o próximo.
    await expect(paineis(page)).toHaveCount(1);
    await expect(itens(page)).toHaveCount(1);
    expect(await lancamentos()).toEqual({
      mercado,
      'cap-estorno': {
        data: '2026-12-09', descricao: 'Loja te devolveu R$ 10,00', valorCentavos: 1000, status: 'realizado', natureza: 'receita', origem: 'manual', conta: 'corrente', categoria: 'casa',
      },
    });
    expect((await avisos()).estorno).toEqual({ ...estorno, status: 'lancada', lancamento: 'transactions/cap-estorno' });
    await botao(page, 'Fechar').click();
    await expect(faixa(page)).toContainText('1 aviso');
    await expect(linha(page, 'Loja te devolveu')).toContainText('recebido');
    await expect(noBanco(page)).toContainText(reais(96000));
  });

  test('a categoria nova se cadastra no formulário do aviso, que continua com o que foi digitado', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Lançar', 'Loja te devolveu R$ 10,00').click();
    await painel(page).getByLabel('Receita').check();
    await preencher(page, { Valor: '10' });
    await botao(page, 'Nova categoria').click();
    await expect(paineis(page)).toHaveCount(3);
    await preencher(page, { Nome: 'Devoluções' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(2);
    await expect(painel(page)).toContainText('Aviso do banco');
    await passarOToqueDuplo(page);
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    const nova = Object.entries(await lerColecao(`${CASA}/categories`)).find(([, c]) => c.nome === 'Devoluções');
    expect((await lancamentos())['cap-estorno']).toMatchObject({ valorCentavos: 1000, natureza: 'receita', categoria: nova?.[0] });
  });

  test('a compra no cartão vai para a fatura, e o motivo sai do aviso', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    await painel(page).getByLabel('Cartão', { exact: true }).check();
    await painel(page).getByRole('combobox', { name: 'Cartão' }).selectOption('Azul');
    await preencher(page, { Valor: '12,34', Parcelas: '2' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect(await compras()).toEqual({
      'cap-semCartao': { cartao: 'azul', data: '2026-12-09', descricao: 'LOJA EXEMPLO', valorCentavos: -1234, parcelas: 2, origem: 'manual' },
    });
    const { motivo: _, ...semMotivo } = semCartao;
    expect((await avisos()).semCartao).toEqual({ ...semMotivo, status: 'lancada', lancamento: 'purchases/cap-semCartao' });
    expect(await lancamentos()).toEqual({ mercado });
    await botao(page, 'Fechar').click();
    await expect(linha(page, 'Fatura Azul')).toBeVisible();
  });

  test('a despesa e a transferência, e o lançado se edita e se apaga como os outros', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await lancar(page, 'LOJA EXEMPLO', { Valor: '12,34', Data: '2026-12-10', Descrição: 'Loja', Conta: 'Banco da Ana' });
    const despesa = { ...mercado, descricao: 'Loja', valorCentavos: -1234 };
    expect((await lancamentos())['cap-semCartao']).toEqual(despesa);
    await acao(page, 'Lançar', 'Loja te devolveu R$ 10,00').click();
    await painel(page).getByLabel('Transferência').check();
    await preencher(page, { Valor: '10', De: 'Banco da Ana', Para: 'Carteira' });
    await botao(page, 'Salvar').click();
    await expect(painel(page)).toContainText('Nada para ver.');
    expect((await lancamentos())['cap-estorno']).toEqual({
      data: '2026-12-09', descricao: 'Loja te devolveu R$ 10,00', valorCentavos: -1000, status: 'realizado', natureza: 'transferencia', origem: 'manual', conta: 'corrente', contraConta: 'carteira',
    });
    await passarOToqueDuplo(page);
    await botao(page, 'Fechar').click();
    await expect(paineis(page)).toHaveCount(0);

    const abrir = () => linhas(page).getByRole('button', { name: 'Loja', exact: true }).click();
    await abrir();
    await expect(painel(page)).not.toContainText('Aviso do banco');
    await preencher(page, { Valor: '15' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(0);
    await abrir();
    await botao(page, 'Apagar').click();
    await expect(barra(page)).toContainText('Lançamento apagado.');
    expect(Object.keys(await lancamentos()).sort()).toEqual(['cap-estorno', 'mercado']);
    await desfazer(page);
    await expect(barra(page)).toBeEmpty();
    expect((await lancamentos())['cap-semCartao']).toEqual({ ...despesa, valorCentavos: -1500 });
    // Apagar o lançamento não traz o aviso de volta, como no app.
    await expect(faixa(page)).toHaveCount(0);
  });

  test('dois cliques em Salvar enviam um só', async ({ page, context }) => {
    const envios = await contarEnvios(context);
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    await preencher(page, { Valor: '12,34' });
    await botao(page, 'Salvar').dblclick();
    await expect(paineis(page)).toHaveCount(1);
    await expect(itens(page)).toHaveCount(1);
    expect(envios.quantos).toBe(1);
  });

  test('o aviso resolvido no celular com o formulário aberto não é lançado outra vez', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    await preencher(page, { Valor: '12,34' });
    const lancado = { ...semCartao, status: 'lancada', lancamento: 'purchases/cap-semCartao' };
    await gravarAviso('semCartao', lancado);
    await expect(painel(page).getByRole('alert')).toHaveText('Este aviso já saiu da caixa de entrada. Se foi lançado, está na lista.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await expect(painel(page).getByLabel('Valor')).toHaveValue('12,34');
    // O Enter também não salva.
    await painel(page).getByLabel('Descrição').press('Enter');
    await page.waitForTimeout(500);
    await botao(page, 'Cancelar').click();
    await expect(itens(page)).toHaveCount(1);
    expect(await lancamentos()).toEqual({ mercado });
    expect((await avisos()).semCartao).toEqual(lancado);
  });
});

test.describe('a receita sem categoria', () => {
  const ESPERA = 'Receita sem categoria. Ela já está lançada.';
  const receita = { ...mercado, natureza: 'receita' };
  const pix = { ...receita, data: '2026-12-09', descricao: 'CARLA EXEMPLO', valorCentavos: 7000, origem: 'captura', captura: 'p2' };
  const venda = { ...receita, data: '2026-11-03', descricao: 'Venda da cadeira', valorCentavos: 15000 };
  const doTeste: Record<string, Record<string, Valor>> = {
    'cap-p2': pix,
    venda,
    // O que ensina a sugestão, e o que a caixa não mostra.
    'cap-p1': { ...pix, data: '2026-11-05', categoria: 'vendas', captura: 'p1' },
    rende: { ...receita, descricao: 'Rendimento', valorCentavos: 47, conta: 'reserva' },
    salario: { ...receita, data: '2026-12-20', descricao: 'Salário', valorCentavos: 300000, status: 'previsto' },
  };
  const sugerida = (page: Page) => itens(page).getByRole('button', { name: 'Aceitar a categoria sugerida: Vendas' });

  test.beforeEach(async () => {
    const reserva = { nome: 'Reserva', titular: 'p1', arquivada: false, tipo: 'investimento', fluxoDeCaixa: false };
    await Promise.all([
      gravar(`${CASA}/accounts/reserva`, reserva),
      gravar(`${CASA}/categories/vendas`, { nome: 'Vendas', arquivada: false }),
      ...Object.entries(doTeste).map(([id, campos]) => gravar(`${CASA}/transactions/${id}`, campos)),
    ]);
  });

  test('aparece depois dos avisos, já no saldo, e a sugerida se aceita num clique', async ({ page, context }) => {
    const envios = await contarEnvios(context);
    await entrar(page, 'Ana');
    await expect(faixa(page)).toHaveText(/^2 avisos para ver e 2 receitas sem categoria na caixa de entrada/);
    await expect(noBanco(page)).toContainText(reais(102000));
    await abrirCaixa(page);
    await expect(itens(page).getByRole('heading')).toHaveText([
      'Loja te devolveu R$ 10,00', 'LOJA EXEMPLO', 'CARLA EXEMPLO', 'Venda da cadeira',
    ]);
    const [doPix, daVenda] = [naCaixa(page, 'CARLA EXEMPLO'), naCaixa(page, 'Venda da cadeira')];
    await expect(doPix).toContainText(`Banco da Ana · 09/12/2026CARLA EXEMPLO${reais(7000)}${ESPERA}`);
    await expect(doPix.getByRole('button')).toHaveText(['Vendas?', 'Escolher a categoria']);
    await expect(daVenda).toContainText(`Banco da Ana · 03/11/2026Venda da cadeira${reais(15000)}${ESPERA}`);
    await expect(daVenda.getByRole('button')).toHaveText(['Escolher a categoria']);

    await sugerida(page).dblclick();
    await expect(itens(page)).toHaveCount(3);
    await page.waitForTimeout(500);
    expect(envios.quantos).toBe(1);
    expect(await lancamentos()).toEqual({ mercado, ...doTeste, 'cap-p2': { ...pix, categoria: 'vendas' } });
    await botao(page, 'Fechar').click();
    await expect(faixa(page)).toHaveText(/^2 avisos para ver e 1 receita sem categoria na caixa de entrada/);
    await expect(noBanco(page)).toContainText(reais(102000));
  });

  test('escolher abre o formulário por cima da caixa, e a última que ganha uma a esvazia', async ({ page }) => {
    await Promise.all(['estorno', 'semCartao'].map((id) => apagar(`${CASA}/captures/${id}`)));
    await entrar(page, 'Ana');
    await expect(faixaDasReceitas(page)).toHaveText(/^2 receitas sem categoria na caixa de entrada/);
    await faixaDasReceitas(page).click();
    await acao(page, 'Escolher a categoria', 'Venda da cadeira').click();
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Venda da cadeira');
    await preencher(page, { Categoria: 'Casa' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    await expect(itens(page)).toHaveCount(1);
    expect((await lancamentos()).venda).toEqual({ ...venda, categoria: 'casa' });

    // No que veio do push, o nome do lugar também se dá aqui.
    await acao(page, 'Escolher a categoria', 'CARLA EXEMPLO').click();
    await preencher(page, { 'Nome do lugar': 'Carla' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    await expect(naCaixa(page, 'Carla')).toContainText('Banco da Ana · 09/12/2026 · push: CARLA EXEMPLO');
    await sugerida(page).click();
    await expect(painel(page)).toContainText(VAZIA);
    await botao(page, 'Fechar').click();
    await expect(faixaDasReceitas(page)).toHaveCount(0);
  });

  test('a receita que chega sem categoria aparece com a caixa aberta, e a apagada volta com o Desfazer', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    // O que veio do push só volta com a captura dele na casa.
    await gravarAviso('p3', { ...semCartao, status: 'lancada', lancamento: 'transactions/cap-p3' });
    await gravar(`${CASA}/transactions/cap-p3`, { ...pix, data: '2026-12-10', descricao: 'PEDRO EXEMPLO', captura: 'p3' });
    await expect(itens(page)).toHaveCount(5);
    await expect(itens(page).nth(2)).toContainText('PEDRO EXEMPLO');
    await acao(page, 'Escolher a categoria', 'PEDRO EXEMPLO').click();
    await botao(page, 'Apagar').click();
    await expect(barra(page)).toContainText('Lançamento apagado.');
    await expect(itens(page)).toHaveCount(4);
    await desfazer(page);
    await expect(itens(page)).toHaveCount(5);
  });

  test('sem internet ou com a recusa do servidor, ela continua na caixa', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await context.setOffline(true);
    await sugerida(page).click();
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.');
    await expect(sugerida(page)).toBeEnabled();
    await context.setOffline(false);
    await barra(page).getByRole('button', { name: 'Fechar' }).click();
    await trocarRegras(SO_LEITURA);
    await sugerida(page).click();
    await expect(barra(page)).toContainText('O servidor recusou. Nada foi salvo.');
    await expect(itens(page)).toHaveCount(4);
    expect(await lancamentos()).toEqual({ mercado, ...doTeste });
  });
});

test.describe('descartar e ler de novo', () => {
  test('o descartado sai em 30 dias exatos, e o Desfazer o devolve à caixa na hora', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Descartar', 'Loja te devolveu R$ 10,00').click();
    await expect(barra(page)).toContainText('Aviso descartado.');
    await expect(itens(page)).toHaveCount(1);
    expect((await avisos()).estorno).toEqual({
      ...estorno, status: 'ignorada', motivo: 'descartada', expiraEm: { instante: '2027-01-09T02:30:00.123456Z' },
    });
    await desfazer(page);
    await expect(barra(page)).toContainText(DESFEITO);
    await expect(barra(page).getByRole('button')).toHaveCount(0);
    await expect(itens(page)).toHaveCount(2);
    expect((await avisos()).estorno).toEqual(estorno);
    await expect(barra(page)).toBeEmpty({ timeout: 12_000 });
  });

  test('com a caixa fechada, o Desfazer continua na página', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Descartar', 'LOJA EXEMPLO').click();
    await expect(barra(page)).toContainText('Aviso descartado.');
    await botao(page, 'Fechar').click();
    await expect(paineis(page)).toHaveCount(0);
    await desfazer(page);
    await expect(barra(page)).toContainText(DESFEITO);
    // O que faltava volta junto.
    expect((await avisos()).semCartao).toEqual(semCartao);
  });

  test('ler de novo manda o aviso para a leitura, e o que ela lança aparece', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Ler de novo', 'LOJA EXEMPLO').click();
    await expect(barra(page)).toContainText('O aviso foi para leitura. Se ainda faltar algo, ele volta para a caixa.');
    await expect(itens(page)).toHaveCount(1);
    const { motivo: _, ...semMotivo } = semCartao;
    expect((await avisos()).semCartao).toEqual({ ...semMotivo, status: 'nova' });
    // Ainda sem o cartão, ele volta.
    await gravarAviso('semCartao', semCartao);
    await expect(naCaixa(page, 'LOJA EXEMPLO')).toHaveCount(1);
    await passarOToqueDuplo(page);
    await acao(page, 'Ler de novo', 'LOJA EXEMPLO').click();
    await expect(itens(page)).toHaveCount(1);
    await gravar(`${CASA}/purchases/cap-semCartao`, {
      cartao: 'azul', data: '2026-12-09', descricao: 'LOJA EXEMPLO', valorCentavos: -1234, parcelas: 1, origem: 'captura', captura: 'semCartao',
    });
    await gravarAviso('semCartao', { ...semMotivo, status: 'lancada', lancamento: 'purchases/cap-semCartao' });
    await botao(page, 'Fechar').click();
    await expect(linha(page, 'Fatura Azul')).toBeVisible();
  });

  test('dois cliques em Descartar enviam um só, e não tocam no aviso de baixo', async ({ page, context }) => {
    const envios = await contarEnvios(context);
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Descartar', 'Loja te devolveu R$ 10,00').dblclick();
    await expect(itens(page)).toHaveCount(1);
    await page.waitForTimeout(500);
    expect(envios.quantos).toBe(1);
    expect((await avisos()).semCartao).toEqual(semCartao);
  });
});

test.describe('quando a gravação falha', () => {
  const CONTINUA = 'O aviso continua na caixa.';
  /** Lança, descarta e lê de novo o aviso sem cartão, e confere o que a tela diz de cada um. */
  async function tentarTudo(page: Page, motivo: string, espera = 10_000) {
    await acao(page, 'Descartar', 'LOJA EXEMPLO').click();
    await expect(barra(page)).toContainText(`${motivo} ${CONTINUA}`, { timeout: espera });
    await barra(page).getByRole('button', { name: 'Fechar' }).click();
    await acao(page, 'Ler de novo', 'LOJA EXEMPLO').click();
    await expect(barra(page)).toContainText(`${motivo} ${CONTINUA}`, { timeout: espera });
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    await preencher(page, { Valor: '12,34' });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText(`${motivo} Nada foi salvo.`, { timeout: espera });
    await expect(painel(page).getByLabel('Valor')).toHaveValue('12,34');
  }
  const nadaMudou = async () => {
    expect(await avisos()).toMatchObject({ estorno, semCartao });
    expect(await lancamentos()).toEqual({ mercado });
  };

  test('sem internet, nada muda, nem na volta dela', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await context.setOffline(true);
    await tentarTudo(page, 'Sem conexão.');
    await context.setOffline(false);
    await page.waitForTimeout(5_000);
    await nadaMudou();
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await avisos()).semCartao).toMatchObject({ status: 'lancada' });
  });

  test('sem internet, o Desfazer diz que não desfez, e vale na volta', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Descartar', 'LOJA EXEMPLO').click();
    const desfazer = barra(page).getByRole('button', { name: 'Desfazer' });
    await expect(desfazer).toBeVisible();
    await context.setOffline(true);
    await desfazer.click();
    await expect(barra(page)).toContainText('Sem conexão. Nada foi desfeito.');
    await context.setOffline(false);
    await desfazer.click();
    await expect(barra(page)).toContainText(DESFEITO);
    expect((await avisos()).semCartao).toEqual(semCartao);
  });

  test('a recusa do servidor é dita, e nada muda', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await expect(itens(page)).toHaveCount(2);
    await trocarRegras(SO_LEITURA);
    await tentarTudo(page, 'O servidor recusou.');
    await nadaMudou();
  });

  test('a conexão que trava não grava, nem depois do prazo', async ({ page, context }) => {
    test.setTimeout(60_000);
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    const presas = await prender(context, /documents:batchGet/);
    await acao(page, 'Descartar', 'Loja te devolveu R$ 10,00').click();
    await expect(naCaixa(page, 'Loja te devolveu').getByRole('button', { disabled: true })).toHaveCount(2);
    await expect(acao(page, 'Descartar', 'LOJA EXEMPLO')).toBeEnabled();
    await expect(barra(page)).toContainText(`Sem conexão. ${CONTINUA}`, { timeout: 15_000 });
    await expect(acao(page, 'Descartar', 'Loja te devolveu R$ 10,00')).toBeEnabled();
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    await preencher(page, { Valor: '12,34' });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('button', { name: 'Salvando…' })).toBeDisabled();
    await expect(painel(page).getByRole('alert')).toHaveText('Sem conexão. Nada foi salvo.', { timeout: 15_000 });
    await presas.soltar();
    await page.waitForTimeout(2_000);
    await nadaMudou();
  });

  test('a resposta perdida diz que não sabe, e tentar de novo não lança outro', async ({ page, context }) => {
    test.setTimeout(60_000);
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await perderRespostas(context);
    await acao(page, 'Descartar', 'Loja te devolveu R$ 10,00').click();
    await expect(barra(page)).toContainText(
      'O servidor não respondeu, e não dá para saber se descartou. Tente de novo: nada se repete.', { timeout: 15_000 },
    );
    await expect(naCaixa(page, 'Loja te devolveu')).toHaveCount(0);
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    await preencher(page, { Valor: '12,34' });
    await botao(page, 'Salvar').click();
    // A escuta mostra que o aviso saiu, e o formulário não deixa lançar outro.
    await expect(painel(page).getByRole('alert')).toHaveText(
      'Este aviso já saiu da caixa de entrada. Se foi lançado, está na lista.', { timeout: 15_000 },
    );
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await context.unroute(/documents:commit/);
    await botao(page, 'Cancelar').click();
    await barra(page).getByRole('button', { name: 'Fechar' }).click();
    await botao(page, 'Fechar').click();
    await expect(linha(page, 'LOJA EXEMPLO')).toHaveCount(1);
    expect(Object.keys(await lancamentos()).sort()).toEqual(['cap-semCartao', 'mercado']);
  });

  test('o aviso apagado no servidor não é lançado', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    await preencher(page, { Valor: '12,34' });
    // A escuta parada: só a transação pode ver que o aviso saiu.
    await context.route(/Listen\/channel/, (rota) => rota.abort());
    await apagar(`${CASA}/captures/semCartao`);
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('Este aviso já saiu da caixa de entrada. Se foi lançado, está na lista.');
    expect(await lancamentos()).toEqual({ mercado });
  });
});

test.describe('com o navegador em outro fuso', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });

  test('o dia e a hora do aviso são os de Brasília', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await expect(itens(page).first()).toContainText('09/12 23:30');
    await acao(page, 'Lançar', 'Loja te devolveu R$ 10,00').click();
    await expect(painel(page).getByLabel('Data')).toHaveValue('2026-12-09');
  });
});

test.describe('com o aparelho num fuso atrás do de Brasília', () => {
  test.use({ timezoneId: 'America/New_York' });

  test('a compra da madrugada entra como feita, no dia do banco, que o aparelho ainda não alcançou', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-21T04:00:00Z')); // 23h de 20/12 em Nova York e 1h de 21/12 em Brasília.
    await gravarAviso('semCartao', { ...semCartao, postedAt: { instante: '2026-12-21T03:30:00Z' } });
    await entrar(page, 'Ana');
    await abrirCaixa(page);
    await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
    await painel(page).getByLabel('Cartão', { exact: true }).check();
    await expect(painel(page).getByLabel('Data')).toHaveValue('2026-12-21');
    await painel(page).getByRole('combobox', { name: 'Cartão' }).selectOption('Azul');
    await expect(painel(page).getByRole('radio', { name: 'Realizado' })).toBeChecked();
    await preencher(page, { Valor: '12,34' });
    await botao(page, 'Salvar').click();
    await expect.poll(compras).toEqual({
      'cap-semCartao': { cartao: 'azul', data: '2026-12-21', descricao: 'LOJA EXEMPLO', valorCentavos: -1234, parcelas: 1, origem: 'manual' },
    });
  });
});

for (const largura of [1280, 360]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`a caixa cabe em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
      const comprido = 'https://exemplo.com/um-endereco-comprido-sem-espaco-nenhum-para-caber-na-tela-do-celular?a=123456789';
      await gravarAviso('comprido', {
        ...semCartao, titulo: comprido, texto: `${comprido}\n${comprido}`, postedAt: { instante: '2026-12-10T10:00:00Z' }, motivo: 'semContaDinheiro',
      });
      // A receita sem categoria, com a sugerida, ocupa a faixa e a caixa com o que tem de mais longo.
      const pix = { ...mercado, descricao: comprido, valorCentavos: 123456789, natureza: 'receita' };
      await gravar(`${CASA}/categories/vendas`, { nome: 'Vendas de usados e de coisas da mudança', mae: 'casa', arquivada: false });
      await gravar(`${CASA}/transactions/antes`, { ...pix, data: '2026-12-01', categoria: 'vendas' });
      await gravar(`${CASA}/transactions/pix`, pix);
      const foto = (nome: string) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`) });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await entrar(page, 'Ana');
      await expect(faixa(page)).toBeVisible();
      expect(await cabe(page)).toBe(true);
      await foto('faixa');
      await abrirCaixa(page);
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('caixa');
      await acao(page, 'Escolher a categoria', comprido).scrollIntoViewIfNeeded();
      await foto('receita');
      await acao(page, 'Lançar', comprido).click();
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('formulario');
      await botao(page, 'Cancelar').click();
      await expect(paineis(page)).toHaveCount(1);
      await acao(page, 'Descartar', comprido).click();
      await expect(barra(page)).toContainText('Aviso descartado.');
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('descartado');
      // Com a barra à vista, os botões do último aviso continuam ao alcance, e os três cabem numa linha.
      await acao(page, 'Lançar', 'LOJA EXEMPLO').click();
      await expect(paineis(page)).toHaveCount(2);
      await botao(page, 'Cancelar').click();
      const topos = await naCaixa(page, 'LOJA EXEMPLO').getByRole('button').evaluateAll((b) => b.map((x) => x.getBoundingClientRect().top));
      expect(new Set(topos).size).toBe(1);
    });
  }
}

/** Conta quantas gravações saem da página. */
async function contarEnvios(context: BrowserContext) {
  const envios = { quantos: 0 };
  await context.route(/documents:commit/, (rota) => {
    envios.quantos++;
    return rota.continue();
  });
  return envios;
}

/** O servidor grava, e a resposta não volta. */
async function perderRespostas(context: BrowserContext) {
  await context.route(/documents:commit/, async (rota) => {
    await rota.fetch();
    await rota.abort();
  });
}
