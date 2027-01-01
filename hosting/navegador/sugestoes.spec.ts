import { type BrowserContext, expect, type Locator, type Page } from '@playwright/test';
import { criarContaGoogle, gravar, lerColecao, SO_LEITURA, trocarRegras, type Valor } from './emuladores.ts';
import { barra, botao, cabe, cabeNoPainel, entrar, linhas, paineis, painel, passarOToqueDuplo, preencher, prender, test } from './pagina.ts';

/*
 * A categoria sugerida e os lugares já usados, com o que a página grava conferido no servidor campo a campo, com
 * as regras do `firestore.rules`. O dia é 10/12/2026, e a fatura de dezembro do cartão Azul fecha em 20/12. O
 * histórico, de novembro, ensina que "Caronas" é Transporte › Uber e que "Padaria" é Comida.
 */

const CASA = 'households/casa1';
const UBER = 'Transporte › Uber';
type Documentos = Record<string, Record<string, Valor>>;

const manual = { status: 'realizado', natureza: 'despesa', origem: 'manual' };
const LANCAMENTOS: Documentos = {
  historico: { ...manual, data: '2026-11-05', descricao: 'Padaria', valorCentavos: -800, conta: 'carteira', categoria: 'comida' },
  salario: { ...manual, data: '2026-11-06', descricao: 'Empresa', valorCentavos: 500000, conta: 'corrente', natureza: 'receita' },
  aporte: {
    ...manual, data: '2026-11-07', descricao: 'Aporte do mês', valorCentavos: -30000, conta: 'corrente', natureza: 'transferencia', contraConta: 'reserva',
  },
  'cap-x1': { ...manual, data: '2026-12-08', descricao: 'CARONAS X4AB7', valorCentavos: -2100, conta: 'corrente', origem: 'captura', captura: 'x1' },
  'imp-1': { ...manual, data: '2026-12-07', descricao: 'PADARIA', valorCentavos: -900, origem: 'import' },
  carona: { ...manual, data: '2026-12-09', descricao: 'Caronas', valorCentavos: -1500, conta: 'corrente' },
  livraria: { ...manual, data: '2026-12-09', descricao: 'Livraria', valorCentavos: -4000, conta: 'corrente' },
  gerado: {
    ...manual, data: '2026-12-15', descricao: 'Padaria', valorCentavos: -700, conta: 'corrente', status: 'previsto', recorrencia: 'pao',
  },
};
const compra = { cartao: 'azul', parcelas: 1, origem: 'manual' };
const COMPRAS: Documentos = {
  corrida: { ...compra, data: '2026-11-10', descricao: 'DL *Caronas', valorCentavos: -1800, categoria: 'uber' },
  // Da fatura já fechada, com o estorno na aberta.
  devolvida: { ...compra, data: '2026-11-12', descricao: 'Padaria', valorCentavos: -600, estornadaEm: '2026-12-03' },
  paes: { ...compra, data: '2026-12-01', descricao: 'Padaria', valorCentavos: -1100 },
  'cap-x2': { ...compra, data: '2026-12-02', descricao: 'DL *Caronas', valorCentavos: -5000, parcelas: 2, origem: 'captura', captura: 'x2' },
  livro: { ...compra, data: '2026-12-04', descricao: 'Livraria', valorCentavos: -3000 },
};

const lancamentos = () => lerColecao(`${CASA}/transactions`);
const compras = () => lerColecao(`${CASA}/purchases`);

/** Os [documentos] com a categoria nova em cada id de [categorias], e nada mais mudado. */
const comCategorias = (documentos: Documentos, categorias: Record<string, string>): Documentos => ({
  ...documentos,
  ...Object.fromEntries(Object.entries(categorias).map(([id, categoria]) => [id, { ...documentos[id], categoria }])),
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  const ana = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [ana] });
  const conta = { titular: 'p1', arquivada: false, tipo: 'caixa', fluxoDeCaixa: true };
  const documentos: [string, Record<string, Valor>][] = [
    ['people/p1', { nome: 'Ana', arquivada: false }],
    ['accounts/corrente', { ...conta, nome: 'Banco da Ana' }],
    ['accounts/carteira', { ...conta, nome: 'Carteira' }],
    ['accounts/reserva', { ...conta, nome: 'Reserva', tipo: 'investimento', fluxoDeCaixa: false }],
    ['cards/azul', { nome: 'Azul', titular: 'p1', arquivada: false, contaDebito: 'corrente', diaFechamento: 20, diaVencimento: 28 }],
    ['categories/transporte', { nome: 'Transporte', arquivada: false }],
    ['categories/uber', { nome: 'Uber', mae: 'transporte', arquivada: false }],
    ['categories/comida', { nome: 'Comida', arquivada: false }],
    ['anchors/conta-corrente-2026-12-08', { conta: 'corrente', data: '2026-12-08', valorCentavos: 100000 }],
    ...Object.entries(LANCAMENTOS).map(([id, campos]): [string, Record<string, Valor>] => [`transactions/${id}`, campos]),
    ...Object.entries(COMPRAS).map(([id, campos]): [string, Record<string, Valor>] => [`purchases/${id}`, campos]),
  ];
  await Promise.all(documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

test.afterEach(() => trocarRegras());

/** A linha da lista pela descrição inteira. */
const doMes = (page: Page, descricao: string) =>
  linhas(page).filter({ has: page.getByRole('button', { name: descricao, exact: true }) });
/** Os botões à vista: cada linha tem um para a tela larga e outro para a estreita. */
const sugeridas = (page: Page) => page.getByRole('button', { name: /^Aceitar a categoria sugerida: / });
const sugerida = (page: Page, descricao: string) => doMes(page, descricao).getByRole('button', { name: /^Aceitar a categoria sugerida: / });
const faixa = (page: Page) => page.locator('.faixa');
const aceitarMarcadas = (page: Page) => painel(page).getByRole('button', { name: /^Aceitar selecionadas/ });
const marca = (page: Page, nome: string) => painel(page).getByRole('checkbox', { name: nome });

/** Abre a janela das sugestões, da lista ou da fatura à vista. */
async function verSugestoes(page: Page) {
  await faixa(page).last().click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Categorias sugeridas');
}

/** Aceita todas pela janela, que abre com elas marcadas. */
async function aceitarTodas(page: Page) {
  await verSugestoes(page);
  await aceitarMarcadas(page).click();
}
const daCompra = (page: Page, nome: string) =>
  painel(page).getByRole('listitem').filter({ has: page.getByRole('button', { name: nome, exact: true }) });
const campo = (page: Page, rotulo: string) => painel(page).getByLabel(rotulo, { exact: true });
/** Clica no lugar da [posicao], que pode estar onde o anterior estava. */
async function escolherLugar(page: Page, posicao: number) {
  await passarOToqueDuplo(page);
  await lugares(page).nth(posicao).click();
}
const lugares = (page: Page) => painel(page).getByRole('listbox', { name: 'Lugares já usados' }).getByRole('option');

/** Conta os envios ao servidor desde agora. */
async function contarEnvios(context: BrowserContext) {
  const envios: string[] = [];
  await context.route(/documents:commit/, (rota) => {
    envios.push(rota.request().postData() ?? '');
    return rota.continue();
  });
  return envios;
}

async function abrirFatura(page: Page) {
  await linhas(page).getByRole('button', { name: 'Fatura Azul', exact: true }).click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Fatura Azul');
}

async function adicionar(page: Page) {
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Novo lançamento');
}

test.describe('na lista do mês', () => {
  test('a linha sem categoria mostra a sugerida, e o clique grava só ela', async ({ page, context }) => {
    const envios = await contarEnvios(context);
    await entrar(page, 'Ana');
    await expect(sugeridas(page)).toHaveCount(3);
    await expect(sugerida(page, 'Caronas')).toHaveText(`${UBER}?`);
    await expect(sugerida(page, 'CARONAS X4AB7')).toHaveText(`${UBER}?`);
    await expect(sugerida(page, 'PADARIA')).toHaveText('Comida?');
    await expect(sugerida(page, 'Livraria')).toHaveCount(0);
    // A do que a recorrência gerou se muda nela.
    await expect(sugerida(page, 'Padaria')).toHaveCount(0);
    expect(envios).toEqual([]);

    const aceitas: Record<string, string> = {};
    for (const [id, descricao, categoria, nome] of [
      ['carona', 'Caronas', 'uber', UBER],
      ['cap-x1', 'CARONAS X4AB7', 'uber', UBER],
      ['imp-1', 'PADARIA', 'comida', 'Comida'],
    ]) {
      await sugerida(page, descricao).click();
      await expect(doMes(page, descricao).getByRole('cell').nth(2)).toHaveText(nome);
      aceitas[id] = categoria;
      expect(await lancamentos()).toEqual(comCategorias(LANCAMENTOS, aceitas));
    }
    await expect(paineis(page)).toHaveCount(0);
    await expect(barra(page)).toBeEmpty();
    expect(envios).toHaveLength(3);
  });

  test('a faixa abre a janela com cada uma marcada, e ver e cancelar não grava', async ({ page, context }) => {
    const envios = await contarEnvios(context);
    await entrar(page, 'Ana');
    await expect(faixa(page)).toContainText('3 categorias sugeridas');
    await verSugestoes(page);
    await expect(painel(page).getByRole('listitem')).toHaveText([
      /^PADARIA07\/12 · Comida-R\$\s9,00$/,
      /^CARONAS X4AB708\/12 · Transporte › Uber-R\$\s21,00$/,
      /^Caronas09\/12 · Transporte › Uber-R\$\s15,00$/,
    ]);
    for (const caixa of await painel(page).getByRole('checkbox').all()) await expect(caixa).toBeChecked();
    await expect(aceitarMarcadas(page)).toHaveText('Aceitar selecionadas (3)');
    await botao(page, 'Cancelar').click();
    await expect(paineis(page)).toHaveCount(0);
    await expect(sugeridas(page)).toHaveCount(3);
    expect(envios).toEqual([]);
  });

  test('só as marcadas são gravadas, e a desmarcada continua sugerida na linha dela', async ({ page }) => {
    await entrar(page, 'Ana');
    await verSugestoes(page);
    // O clique vale na linha toda, e não só na caixa.
    await painel(page).getByText('07/12 · Comida').click();
    await expect(marca(page, 'PADARIA')).not.toBeChecked();
    await expect(aceitarMarcadas(page)).toHaveText('Aceitar selecionadas (2)');
    await aceitarMarcadas(page).click();
    await expect(paineis(page)).toHaveCount(0);
    await expect(sugeridas(page)).toHaveCount(1);
    await expect(sugerida(page, 'PADARIA')).toHaveText('Comida?');
    // Com uma só, basta o botão dela.
    await expect(faixa(page)).toHaveCount(0);
    await expect(barra(page)).toBeEmpty();
    expect(await lancamentos()).toEqual(comCategorias(LANCAMENTOS, { carona: 'uber', 'cap-x1': 'uber' }));
    expect(await compras()).toEqual(COMPRAS);
  });

  test('sem nenhuma marcada, o botão trava, e marcar de novo o solta', async ({ page }) => {
    await entrar(page, 'Ana');
    await verSugestoes(page);
    for (const caixa of await painel(page).getByRole('checkbox').all()) await caixa.uncheck();
    await expect(aceitarMarcadas(page)).toHaveText('Aceitar selecionadas (0)');
    await expect(aceitarMarcadas(page)).toBeDisabled();
    // Pelo teclado, o espaço marca e o Enter aceita.
    await marca(page, 'CARONAS X4AB7').press('Space');
    await expect(aceitarMarcadas(page)).toHaveText('Aceitar selecionadas (1)');
    await marca(page, 'CARONAS X4AB7').press('Enter');
    await expect(paineis(page)).toHaveCount(0);
    await expect(sugeridas(page)).toHaveCount(2);
    expect(await lancamentos()).toEqual(comCategorias(LANCAMENTOS, { 'cap-x1': 'uber' }));
  });

  test('a que chega com a janela aberta, ou que muda de categoria, vem desmarcada', async ({ page }) => {
    await entrar(page, 'Ana');
    await verSugestoes(page);
    const nova = { ...manual, data: '2026-12-10', descricao: 'Padaria', valorCentavos: -333, conta: 'corrente' };
    await gravar(`${CASA}/transactions/nova`, nova);
    await expect(painel(page).getByRole('listitem')).toHaveCount(4);
    await expect(marca(page, 'Padaria 10/12')).not.toBeChecked();
    // O histórico do lugar muda em outro aparelho, e a sugestão passa a ser outra.
    await gravar(`${CASA}/purchases/corrida`, { ...COMPRAS.corrida, categoria: 'comida' });
    await expect(painel(page).getByText('09/12 · Comida')).toBeVisible();
    await expect(marca(page, 'Caronas 09/12')).not.toBeChecked();
    await expect(aceitarMarcadas(page)).toHaveText('Aceitar selecionadas (1)');
    await aceitarMarcadas(page).click();
    await expect(paineis(page)).toHaveCount(0);
    await expect(doMes(page, 'PADARIA').getByRole('cell').nth(2)).toHaveText('Comida');
    expect(await lancamentos()).toEqual({ ...comCategorias(LANCAMENTOS, { 'imp-1': 'comida' }), nova });
  });

  test('a janela que esvazia diz que não há mais nenhuma', async ({ page }) => {
    await entrar(page, 'Ana');
    await verSugestoes(page);
    for (const id of ['carona', 'cap-x1', 'imp-1']) await gravar(`${CASA}/transactions/${id}`, { ...LANCAMENTOS[id], categoria: 'transporte' });
    await expect(painel(page)).toContainText('Nenhuma categoria sugerida agora.');
    await expect(aceitarMarcadas(page)).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(paineis(page)).toHaveCount(0);
  });

  test('por conta, a faixa conta só as linhas dela', async ({ page }) => {
    await entrar(page, 'Ana');
    await page.getByRole('group', { name: 'Contas' }).getByRole('button', { name: /Banco da Ana/ }).click();
    await expect(faixa(page)).toContainText('2 categorias sugeridas');
    await verSugestoes(page);
    await expect(painel(page).getByRole('listitem')).toHaveCount(2);
    await botao(page, 'Cancelar').click();
    await sugerida(page, 'Caronas').click();
    await expect(sugeridas(page)).toHaveCount(1);
    await expect(faixa(page)).toHaveCount(0);
  });

  test('pelo teclado, o Enter no botão aceita sem abrir a linha', async ({ page }) => {
    await entrar(page, 'Ana');
    await sugerida(page, 'Caronas').press('Enter');
    await expect(sugeridas(page)).toHaveCount(2);
    await expect(paineis(page)).toHaveCount(0);
    expect(await lancamentos()).toEqual(comCategorias(LANCAMENTOS, { carona: 'uber' }));
  });
});

test.describe('na fatura', () => {
  test('cada compra tem a dela, o estorno não, e a fatura continua aberta', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirFatura(page);
    const botoes = painel(page).getByRole('button', { name: /^Aceitar a categoria sugerida: / });
    await expect(botoes).toHaveCount(2);
    await expect(daCompra(page, 'Estorno: Padaria').getByRole('button')).toHaveCount(1);
    await expect(faixa(page).last()).toContainText('2 categorias sugeridas');
    await daCompra(page, 'DL *Caronas 1/2').getByRole('button', { name: `Aceitar a categoria sugerida: ${UBER}` }).click();
    await expect(daCompra(page, 'DL *Caronas 1/2')).toContainText(`push · ${UBER}`);
    await expect(botoes).toHaveCount(1);
    await expect(painel(page).locator('.faixa')).toHaveCount(0);
    await expect(paineis(page)).toHaveCount(1);
    expect(await compras()).toEqual(comCategorias(COMPRAS, { 'cap-x2': 'uber' }));
    expect(await lancamentos()).toEqual(LANCAMENTOS);
  });

  test('a janela grava as compras, e a da fatura fechada recebe a dela lá', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrirFatura(page);
    await verSugestoes(page);
    await expect(paineis(page)).toHaveCount(2);
    // A parcelada aparece como na fatura: a parcela e o valor dela.
    await expect(painel(page).getByRole('listitem')).toHaveText([
      /^Padaria01\/12 · Comida-R\$\s11,00$/,
      /^DL \*Caronas 1\/202\/12 · Transporte › Uber-R\$\s25,00$/,
    ]);
    await aceitarMarcadas(page).click();
    await expect(paineis(page)).toHaveCount(1);
    await expect(daCompra(page, 'Padaria')).toContainText('Comida');
    await expect(painel(page).getByRole('button', { name: /^Aceitar a categoria/ })).toHaveCount(0);
    expect(await compras()).toEqual(comCategorias(COMPRAS, { paes: 'comida', 'cap-x2': 'uber' }));
    await botao(page, 'Cancelar').click();
    await page.getByRole('button', { name: 'Mês anterior' }).click();
    await abrirFatura(page);
    await daCompra(page, 'Padaria').getByRole('button', { name: 'Aceitar a categoria sugerida: Comida' }).click();
    await expect(painel(page).getByRole('button', { name: /^Aceitar a categoria/ })).toHaveCount(0);
    expect(await compras()).toEqual(comCategorias(COMPRAS, { paes: 'comida', 'cap-x2': 'uber', devolvida: 'comida' }));
  });
});

test.describe('no formulário', () => {
  test('a sugestão segue a descrição, some com a categoria escolhida, e só o Salvar grava', async ({ page, context }) => {
    const envios = await contarEnvios(context);
    await entrar(page, 'Ana');
    await adicionar(page);
    const botoes = painel(page).getByRole('button', { name: /^Aceitar a categoria/ });
    await expect(botoes).toHaveCount(0);
    await preencher(page, { Valor: '10', Descrição: 'padaria' });
    await expect(botoes).toHaveText('Comida?');
    await campo(page, 'Receita').check();
    await expect(botoes).toHaveCount(0);
    await campo(page, 'Cartão').check();
    await expect(botoes).toHaveText('Comida?');
    await campo(page, 'Despesa').check();
    await preencher(page, { Descrição: 'dl*caronas' });
    await expect(botoes).toHaveText(`${UBER}?`);
    await preencher(page, { Categoria: 'comida' });
    await expect(botoes).toHaveCount(0);
    await preencher(page, { Categoria: '' });
    await botoes.click();
    await expect(campo(page, 'Categoria')).toHaveValue('uber');
    await expect(botoes).toHaveCount(0);
    expect(envios).toEqual([]);
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(0);
    expect(envios).toHaveLength(1);
    const novos = Object.entries(await lancamentos()).filter(([id]) => !(id in LANCAMENTOS));
    expect(novos.map(([, campos]) => campos)).toEqual([
      { ...manual, data: '2026-12-10', descricao: 'dl*caronas', valorCentavos: -1000, categoria: 'uber' },
    ]);
  });

  test('no que já existe, a sugestão também está lá, e a descrição não oferece lugares', async ({ page }) => {
    await entrar(page, 'Ana');
    await linhas(page).getByRole('button', { name: 'Caronas', exact: true }).click();
    await preencher(page, { Descrição: 'Padaria' });
    await expect(lugares(page)).toHaveCount(0);
    await painel(page).getByRole('button', { name: 'Aceitar a categoria sugerida: Comida' }).click();
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(0);
    const { carona } = LANCAMENTOS;
    expect((await lancamentos()).carona).toEqual({ ...carona, descricao: 'Padaria', categoria: 'comida' });

    await linhas(page).getByRole('button', { name: 'CARONAS X4AB7' }).click();
    await painel(page).getByRole('button', { name: `Aceitar a categoria sugerida: ${UBER}` }).click();
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(0);
    expect((await lancamentos())['cap-x1']).toEqual({ ...LANCAMENTOS['cap-x1'], categoria: 'uber' });
  });

  test('o que a recorrência gerou não tem sugestão, e o aberto por um aviso do banco também não', async ({ page }) => {
    const aviso = {
      pacote: 'com.nu.production', titulo: 'Padaria', texto: 'R$ 12,34', postedAt: { instante: '2026-12-09T15:00:00Z' }, userId: 'ana', status: 'naoEntendida',
    };
    await gravar(`${CASA}/captures/x9`, aviso);
    await entrar(page, 'Ana');
    await linhas(page).getByRole('button', { name: 'Padaria', exact: true }).click();
    await expect(campo(page, 'Categoria')).toHaveValue('');
    await expect(painel(page).getByRole('button', { name: /^Aceitar a categoria/ })).toHaveCount(0);
    await botao(page, 'Cancelar').click();

    await page.getByRole('button', { name: /para ver .*na caixa de entrada/ }).click();
    await painel(page).getByRole('button', { name: 'Lançar: Padaria' }).click();
    await expect(campo(page, 'Descrição')).toHaveValue('Padaria');
    await preencher(page, { Descrição: 'Padari' });
    await preencher(page, { Descrição: 'Padaria' });
    await expect(lugares(page)).toHaveCount(0);
    await expect(painel(page).getByRole('button', { name: /^Aceitar a categoria/ })).toHaveCount(0);
  });
});

test.describe('os lugares já usados', () => {
  test('aparecem com duas letras, com o que o toque preenche, e abrir a lista não grava', async ({ page, context }) => {
    const envios = await contarEnvios(context);
    await entrar(page, 'Ana');
    await adicionar(page);
    await preencher(page, { Descrição: 'p' });
    await expect(lugares(page)).toHaveCount(0);
    await preencher(page, { Descrição: 'pa' });
    await expect(lugares(page)).toHaveText(['PADARIACartão · Azul · Comida', 'PADARIADespesa · Carteira · Comida']);
    await preencher(page, { Descrição: 'mês' });
    await expect(lugares(page)).toHaveText(['Aporte do mêsTransferência · Banco da Ana → Reserva']);
    await preencher(page, { Descrição: 'EMPR' });
    await expect(lugares(page)).toHaveText(['EmpresaReceita · Banco da Ana']);
    await preencher(page, { Descrição: 'nada disso' });
    await expect(lugares(page)).toHaveCount(0);
    await botao(page, 'Cancelar').click();
    expect(envios).toEqual([]);
    expect(await lancamentos()).toEqual(LANCAMENTOS);
  });

  test('o lugar usado em dois finais do cartão tem uma linha para cada, e o clique o preenche', async ({ page }) => {
    const azul = { nome: 'Azul', titular: 'p1', arquivada: false, contaDebito: 'corrente', diaFechamento: 20, diaVencimento: 28 };
    await gravar(`${CASA}/cards/azul`, { ...azul, finais: '1111,2222' });
    await gravar(`${CASA}/purchases/livro`, { ...COMPRAS.livro, final: '1111' });
    await gravar(`${CASA}/purchases/livro2`, { ...COMPRAS.livro, data: '2026-12-05', final: '2222' });
    await entrar(page, 'Ana');
    await adicionar(page);
    await preencher(page, { Descrição: 'livr' });
    await expect(lugares(page)).toHaveText(['LivrariaDespesa · Banco da Ana', 'LivrariaCartão · Azul · final 2222', 'LivrariaCartão · Azul · final 1111']);
    await lugares(page).nth(2).click();
    await expect(painel(page).getByRole('combobox', { name: 'Cartão', exact: true })).toHaveValue('azul');
    await expect(campo(page, 'Final do cartão')).toHaveValue('1111');
    await preencher(page, { Descrição: 'livr' });
    await escolherLugar(page, 1);
    await expect(campo(page, 'Final do cartão')).toHaveValue('2222');
  });

  test('o clique preenche o que a linha mostra, e outro clique não deixa sobra', async ({ page }) => {
    await entrar(page, 'Ana');
    await adicionar(page);
    await preencher(page, { Valor: '12,34', Descrição: 'pad' });
    await lugares(page).nth(1).click();
    await expect(lugares(page)).toHaveCount(0);
    // O nome é o do uso mais recente, que veio da planilha.
    await expect(campo(page, 'Descrição')).toHaveValue('PADARIA');
    await expect(campo(page, 'Descrição')).toBeFocused();
    await expect(campo(page, 'Despesa')).toBeChecked();
    await expect(campo(page, 'Conta')).toHaveValue('carteira');
    await expect(campo(page, 'Categoria')).toHaveValue('comida');

    await preencher(page, { Descrição: 'pad' });
    await escolherLugar(page, 0);
    // Cartão é o tipo e é também o campo.
    await expect(painel(page).getByRole('radio', { name: 'Cartão' })).toBeChecked();
    await expect(painel(page).getByRole('combobox', { name: 'Cartão' })).toHaveValue('azul');
    await expect(campo(page, 'Categoria')).toHaveValue('comida');

    await preencher(page, { Descrição: 'aporte' });
    await escolherLugar(page, 0);
    await expect(campo(page, 'Transferência')).toBeChecked();
    await expect(campo(page, 'De')).toHaveValue('corrente');
    await expect(campo(page, 'Para')).toHaveValue('reserva');

    await preencher(page, { Descrição: 'empresa' });
    await escolherLugar(page, 0);
    await expect(campo(page, 'Receita')).toBeChecked();
    await expect(campo(page, 'Conta')).toHaveValue('corrente');
    await expect(campo(page, 'Categoria')).toHaveValue('');
    await expect(campo(page, 'Valor')).toHaveValue('12,34');
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(0);
    const novos = Object.entries(await lancamentos()).filter(([id]) => !(id in LANCAMENTOS));
    expect(novos.map(([, campos]) => campos)).toEqual([
      { ...manual, natureza: 'receita', data: '2026-12-10', descricao: 'Empresa', valorCentavos: 1234, conta: 'corrente' },
    ]);
    expect(await compras()).toEqual(COMPRAS);
  });

  test('a escolha do casal fica quando a linha não a mostra', async ({ page }) => {
    await entrar(page, 'Ana');
    await adicionar(page);
    await preencher(page, { Categoria: 'transporte', Descrição: 'empresa' });
    await lugares(page).first().click();
    await expect(campo(page, 'Categoria')).toHaveValue('transporte');
  });

  test('só pelo teclado: as setas escolhem, o Enter preenche, e o Esc fecha só a lista', async ({ page }) => {
    await entrar(page, 'Ana');
    await adicionar(page);
    await preencher(page, { Valor: '5', Descrição: '' });
    const descricao = campo(page, 'Descrição');
    await descricao.pressSequentially('pad');
    await expect(lugares(page)).toHaveCount(2);
    await expect(descricao).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowUp');
    await expect(lugares(page).nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(lugares(page).nth(0)).toHaveAttribute('aria-selected', 'true');
    expect(await descricao.getAttribute('aria-activedescendant')).toBe(await lugares(page).nth(0).getAttribute('id'));
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(lugares(page)).toHaveCount(0);
    await expect(paineis(page)).toHaveCount(1);
    await expect(campo(page, 'Conta')).toHaveValue('carteira');

    await page.keyboard.press('Backspace');
    await expect(lugares(page)).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(lugares(page)).toHaveCount(0);
    await expect(paineis(page)).toHaveCount(1);
    await expect(descricao).toHaveValue('PADARI');
    // Sem lugar marcado, o Enter salva, como nos outros campos.
    await page.keyboard.type('a');
    await expect(lugares(page)).toHaveCount(2);
    await page.keyboard.press('Enter');
    await expect(paineis(page)).toHaveCount(0);
    expect(Object.values(await lancamentos()).filter((l) => l.valorCentavos === -500)).toEqual([
      { ...manual, data: '2026-12-10', descricao: 'PADARIa', valorCentavos: -500, conta: 'carteira', categoria: 'comida' },
    ]);
  });

  test('sem lista à vista, o Esc fecha o formulário', async ({ page }) => {
    await entrar(page, 'Ana');
    await adicionar(page);
    await campo(page, 'Descrição').fill('nada disso');
    await page.keyboard.press('Escape');
    await expect(paineis(page)).toHaveCount(0);
  });

  test('depois de uma gravação sem resposta, a descrição não oferece mais lugares', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await adicionar(page);
    await preencher(page, { Valor: '10', Descrição: 'Padari' });
    await expect(lugares(page)).toHaveCount(2);
    await context.route(/documents:commit/, async (rota) => {
      await rota.fetch();
      await rota.abort();
    });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toContainText('O servidor não respondeu', { timeout: 15_000 });
    await preencher(page, { Descrição: 'Padaria' });
    await expect(lugares(page)).toHaveCount(0);
  });
});

test.describe('quando aceitar falha', () => {
  test('sem internet, a barra diz que não salvou, e a sugestão continua lá', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(sugeridas(page)).toHaveCount(3);
    await context.setOffline(true);
    await sugerida(page, 'Caronas').click();
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.');
    await aceitarTodas(page);
    await expect(paineis(page)).toHaveCount(0);
    await expect(faixa(page)).toBeEnabled();
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.');
    await expect(sugeridas(page)).toHaveCount(3);
    await context.setOffline(false);
    await expect(page.getByText('Estes números são de antes de ela cair.')).toBeHidden({ timeout: 20_000 });
    await page.waitForTimeout(3_000);
    expect(await lancamentos()).toEqual(LANCAMENTOS);
    await aceitarTodas(page);
    await expect(sugeridas(page)).toHaveCount(0);
  });

  test('a conexão que trava deixa os botões travados até o prazo, e não grava depois', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(sugeridas(page)).toHaveCount(3);
    const presas = await prender(context, /documents:batchGet/);
    await sugerida(page, 'Caronas').click();
    await expect(sugerida(page, 'Caronas')).toBeDisabled();
    await expect(sugerida(page, 'PADARIA')).toBeEnabled();
    await verSugestoes(page);
    // A que já está a caminho não se aceita outra vez.
    await expect(marca(page, 'Caronas 09/12')).toBeDisabled();
    await expect(aceitarMarcadas(page)).toHaveText('Aceitar selecionadas (2)');
    await aceitarMarcadas(page).click();
    await expect(page.getByRole('button', { name: 'Aceitando…' })).toBeDisabled();
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.', { timeout: 15_000 });
    await expect(faixa(page)).toBeEnabled();
    // Os dois da janela saíram depois, e o prazo deles acaba depois.
    await expect(sugerida(page, 'PADARIA')).toBeEnabled({ timeout: 15_000 });
    await expect(sugerida(page, 'Caronas')).toBeEnabled();
    await presas.soltar();
    await page.waitForTimeout(2_000);
    expect(await lancamentos()).toEqual(LANCAMENTOS);
  });

  test('a recusa do servidor é dita, na lista e na fatura', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(sugeridas(page)).toHaveCount(3);
    await trocarRegras(SO_LEITURA);
    await aceitarTodas(page);
    await expect(barra(page)).toContainText('O servidor recusou. Nada foi salvo.');
    await barra(page).getByRole('button', { name: 'Fechar' }).click();
    await abrirFatura(page);
    await daCompra(page, 'Padaria').getByRole('button', { name: /^Aceitar a categoria/ }).click();
    await expect(painel(page).locator('.barra')).toContainText('O servidor recusou. Nada foi salvo.');
    await expect(daCompra(page, 'Padaria').getByRole('button', { name: /^Aceitar a categoria/ })).toBeEnabled();
    expect(await lancamentos()).toEqual(LANCAMENTOS);
    expect(await compras()).toEqual(COMPRAS);
  });

  test('a resposta perdida diz que não sabe, e aceitar de novo não repete nada', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(sugeridas(page)).toHaveCount(3);
    await context.route(/documents:commit/, async (rota) => {
      await rota.fetch();
      await rota.abort();
    });
    await sugerida(page, 'Caronas').click();
    await expect(barra(page)).toContainText(
      'O servidor não respondeu, e não dá para saber se salvou. Tente de novo: nada se repete.',
      { timeout: 15_000 },
    );
    // Gravou, e a escuta trouxe a categoria mesmo sem a resposta.
    await expect(sugeridas(page)).toHaveCount(2);
    await context.unroute(/documents:commit/);
    await aceitarTodas(page);
    await expect(sugeridas(page)).toHaveCount(0);
    expect(await lancamentos()).toEqual(comCategorias(LANCAMENTOS, { carona: 'uber', 'cap-x1': 'uber', 'imp-1': 'comida' }));
  });

  test('o clique duplo manda um pedido só e não abre a linha', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(sugeridas(page)).toHaveCount(3);
    const envios = await contarEnvios(context);
    await sugerida(page, 'Caronas').dblclick();
    await expect(sugeridas(page)).toHaveCount(2);
    await faixa(page).dblclick();
    await expect(paineis(page)).toHaveCount(1);
    await expect(aceitarMarcadas(page)).toHaveText('Aceitar selecionadas (2)');
    await aceitarMarcadas(page).dblclick();
    await expect(sugeridas(page)).toHaveCount(0);
    await page.waitForTimeout(1_000);
    expect(envios).toHaveLength(3);
    await expect(paineis(page)).toHaveCount(0);
    await abrirFatura(page);
    await daCompra(page, 'Padaria').getByRole('button', { name: /^Aceitar a categoria/ }).dblclick();
    await expect(daCompra(page, 'Padaria')).toContainText('Comida');
    await page.waitForTimeout(500);
    await expect(paineis(page)).toHaveCount(1);
    expect(envios).toHaveLength(4);
  });

  test('a categoria posta em outro aparelho fica, mesmo que o clique chegue antes de a tela saber', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(sugeridas(page)).toHaveCount(3);
    const presas = await prender(context, /documents:batchGet/);
    await sugerida(page, 'Caronas').click();
    await gravar(`${CASA}/transactions/carona`, { ...LANCAMENTOS.carona, categoria: 'comida' });
    await presas.soltar();
    await expect(doMes(page, 'Caronas').getByRole('cell').nth(2)).toHaveText('Comida');
    await page.waitForTimeout(1_000);
    await expect(barra(page)).toBeEmpty();
    expect(await lancamentos()).toEqual(comCategorias(LANCAMENTOS, { carona: 'comida' }));
  });

  test('uma que falha não segura as outras, e a tela diz quantas faltaram', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(sugeridas(page)).toHaveCount(3);
    await trocarRegras(`rules_version = '2';
      service cloud.firestore { match /databases/{db}/documents {
        match /{tudo=**} { allow read: if true; }
        match /households/{h}/transactions/{id} { allow update: if id != 'cap-x1'; }
      } }`);
    await aceitarTodas(page);
    await expect(barra(page)).toContainText(
      'Nem tudo foi salvo: 1 de 3 categorias sem confirmação do servidor. Tente de novo: nada se repete.',
    );
    await expect(sugeridas(page)).toHaveCount(1);
    expect(await lancamentos()).toEqual(comCategorias(LANCAMENTOS, { carona: 'uber', 'imp-1': 'comida' }));
    await trocarRegras();
    await sugerida(page, 'CARONAS X4AB7').click();
    await expect(sugeridas(page)).toHaveCount(0);
  });
});

test.describe('no toque', () => {
  test.use({ hasTouch: true, viewport: { width: 411, height: 740 } });

  /** O meio do [alvo], sem rolar a tela. */
  async function meio(alvo: Locator) {
    const { x, y, width, height } = (await alvo.boundingBox())!;
    return [x + width / 2, y + height / 2] as const;
  }
  /** O rótulo do botão que está debaixo do dedo. */
  const embaixo = (page: Page, [x, y]: readonly [number, number]) =>
    page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label') ?? null, [x, y] as const);

  test('o segundo toque rápido não aceita a sugestão que subiu para o lugar da primeira', async ({ page }) => {
    await entrar(page, 'Ana');
    await page.getByRole('group', { name: 'Contas' }).getByRole('button', { name: /Banco da Ana/ }).click();
    await expect(sugeridas(page)).toHaveCount(2);
    // Com uma só, a faixa some e a lista sobe. O teste põe a segunda sugestão no lugar da primeira.
    const [de, para] = [sugerida(page, 'CARONAS X4AB7'), sugerida(page, 'Caronas')];
    // A faixa da caixa de entrada, pela receita sem categoria, empurra a lista para baixo da tela.
    await de.scrollIntoViewIfNeeded();
    const lugar = await meio(de);
    await page.touchscreen.tap(...lugar);
    await expect(sugeridas(page)).toHaveCount(1);
    const [, y] = await meio(para);
    await page.evaluate((quanto) => window.scrollBy(0, quanto), y - lugar[1]);
    expect(await embaixo(page, lugar)).toBe(`Aceitar a categoria sugerida: ${UBER}`);
    await page.touchscreen.tap(...lugar);
    await page.waitForTimeout(1_000);
    expect(await lancamentos()).toEqual(comCategorias(LANCAMENTOS, { 'cap-x1': 'uber' }));
    // Passado o toque duplo, o mesmo lugar volta a valer.
    await page.touchscreen.tap(...lugar);
    await expect(sugeridas(page)).toHaveCount(0);
    expect(await lancamentos()).toEqual(comCategorias(LANCAMENTOS, { 'cap-x1': 'uber', carona: 'uber' }));
  });

  test('o segundo toque rápido não cai no painel que se abriu', async ({ page }) => {
    await entrar(page, 'Ana');
    const fatura = linhas(page).getByRole('button', { name: 'Fatura Azul', exact: true });
    await fatura.scrollIntoViewIfNeeded();
    const lugar = await meio(fatura);
    await page.touchscreen.tap(...lugar);
    await expect(paineis(page)).toHaveCount(1);
    // Um botão do painel no lugar em que a linha estava.
    const cancelar = botao(page, 'Cancelar');
    await cancelar.evaluate((b, [x, y]) => Object.assign(b.style, { position: 'fixed', left: `${x - 20}px`, top: `${y - 20}px` }), lugar);
    await page.touchscreen.tap(...lugar);
    await page.waitForTimeout(600);
    await expect(paineis(page)).toHaveCount(1);
    await page.touchscreen.tap(...lugar);
    await expect(paineis(page)).toHaveCount(0);
  });

  test('os toques rápidos no mesmo botão valem todos', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(page.getByRole('heading', { level: 2, name: 'dezembro de 2026' })).toBeVisible();
    const lugar = await meio(page.getByRole('button', { name: 'Mês anterior' }));
    for (let i = 0; i < 3; i++) await page.touchscreen.tap(...lugar);
    await expect(page.getByRole('heading', { level: 2, name: 'setembro de 2026' })).toBeVisible();
  });

  test('os toques rápidos no rótulo de uma caixa de marcar também', async ({ page }) => {
    await entrar(page, 'Ana');
    await linhas(page).getByRole('button', { name: 'Fatura Azul', exact: true }).click();
    await passarOToqueDuplo(page);
    await painel(page).getByRole('button', { name: 'Livraria' }).click();
    const rotulo = painel(page).getByText('Estornada', { exact: true });
    await rotulo.scrollIntoViewIfNeeded();
    await passarOToqueDuplo(page);
    const { x, y, width, height } = (await rotulo.boundingBox())!;
    // No texto, e não na caixa.
    for (let i = 0; i < 2; i++) await page.touchscreen.tap(x + width - 8, y + height / 2);
    await page.waitForTimeout(300);
    await expect(campo(page, 'Estornada')).not.toBeChecked();
    await page.touchscreen.tap(x + width - 8, y + height / 2);
    await expect(campo(page, 'Estornada')).toBeChecked();
  });
});

for (const [largura, tema] of [[1280, 'light'], [1280, 'dark'], [360, 'light'], [360, 'dark']] as const) {
  test(`tudo cabe em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
    const retrato = async (nome: string) => {
      await info.attach(nome, { body: await page.screenshot({ path: info.outputPath(`${nome}.png`) }), contentType: 'image/png' });
    };
    await gravar(`${CASA}/categories/uber`, { nome: 'Viagens por aplicativo e outros transportes', mae: 'transporte', arquivada: false });
    await page.setViewportSize({ width: largura, height: 740 });
    await page.emulateMedia({ colorScheme: tema });
    await entrar(page, 'Ana');
    // Em cada largura, um botão só por linha.
    await expect(sugeridas(page)).toHaveCount(3);
    expect(await cabe(page)).toBe(true);
    await retrato('lista');
    await verSugestoes(page);
    expect(await cabeNoPainel(page)).toBe(true);
    await expect(aceitarMarcadas(page)).toBeInViewport({ ratio: 1 });
    await retrato('janela');
    await botao(page, 'Cancelar').click();
    await abrirFatura(page);
    expect(await cabeNoPainel(page)).toBe(true);
    await retrato('fatura');
    await botao(page, 'Cancelar').click();
    await adicionar(page);
    await campo(page, 'Descrição').fill('ri');
    await expect(lugares(page)).toHaveCount(4);
    await expect(lugares(page).last()).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('ArrowDown');
    expect(await cabeNoPainel(page)).toBe(true);
    await retrato('lugares');
    await campo(page, 'Descrição').fill('caro');
    await lugares(page).first().click();
    await preencher(page, { Categoria: '' });
    await painel(page).getByRole('button', { name: /^Aceitar a categoria/ }).scrollIntoViewIfNeeded();
    expect(await cabeNoPainel(page)).toBe(true);
    await retrato('categoria');
  });
}
