import { type BrowserContext, expect, type Page, type Route } from '@playwright/test';
import { mesPorExtenso, reais } from '../src/telas/formatos.ts';
import { apagar, criarContaGoogle, gravar, lerColecao, SO_LEITURA, trocarRegras, type Valor } from './emuladores.ts';
import {
  barra, botao, cabe, cabeNoPainel, entrar, liberarEmuladores, linha, paineis, painel, passarOToqueDuplo, preencher, prender, recusaAVista, test,
} from './pagina.ts';

/*
 * As recorrências e o previsto que nasce delas, com os documentos lidos de volta do servidor, com as regras do
 * `firestore.rules`. O dia é 10/12/2026, uma quinta-feira, e o previsto vai até 31/01/2027.
 */

const CASA = 'households/casa1';
const HOJE = new Date('2026-12-10T12:00:00Z');
type Campos = Record<string, Valor>;

const aluguel = {
  descricao: 'Aluguel', valorCentavos: -150000, natureza: 'despesa', regra: 'fixo', dia: 15, conta: 'corrente', categoria: 'aluguel', arquivada: false,
};
const salario = { descricao: 'Salário', valorCentavos: 500000, natureza: 'receita', regra: 'util', dia: 5, conta: 'corrente', arquivada: false };
const RECORRENCIAS: Record<string, Campos> = {
  aluguel: { ...aluguel, geradoAte: '2027-01' },
  salario: { ...salario, geradoAte: '2027-01' },
  clube: { ...aluguel, descricao: 'Clube', valorCentavos: -10000, conta: 'paralela', categoria: 'moradia', geradoAte: '2026-11' },
  antiga: { ...aluguel, descricao: 'Internet antiga', valorCentavos: -9900, geradoAte: '2026-11', arquivada: true },
};
/** O previsto da recorrência [id] no dia [data], como o app o grava. */
const previsto = (id: string, { descricao, valorCentavos, natureza, conta, contraConta, categoria }: Campos, data: string): Campos => ({
  data, descricao, valorCentavos, natureza, status: 'previsto', origem: 'manual', recorrencia: id,
  ...(conta && { conta }), ...(contraConta && { contraConta }), ...(categoria && { categoria }),
});
const mercado = { data: '2026-12-10', descricao: 'Mercado', valorCentavos: -5000, natureza: 'despesa', origem: 'manual', status: 'realizado', conta: 'corrente' };
const LANCAMENTOS: Record<string, Campos> = {
  mercado,
  'aluguel-2026-12': previsto('aluguel', aluguel, '2026-12-15'),
  'aluguel-2027-01': previsto('aluguel', aluguel, '2027-01-15'),
  'salario-2027-01': previsto('salario', salario, '2027-01-08'),
};

test.beforeEach(async ({ context }) => {
  await context.clock.setFixedTime(HOJE);
  const ana = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [ana] });
  const conta = { tipo: 'caixa', titular: 'ana', fluxoDeCaixa: true, arquivada: false };
  const documentos: [string, Campos][] = [
    ['people/ana', { nome: 'Ana', uid: ana, arquivada: false }],
    ['accounts/corrente', { ...conta, nome: 'Banco da Ana' }],
    ['accounts/carteira', { ...conta, nome: 'Carteira' }],
    ['accounts/paralela', { ...conta, nome: 'Paralela', fluxoDeCaixa: false }],
    ['categories/moradia', { nome: 'Moradia', arquivada: false }],
    ['categories/aluguel', { nome: 'Aluguel', mae: 'moradia', arquivada: false }],
    ['anchors/conta-corrente-2026-12-08', { conta: 'corrente', data: '2026-12-08', valorCentavos: 100000 }],
    ...Object.entries(RECORRENCIAS).map(([id, campos]): [string, Campos] => [`recurrences/${id}`, campos]),
    ...Object.entries(LANCAMENTOS).map(([id, campos]): [string, Campos] => [`transactions/${id}`, campos]),
  ];
  await Promise.all(documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

test.afterEach(() => trocarRegras());

const recorrencias = () => lerColecao(`${CASA}/recurrences`);
const lancamentos = () => lerColecao(`${CASA}/transactions`);

/** A única recorrência que não estava na casa. */
async function aNova() {
  const novas = Object.entries(await recorrencias()).filter(([id]) => !(id in RECORRENCIAS));
  expect(novas).toHaveLength(1);
  expect(novas[0][0]).toMatch(/^[A-Za-z0-9]{20}$/);
  return { id: novas[0][0], campos: novas[0][1] };
}

const menu = (page: Page, tela: string) => page.getByRole('navigation', { name: 'Telas' }).getByRole('button', { name: tela });
const itens = (page: Page) => page.getByRole('list', { name: 'Recorrências' }).getByRole('button');
const item = (page: Page, nome: string) => itens(page).filter({ has: page.getByText(nome, { exact: true }) });
const adicionar = (page: Page) => page.getByRole('button', { name: 'Adicionar' });
const campo = (page: Page, rotulo: string) => painel(page).getByLabel(rotulo, { exact: true });
const alerta = (page: Page) => painel(page).getByRole('alert');

async function abrirRecorrencias(page: Page) {
  await entrar(page, 'Ana');
  await menu(page, 'Recorrências').click();
  await expect(item(page, 'Aluguel')).toBeVisible();
}

/** Abre a recorrência ou, sem o [nome], uma nova. */
async function abrir(page: Page, nome?: string) {
  await (nome ? item(page, nome) : adicionar(page)).click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(nome ?? 'Nova recorrência');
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

/** Grava no servidor e perde a resposta no caminho. */
const perderAResposta = (context: BrowserContext) =>
  context.route(/documents:commit/, async (rota) => {
    await rota.fetch();
    await rota.abort();
  });

test('a lista diz o valor, o dia, a conta e a categoria, e avisa da conta que saiu do fluxo de caixa', async ({ page, context }) => {
  const enviadas = await contarGravacoes(context);
  await abrirRecorrencias(page);
  const foraDoFluxo = 'A conta saiu do fluxo de caixa, e o previsto não nasce. Escolha outra conta.';
  const doAluguel = `Aluguel${reais(-150000)}todo dia 15 · Banco da Ana · Moradia › Aluguel`;
  const doClube = `Clube${reais(-10000)}todo dia 15 · Paralela · Moradia${foraDoFluxo}`;
  const doSalario = `Salário${reais(500000)}5º dia útil · Banco da Ana`;
  await expect(itens(page)).toHaveText([doAluguel, doClube, doSalario]);
  await page.getByLabel('Mostrar arquivadas').check();
  const daAntiga = `Internet antiga${reais(-9900)}Arquivada · todo dia 15 · Banco da Ana · Moradia › Aluguel`;
  await expect(itens(page)).toHaveText([doAluguel, doClube, daAntiga, doSalario]);
  await page.waitForTimeout(1000);
  // Tudo em dia: abrir a página não grava nada.
  expect(enviadas).toEqual([]);
});

test('sem nenhuma ativa, a tela diz para que elas servem', async ({ page }) => {
  await Promise.all(['aluguel', 'salario', 'clube'].map((id) => apagar(`${CASA}/recurrences/${id}`)));
  await entrar(page, 'Ana');
  await menu(page, 'Recorrências').click();
  await expect(page.getByText(/^Nenhuma recorrência\. O salário, o aluguel/)).toBeVisible();
  await page.getByLabel('Mostrar arquivadas').check();
  await expect(itens(page)).toHaveCount(1);
});

test.describe('criar', () => {
  test('a despesa num dia fixo grava só o que o formulário tem, e o previsto nasce sem sair da tela', async ({ page }) => {
    await abrirRecorrencias(page);
    await abrir(page);
    await expect(campo(page, 'Valor')).toBeFocused();
    await expect(painel(page)).toContainText('O previsto nasce no fluxo de caixa até o fim do mês que vem, de hoje em diante.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Valor: '1.234,56', Descrição: '  Escola ', 'Dia do mês': '31', Conta: 'Carteira', Categoria: 'Moradia' });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Escola')).toContainText('todo dia 31 · Carteira · Moradia');

    const escola = { descricao: 'Escola', valorCentavos: -123456, natureza: 'despesa', conta: 'carteira', categoria: 'moradia' };
    const { id } = await aNova();
    const doMes = { [`${id}-2026-12`]: previsto(id, escola, '2026-12-31'), [`${id}-2027-01`]: previsto(id, escola, '2027-01-31') };
    await expect.poll(lancamentos).toEqual({ ...LANCAMENTOS, ...doMes });
    expect((await aNova()).campos).toEqual({ ...escola, regra: 'fixo', dia: 31, arquivada: false, geradoAte: '2027-01' });

    await menu(page, 'Fluxo de caixa').click();
    await expect(linha(page, 'Escola')).toHaveCount(1);
    await expect(linha(page, 'Escola')).toContainText(reais(-123456));
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await expect(linha(page, 'Escola')).toHaveCount(1);
  });

  test('a receita num dia útil, sem conta nem categoria: o dia que já passou neste mês não nasce', async ({ page }) => {
    await abrirRecorrencias(page);
    await abrir(page);
    await campo(page, 'Receita').check();
    await campo(page, 'Dia útil').check();
    await expect(painel(page)).toContainText('De segunda a sexta, sem feriado nacional, Carnaval, Sexta-feira Santa e Corpus Christi.');
    await preencher(page, { Valor: '3000', Descrição: 'Bolsa', 'Qual dia útil': '1' });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Bolsa')).toHaveText(`Bolsa${reais(300000)}1º dia útil`);
    const { id } = await aNova();
    const bolsa = { descricao: 'Bolsa', valorCentavos: 300000, natureza: 'receita' };
    // O dia 1º é feriado, e os dois seguintes são o fim de semana.
    await expect.poll(lancamentos).toEqual({ ...LANCAMENTOS, [`${id}-2027-01`]: previsto(id, bolsa, '2027-01-04') });
    expect((await aNova()).campos).toEqual({ ...bolsa, regra: 'util', dia: 1, arquivada: false, geradoAte: '2027-01' });
  });

  test('a transferência vai de uma conta para outra, sem categoria, e o previsto nasce com o sinal da conta do fluxo', async ({ page }) => {
    await abrirRecorrencias(page);
    await abrir(page);
    await preencher(page, { Valor: '200', Descrição: 'Guardar', 'Dia do mês': '20', Conta: 'Carteira', Categoria: 'Moradia' });
    await campo(page, 'Transferência').check();
    // A conta já escolhida vira a origem.
    await expect(campo(page, 'De').getByRole('option', { selected: true })).toHaveText('Carteira');
    await expect(campo(page, 'Categoria')).toHaveCount(0);
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Para: 'Carteira' });
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Para: 'Paralela (fora do fluxo)' });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Guardar')).toHaveText(`Guardar${reais(-20000)}todo dia 20 · Carteira → Paralela`);
    const { id } = await aNova();
    const guardar = { descricao: 'Guardar', valorCentavos: -20000, natureza: 'transferencia', conta: 'carteira', contraConta: 'paralela' };
    const doMes = { [`${id}-2026-12`]: previsto(id, guardar, '2026-12-20'), [`${id}-2027-01`]: previsto(id, guardar, '2027-01-20') };
    await expect.poll(lancamentos).toEqual({ ...LANCAMENTOS, ...doMes });
    expect((await aNova()).campos).toEqual({ ...guardar, regra: 'fixo', dia: 20, arquivada: false, geradoAte: '2027-01' });

    // Invertida, ela entra na conta do fluxo, e o previsto que ninguém editou segue.
    await abrir(page, 'Guardar');
    await preencher(page, { De: 'Paralela (fora do fluxo)', Para: 'Carteira' });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Guardar')).toHaveText(`Guardar${reais(20000)}todo dia 20 · Paralela → Carteira`);
    const resgate = { ...guardar, valorCentavos: 20000 };
    const invertidos = { [`${id}-2026-12`]: previsto(id, resgate, '2026-12-20'), [`${id}-2027-01`]: previsto(id, resgate, '2027-01-20') };
    expect(await lancamentos()).toEqual({ ...LANCAMENTOS, ...invertidos });
  });
});

test.describe('a cada tantas semanas', () => {
  const faxina = { descricao: 'Faxina', valorCentavos: -14000, natureza: 'despesa', conta: 'corrente' };
  const nosDias = (id: string, campos: Campos, dias: string[]) =>
    Object.fromEntries(dias.map((dia) => [`${id}-${dia}`, previsto(id, campos, dia)]));

  test('nasce em cada dia do intervalo, e a mudança do valor leva todos junto', async ({ page }) => {
    await abrirRecorrencias(page);
    await abrir(page);
    await expect(campo(page, 'A partir de')).toHaveCount(0);
    await campo(page, 'Semanas').check();
    // O começo já vem com o dia de hoje, uma quinta-feira.
    await expect(campo(page, 'A partir de')).toHaveValue('2026-12-10');
    await expect(painel(page)).toContainText('Sempre no mesmo dia da semana: quinta.');
    await preencher(page, { Valor: '140', Descrição: 'Faxina', Conta: 'Banco da Ana', 'A cada quantas semanas': '5' });
    await expect(painel(page)).toContainText('De 1 a 4 semanas.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { 'A cada quantas semanas': '2', 'A partir de': '' });
    await expect(painel(page)).toContainText('Escolha um dia.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { 'A partir de': '2026-12-22' });
    await expect(painel(page)).toContainText('Sempre no mesmo dia da semana: terça.');
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Faxina')).toHaveText(`Faxina${reais(-14000)}terça, a cada 2 semanas · Banco da Ana`);
    const { id } = await aNova();
    await expect.poll(lancamentos).toEqual({ ...LANCAMENTOS, ...nosDias(id, faxina, ['2026-12-22', '2027-01-05', '2027-01-19']) });
    const doc = { ...faxina, regra: 'semanas', dia: 2, inicio: '2026-12-22', arquivada: false, geradoAte: '2027-01' };
    expect((await aNova()).campos).toEqual(doc);

    await abrir(page, 'Faxina');
    await preencher(page, { Valor: '160' });
    await clicarEFechar(page, 'Salvar');
    const nova = { ...faxina, valorCentavos: -16000 };
    expect(await lancamentos()).toEqual({ ...LANCAMENTOS, ...nosDias(id, nova, ['2026-12-22', '2027-01-05', '2027-01-19']) });
    expect((await aNova()).campos).toEqual({ ...doc, valorCentavos: -16000 });

    await menu(page, 'Fluxo de caixa').click();
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await expect(linha(page, 'Faxina')).toHaveCount(2);
  });

  test('trocar o intervalo ou passar para o mês refaz o previsto, menos o que foi editado', async ({ page }) => {
    const semanal = { ...faxina, regra: 'semanas', dia: 1, inicio: '2026-12-22', arquivada: false, geradoAte: '2027-01' };
    const editado = { ...previsto('faxina', faxina, '2026-12-22'), valorCentavos: -20000 };
    await gravar(`${CASA}/recurrences/faxina`, semanal);
    const doInicio = { ...nosDias('faxina', faxina, ['2026-12-29', '2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26']), 'faxina-2026-12-22': editado };
    for (const [id, campos] of Object.entries(doInicio)) await gravar(`${CASA}/transactions/${id}`, campos);
    await abrirRecorrencias(page);
    await expect(item(page, 'Faxina')).toContainText('toda terça');
    await abrir(page, 'Faxina');
    await preencher(page, { 'A cada quantas semanas': '3', 'A partir de': '2026-12-26' });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Faxina')).toContainText('sábado, a cada 3 semanas');
    const guardado = { ...LANCAMENTOS, 'faxina-2026-12-22': editado };
    await expect.poll(lancamentos).toEqual({ ...guardado, ...nosDias('faxina', faxina, ['2026-12-26', '2027-01-16']) });

    await abrir(page, 'Faxina');
    await campo(page, 'Dia fixo').check();
    await preencher(page, { 'Dia do mês': '20' });
    await clicarEFechar(page, 'Salvar');
    await expect.poll(lancamentos).toEqual({
      ...guardado,
      'faxina-2026-12': previsto('faxina', faxina, '2026-12-20'),
      'faxina-2027-01': previsto('faxina', faxina, '2027-01-20'),
    });
    const { inicio: _, ...semInicio } = semanal;
    expect((await recorrencias()).faxina).toEqual({ ...semInicio, regra: 'fixo', dia: 20 });
  });
});

test.describe('editar', () => {
  test('o previsto que ninguém editou segue a mudança, e o resto fica como está', async ({ page }) => {
    // Cada previsto que não segue: o de valor corrigido, o já pago e o apagado à mão.
    const luz = { ...aluguel, descricao: 'Luz', valorCentavos: -20000 };
    const corrigido = { ...previsto('luz', luz, '2026-12-15'), valorCentavos: -23456 };
    const agua = { ...aluguel, descricao: 'Água', valorCentavos: -8000 };
    const pago = { ...previsto('agua', agua, '2026-12-15'), data: '2026-12-10', status: 'realizado' };
    const outros = { 'luz-2026-12': corrigido, 'luz-2027-01': previsto('luz', luz, '2027-01-15'), 'agua-2026-12': pago };
    for (const [id, r] of Object.entries({ luz, agua })) await gravar(`${CASA}/recurrences/${id}`, { ...r, geradoAte: '2027-01' });
    for (const [id, campos] of Object.entries(outros)) await gravar(`${CASA}/transactions/${id}`, campos);

    await abrirRecorrencias(page);
    await abrir(page, 'Aluguel');
    await expect(painel(page)).toContainText('A mudança vale também para o previsto já nascido que ninguém editou, e arquivar o apaga.');
    await expect(campo(page, 'Valor')).toHaveValue('1500,00');
    await preencher(page, { Valor: '1600', Descrição: 'Aluguel novo', 'Dia do mês': '20', Conta: 'Carteira', Categoria: 'Sem categoria' });
    await clicarEFechar(page, 'Salvar');
    for (const nome of ['Luz', 'Água']) {
      await abrir(page, nome);
      await preencher(page, { Valor: '300', 'Dia do mês': '28' });
      await clicarEFechar(page, 'Salvar');
    }

    const { categoria: _, ...semCategoria } = aluguel;
    const novo = { ...semCategoria, descricao: 'Aluguel novo', valorCentavos: -160000, dia: 20, conta: 'carteira' };
    const mudado = (r: Campos) => ({ ...r, valorCentavos: -30000, dia: 28, geradoAte: '2027-01' });
    expect(await recorrencias()).toEqual({ ...RECORRENCIAS, aluguel: { ...novo, geradoAte: '2027-01' }, luz: mudado(luz), agua: mudado(agua) });
    expect(await lancamentos()).toEqual({
      ...LANCAMENTOS,
      'aluguel-2026-12': previsto('aluguel', novo, '2026-12-20'),
      'aluguel-2027-01': previsto('aluguel', novo, '2027-01-20'),
      'luz-2026-12': corrigido,
      'luz-2027-01': previsto('luz', mudado(luz), '2027-01-28'),
      'agua-2026-12': pago,
    });
  });

  test('o valor confirmado passa para o previsto que ninguém editou, e a lista o diz', async ({ page }) => {
    await abrirRecorrencias(page);
    await abrir(page, 'Aluguel');
    await expect(painel(page).getByLabel('Pode mudar')).toBeChecked();
    await painel(page).getByLabel('Confirmado').check();
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Aluguel')).toContainText('todo dia 15 · valor confirmado · Banco da Ana');
    expect((await recorrencias()).aluguel).toEqual({ ...RECORRENCIAS.aluguel, valorConfirmado: true });
    const gravados = await lancamentos();
    for (const id of ['aluguel-2026-12', 'aluguel-2027-01'] as const) {
      expect(gravados[id]).toEqual({ ...LANCAMENTOS[id], valorConfirmado: true });
    }
  });

  test('com o dia novo já passado neste mês, o previsto fica no dia dele e recebe o resto', async ({ page }) => {
    await abrirRecorrencias(page);
    await abrir(page, 'Aluguel');
    await campo(page, 'Dia útil').check();
    await preencher(page, { Valor: '1600', 'Qual dia útil': '2' });
    await clicarEFechar(page, 'Salvar');
    const novo = { ...aluguel, valorCentavos: -160000 };
    expect((await recorrencias()).aluguel).toEqual({ ...novo, regra: 'util', dia: 2, geradoAte: '2027-01' });
    expect(await lancamentos()).toEqual({
      ...LANCAMENTOS,
      'aluguel-2026-12': previsto('aluguel', novo, '2026-12-15'),
      'aluguel-2027-01': previsto('aluguel', novo, '2027-01-05'),
    });
  });

  test('a conta nova devolve o previsto à que tinha saído do fluxo de caixa', async ({ page }) => {
    await abrirRecorrencias(page);
    await abrir(page, 'Clube');
    // Sem mexer na conta, a mudança vale, e o previsto continua sem nascer.
    await preencher(page, { Valor: '120' });
    await clicarEFechar(page, 'Salvar');
    await page.waitForTimeout(1000);
    expect(await lancamentos()).toEqual(LANCAMENTOS);
    await abrir(page, 'Clube');
    await preencher(page, { Conta: 'Carteira' });
    await clicarEFechar(page, 'Salvar');
    await expect(item(page, 'Clube')).not.toContainText('A conta saiu');
    const clube = { ...RECORRENCIAS.clube, valorCentavos: -12000, conta: 'carteira' };
    await expect.poll(lancamentos).toEqual({
      ...LANCAMENTOS,
      'clube-2026-12': previsto('clube', clube, '2026-12-15'),
      'clube-2027-01': previsto('clube', clube, '2027-01-15'),
    });
  });

  test('passar para transferência põe em De a conta que já tinha, mesmo arquivada', async ({ page }) => {
    await gravar(`${CASA}/accounts/carteira`, { nome: 'Carteira', tipo: 'caixa', titular: 'ana', fluxoDeCaixa: true, arquivada: true });
    await gravar(`${CASA}/recurrences/salario`, { ...RECORRENCIAS.salario, conta: 'carteira' });
    await abrirRecorrencias(page);
    await abrir(page, 'Salário');
    await campo(page, 'Transferência').check();
    await expect(campo(page, 'De').getByRole('option', { selected: true })).toHaveText('Carteira');
    await expect(campo(page, 'Para').getByRole('option', { name: 'Carteira' })).toHaveCount(0);
  });

  test('o que muda em outro aparelho com o formulário aberto: fica o digitado, com o previsto e o arquivamento de lá', async ({ page }) => {
    await abrirRecorrencias(page);
    await abrir(page, 'Aluguel');
    const la = { ...aluguel, valorCentavos: -170000 };
    await gravar(`${CASA}/transactions/aluguel-2026-12`, previsto('aluguel', la, '2026-12-15'));
    await gravar(`${CASA}/transactions/aluguel-2027-01`, previsto('aluguel', la, '2027-01-15'));
    await gravar(`${CASA}/recurrences/aluguel`, { ...la, geradoAte: '2027-01' });
    await expect(page.locator('.linhas')).toContainText(reais(-170000));
    await expect(campo(page, 'Valor')).toHaveValue('1500,00');
    await preencher(page, { Valor: '1800' });
    await clicarEFechar(page, 'Salvar');
    const novo = { ...aluguel, valorCentavos: -180000 };
    expect((await recorrencias()).aluguel).toEqual({ ...novo, geradoAte: '2027-01' });
    expect(await lancamentos()).toEqual({
      ...LANCAMENTOS,
      'aluguel-2026-12': previsto('aluguel', novo, '2026-12-15'),
      'aluguel-2027-01': previsto('aluguel', novo, '2027-01-15'),
    });

    // A arquivada lá continua arquivada, e o Arquivar não desfaz o que mudou lá.
    await abrir(page, 'Salário');
    await gravar(`${CASA}/recurrences/salario`, { ...RECORRENCIAS.salario, arquivada: true });
    await expect(item(page, 'Salário')).toHaveCount(0);
    await clicarEFechar(page, 'Salvar');
    expect((await recorrencias()).salario).toEqual({ ...RECORRENCIAS.salario, arquivada: true });
    await abrir(page, 'Clube');
    await gravar(`${CASA}/recurrences/clube`, { ...RECORRENCIAS.clube, dia: 7 });
    await expect(page.locator('.linhas')).toContainText('todo dia 7');
    await clicarEFechar(page, 'Arquivar');
    expect((await recorrencias()).clube).toEqual({ ...RECORRENCIAS.clube, dia: 7, arquivada: true });
  });

  test('a que some com o formulário aberto não se salva nem se recria', async ({ page }) => {
    await abrirRecorrencias(page);
    await abrir(page, 'Clube');
    await apagar(`${CASA}/recurrences/clube`);
    await expect(alerta(page)).toHaveText('Esta recorrência não existe mais.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await expect(botao(page, 'Arquivar')).toHaveCount(0);
    await clicarEFechar(page, 'Cancelar');
    expect(Object.keys(await recorrencias()).sort()).toEqual(['aluguel', 'antiga', 'salario']);
  });
});

test('arquivar apaga só o previsto intocado, reativar o devolve, e nenhum dos dois grava o digitado', async ({ page }) => {
  const editado = { ...LANCAMENTOS['aluguel-2026-12'], valorCentavos: -155000 };
  await gravar(`${CASA}/transactions/aluguel-2026-12`, editado);
  await abrirRecorrencias(page);
  await abrir(page, 'Aluguel');
  await preencher(page, { Valor: '9', Descrição: 'Digitado' });
  await clicarEFechar(page, 'Arquivar');
  await expect(item(page, 'Aluguel')).toHaveCount(0);
  expect((await recorrencias()).aluguel).toEqual({ ...RECORRENCIAS.aluguel, arquivada: true });
  const { 'aluguel-2027-01': _, ...semJaneiro } = LANCAMENTOS;
  await page.waitForTimeout(1000);
  expect(await lancamentos()).toEqual({ ...semJaneiro, 'aluguel-2026-12': editado });

  await page.getByLabel('Mostrar arquivadas').check();
  await abrir(page, 'Aluguel');
  await preencher(page, { Descrição: 'Digitado' });
  await clicarEFechar(page, 'Reativar');
  await expect(item(page, 'Aluguel')).not.toContainText('Arquivada');
  await expect.poll(lancamentos).toEqual({ ...LANCAMENTOS, 'aluguel-2026-12': editado });
  expect(await recorrencias()).toEqual(RECORRENCIAS);
});

test.describe('a recusa diz o motivo, e nada é enviado', () => {
  test('nos campos, com o Salvar travado', async ({ page, context }) => {
    const enviadas = await contarGravacoes(context);
    await abrirRecorrencias(page);
    await abrir(page, 'Aluguel');
    for (const [rotulo, valor, certo, motivo] of [
      ['Valor', 'abc', '1500', 'Exemplo: 1.234,56'],
      ['Valor', '1,234', '1500', 'Exemplo: 1.234,56'],
      ['Dia do mês', '0', '15', 'O dia vai de 1 a 31.'],
      ['Dia do mês', '32', '15', 'O dia vai de 1 a 31.'],
      ['Dia do mês', '1,5', '15', 'O dia vai de 1 a 31.'],
    ]) {
      await preencher(page, { [rotulo]: valor });
      await expect(painel(page)).toContainText(motivo);
      await expect(campo(page, rotulo)).toHaveAttribute('aria-invalid', 'true');
      await expect(botao(page, 'Salvar')).toBeDisabled();
      await preencher(page, { [rotulo]: certo });
      await expect(botao(page, 'Salvar')).toBeEnabled();
    }
    for (const [rotulo, certo] of [['Valor', '1500'], ['Descrição', 'Aluguel'], ['Dia do mês', '24']]) {
      await preencher(page, { [rotulo]: ' ' });
      await expect(botao(page, 'Salvar')).toBeDisabled();
      // O Enter no campo também não salva.
      await campo(page, rotulo).press('Enter');
      await preencher(page, { [rotulo]: certo });
    }
    await preencher(page, { Valor: '0' });
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Valor: '1500' });
    // O 24 vale no dia fixo e não vale no dia útil.
    await expect(botao(page, 'Salvar')).toBeEnabled();
    await campo(page, 'Dia útil').check();
    await expect(painel(page)).toContainText('O dia vai de 1 a 23.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    expect(enviadas).toEqual([]);
  });

  test('ao salvar', async ({ page, context }) => {
    const enviadas = await contarGravacoes(context);
    await abrirRecorrencias(page);
    await abrir(page);
    const longa = 'd'.repeat(201);
    await preencher(page, { Valor: '10', Descrição: longa, 'Dia do mês': '5' });
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('A descrição tem até 200 caracteres.');
    // A conta escolhida sai do fluxo de caixa em outro aparelho.
    await preencher(page, { Descrição: 'Nova', Conta: 'Carteira' });
    await gravar(`${CASA}/accounts/carteira`, { nome: 'Carteira', tipo: 'caixa', titular: 'ana', fluxoDeCaixa: false, arquivada: false });
    await expect.poll(() => campo(page, 'Conta').getByRole('option').allTextContents()).not.toContain('Carteira');
    await botao(page, 'Salvar').click();
    await page.waitForTimeout(500);
    const depois = await recorrencias();
    const novas = Object.entries(depois).filter(([id]) => !(id in RECORRENCIAS));
    expect({ alerta: await alerta(page).textContent(), novas, enviadas: enviadas.length }).toEqual({
      alerta: 'Escolha uma conta do fluxo de caixa.', novas: [], enviadas: 0,
    });
  });
});

test('na tela baixa, com o formulário no topo, a recusa aparece sem rolar', async ({ page }) => {
  await abrirRecorrencias(page);
  await abrir(page);
  await preencher(page, { Valor: '10', Descrição: 'd'.repeat(201), 'Dia do mês': '5' });
  await recusaAVista(page, 'A descrição tem até 200 caracteres.');
});

test.describe('quando a gravação falha', () => {
  test('sem internet, nada muda, e com ela de volta vale', async ({ page, context }) => {
    await abrirRecorrencias(page);
    await abrir(page, 'Aluguel');
    await preencher(page, { Valor: '1600' });
    await context.setOffline(true);
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('Sem conexão. Nada foi salvo.', { timeout: 15_000 });
    await botao(page, 'Arquivar').click();
    await expect(alerta(page)).toHaveText('Sem conexão. A recorrência continua como estava.', { timeout: 15_000 });
    expect(await recorrencias()).toEqual(RECORRENCIAS);
    expect(await lancamentos()).toEqual(LANCAMENTOS);
    await context.setOffline(false);
    await clicarEFechar(page, 'Salvar');
    expect((await recorrencias()).aluguel.valorCentavos).toBe(-160000);
    expect((await lancamentos())['aluguel-2027-01'].valorCentavos).toBe(-160000);
  });

  test('a recusa do servidor é dita, e a recorrência e o previsto ficam como estavam', async ({ page }) => {
    await abrirRecorrencias(page);
    await trocarRegras(SO_LEITURA);
    await abrir(page, 'Aluguel');
    await preencher(page, { Valor: '1600' });
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('O servidor recusou. Nada foi salvo.');
    await botao(page, 'Arquivar').click();
    await expect(alerta(page)).toHaveText('O servidor recusou. A recorrência continua como estava.');
    expect(await recorrencias()).toEqual(RECORRENCIAS);
    expect(await lancamentos()).toEqual(LANCAMENTOS);
  });

  test('depois da resposta perdida, salvar de novo deixa uma só, com o previsto acertado', async ({ page, context }) => {
    await abrirRecorrencias(page);
    await abrir(page);
    await preencher(page, { Valor: '10', Descrição: 'Escola', 'Dia do mês': '20' });
    await perderAResposta(context);
    await botao(page, 'Salvar').click();
    await expect(alerta(page)).toHaveText('O servidor não respondeu, e não dá para saber se salvou. Tente de novo: nada se repete.', { timeout: 20_000 });
    await context.unroute(/documents:commit/);
    // A primeira tentativa gravou, e o previsto pode já ter nascido dela.
    const { id } = await aNova();
    await preencher(page, { Valor: '12', 'Dia do mês': '21' });
    await clicarEFechar(page, 'Salvar');
    const escola = { descricao: 'Escola', valorCentavos: -1200, natureza: 'despesa' };
    await expect.poll(lancamentos).toEqual({
      ...LANCAMENTOS,
      [`${id}-2026-12`]: previsto(id, escola, '2026-12-21'),
      [`${id}-2027-01`]: previsto(id, escola, '2027-01-21'),
    });
    expect((await aNova()).campos).toEqual({ ...escola, regra: 'fixo', dia: 21, arquivada: false, geradoAte: '2027-01' });
  });

  test('arquivar de novo depois da resposta perdida não reativa', async ({ page, context }) => {
    await abrirRecorrencias(page);
    await abrir(page, 'Aluguel');
    await perderAResposta(context);
    await botao(page, 'Arquivar').click();
    await expect(alerta(page)).toHaveText('O servidor não respondeu, e não dá para saber se arquivou. Tente de novo: nada se repete.', { timeout: 20_000 });
    await context.unroute(/documents:commit/);
    await clicarEFechar(page, 'Arquivar');
    expect((await recorrencias()).aluguel).toEqual({ ...RECORRENCIAS.aluguel, arquivada: true });
    expect(Object.keys(await lancamentos()).sort()).toEqual(['mercado', 'salario-2027-01']);
  });

  test('o clique duplo no Salvar e no Arquivar envia uma vez', async ({ page, context }) => {
    const enviadas = await contarGravacoes(context);
    await abrirRecorrencias(page);
    await abrir(page, 'Clube');
    await preencher(page, { Valor: '120' });
    await botao(page, 'Salvar').dblclick();
    await expect(paineis(page)).toHaveCount(0);
    await passarOToqueDuplo(page);
    await expect(paineis(page)).toHaveCount(0);
    expect(enviadas).toHaveLength(1);
    await abrir(page, 'Aluguel');
    await botao(page, 'Arquivar').dblclick();
    await expect(item(page, 'Aluguel')).toHaveCount(0);
    await passarOToqueDuplo(page);
    await expect(paineis(page)).toHaveCount(0);
    expect(enviadas).toHaveLength(2);
  });

  test('a conexão que trava com o painel já fechado é dita na tela', async ({ page, context }) => {
    await abrirRecorrencias(page);
    await abrir(page, 'Aluguel');
    await preencher(page, { Valor: '1600' });
    const presas = await prender(context, /documents:batchGet/);
    await botao(page, 'Salvar').click();
    await page.goBack();
    await expect(paineis(page)).toHaveCount(0);
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.', { timeout: 15_000 });
    await presas.soltar();
    expect(await recorrencias()).toEqual(RECORRENCIAS);
    expect(await lancamentos()).toEqual(LANCAMENTOS);
  });
});

test.describe('o previsto nasce com a página aberta', () => {
  /** Uma recorrência que chega do app sem nada gerado depois de [geradoAte]. */
  const chega = (id: string, geradoAte?: string, campos: Campos = {}) =>
    gravar(`${CASA}/recurrences/${id}`, { ...aluguel, descricao: id, ...campos, ...(geradoAte && { geradoAte }) });

  test('em qualquer tela, só o que falta, sem recriar o que foi apagado à mão nem trocar o que existe', async ({ page }) => {
    // O de dezembro foi apagado à mão depois de gerado, e o de janeiro da outra já existe, editado.
    await chega('apagada', '2026-12');
    await chega('existente');
    const editado = { ...previsto('existente', aluguel, '2027-01-18'), descricao: 'Mexido' };
    await gravar(`${CASA}/transactions/existente-2027-01`, editado);
    await entrar(page, 'Ana');
    await expect(linha(page, 'existente')).toHaveCount(1);
    const de = (id: string, data: string) => previsto(id, { ...aluguel, descricao: id }, data);
    const doInicio = {
      ...LANCAMENTOS,
      'apagada-2027-01': de('apagada', '2027-01-15'),
      'existente-2026-12': de('existente', '2026-12-15'),
      'existente-2027-01': editado,
    };
    await expect.poll(lancamentos).toEqual(doInicio);

    for (const [tela, id] of [['Recorrências', 'aqui'], ['Cadastros', 'ali']]) {
      await menu(page, tela).click();
      await chega(id);
      await expect.poll(async () => Object.keys(await lancamentos())).toContain(`${id}-2027-01`);
    }
    expect(Object.keys(await lancamentos())).toHaveLength(Object.keys(doInicio).length + 4);
    for (const { descricao, geradoAte } of Object.values(await recorrencias())) {
      expect(geradoAte, `${descricao}`).toBe(['Clube', 'Internet antiga'].includes(`${descricao}`) ? '2026-11' : '2027-01');
    }
  });

  test('na virada do mês, com a página aberta', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(linha(page, 'Aluguel')).toBeVisible();
    await context.clock.setFixedTime(new Date('2027-01-01T03:01:00Z'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect.poll(lancamentos).toEqual({
      ...LANCAMENTOS,
      'aluguel-2027-02': previsto('aluguel', aluguel, '2027-02-15'),
      'salario-2027-02': previsto('salario', salario, '2027-02-05'),
    });
    const { aluguel: a, salario: s } = await recorrencias();
    expect([a.geradoAte, s.geradoAte]).toEqual(['2027-02', '2027-02']);
  });

  test('a geração recusada não grava nada, diz só o código no console e se repete na mudança seguinte', async ({ page, console_ }) => {
    await entrar(page, 'Ana');
    await expect(linha(page, 'Aluguel')).toBeVisible();
    await trocarRegras(SO_LEITURA);
    await chega('Secreta');
    const daGravacao = () => console_.filter((l) => l.startsWith('gravar'));
    await expect.poll(daGravacao).toEqual(['gravar: permission-denied']);
    expect(console_.filter((l) => l.includes('Secreta'))).toEqual([]);
    expect(await lancamentos()).toEqual(LANCAMENTOS);
    expect((await recorrencias()).Secreta).toEqual({ ...aluguel, descricao: 'Secreta' });
    // A página não mostra erro: o casal não pediu nada.
    await expect(barra(page)).toBeEmpty();
    await trocarRegras();
    await gravar(`${CASA}/transactions/mercado`, { ...mercado, valorCentavos: -6000 });
    await expect.poll(async () => Object.keys(await lancamentos())).toContain('Secreta-2027-01');
  });

  test('sem conexão, espera ela voltar', async ({ page, context, console_ }) => {
    await entrar(page, 'Ana');
    await expect(linha(page, 'Aluguel')).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByText('Sem conexão. Estes números são de antes de ela cair.')).toBeVisible({ timeout: 20_000 });
    await menu(page, 'Recorrências').click();
    await expect(page.getByText('Sem conexão. Estas recorrências são de antes de ela cair.')).toBeVisible();
    await chega('Escola');
    // A virada do mês pede previsto novo de todas.
    await context.clock.setFixedTime(new Date('2027-01-01T03:01:00Z'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(1000);
    expect(console_.filter((l) => l.startsWith('gravar'))).toEqual([]);
    await context.setOffline(false);
    await expect.poll(async () => Object.keys(await lancamentos()).sort(), { timeout: 20_000 }).toEqual(
      [...Object.keys(LANCAMENTOS), 'Escola-2027-01', 'Escola-2027-02', 'aluguel-2027-02', 'salario-2027-02'].sort(),
    );
  });
});

test.describe('duas páginas abertas juntas', () => {
  /**
   * Segura toda gravação das duas páginas até o teste a soltar. A nova tentativa de quem perdeu, que só confere o que
   * leu, passa: o Firebase manda uma gravação por vez, e ela presa seguraria a próxima da mesma página.
   */
  async function segurar(contextos: BrowserContext[]) {
    const presas: { de: number; rota: Route }[] = [];
    const respostas: number[] = [];
    for (const [de, contexto] of contextos.entries()) {
      await contexto.route(/documents:commit/, async (rota) => {
        const { writes = [] } = rota.request().postDataJSON() as { writes?: object[] };
        if (writes.some((w) => 'update' in w || 'delete' in w)) presas.push({ de, rota });
        else await rota.continue();
      });
      contexto.on('response', (r) => void (/documents:commit/.test(r.url()) && respostas.push(r.status())));
    }
    const contextosPresos = () => [...new Set(presas.map(({ de }) => de))];
    const soltar = async (ordem: (quantas: number) => number[], intervalo = 0) => {
      const vez = presas.splice(0);
      for (const i of ordem(vez.length)) {
        await vez[i].rota.continue();
        await new Promise((seguir) => setTimeout(seguir, intervalo));
      }
    };
    return { presas, respostas, contextosPresos, soltar };
  }

  async function abrirAsDuas(page: Page, context: BrowserContext, browser: { newContext: () => Promise<BrowserContext> }) {
    const outro = await browser.newContext();
    await liberarEmuladores(outro);
    await outro.clock.setFixedTime(HOJE);
    const outra = await outro.newPage();
    await abrirRecorrencias(page);
    await abrirRecorrencias(outra);
    return { outra, outro, gravacoes: await segurar([context, outro]) };
  }

  const naOrdem = (n: number) => Array.from({ length: n }, (_, i) => i);
  const aoContrario = (n: number) => naOrdem(n).reverse();

  test('as duas geram ao mesmo tempo, e fica um previsto por mês', async ({ page, context, browser }) => {
    const { outro, gravacoes } = await abrirAsDuas(page, context, browser);
    const esperados: Record<string, Campos> = { ...LANCAMENTOS };
    for (let rodada = 0; rodada < 6; rodada++) {
      const id = `junta${rodada}`;
      const campos = { ...aluguel, descricao: id, valorCentavos: -100 * (rodada + 1), dia: 11 + rodada };
      await gravar(`${CASA}/recurrences/${id}`, campos);
      // As duas leram que nada foi gerado, e as duas mandam gerar.
      await expect.poll(gravacoes.contextosPresos).toHaveLength(2);
      await gravacoes.soltar(rodada % 2 === 0 ? naOrdem : aoContrario);
      for (const mes of ['2026-12', '2027-01']) esperados[`${id}-${mes}`] = previsto(id, campos, `${mes}-${11 + rodada}`);
      // A que perdeu relê e pode tentar de novo.
      await expect
        .poll(async () => {
          await gravacoes.soltar(naOrdem);
          return lancamentos();
        })
        .toEqual(esperados);
      await page.waitForTimeout(500);
      await gravacoes.soltar(naOrdem);
      expect((await recorrencias())[id]).toEqual({ ...campos, geradoAte: '2027-01' });
    }
    expect(await lancamentos()).toEqual(esperados);
    // O servidor recusou a segunda de cada rodada, e não por acaso ela chegou depois.
    await expect.poll(() => gravacoes.respostas.filter((s) => s !== 200).length).toBeGreaterThanOrEqual(6);
    await outro.close();
  });

  test('uma muda a recorrência enquanto a outra gera o mês novo, e o previsto termina com o valor novo', async ({ page, context, browser }) => {
    await apagar(`${CASA}/recurrences/salario`);
    const { outra, outro, gravacoes } = await abrirAsDuas(page, context, browser);
    const esperados = { ...LANCAMENTOS };
    // Só a outra vira o mês. A que chega primeiro ao servidor vale, e a que perde relê e tenta de novo.
    for (const { virada, mesNovo, valor, primeiro } of [
      { virada: '2027-01-01', mesNovo: '2027-02', valor: 160100, primeiro: 'a geração' },
      { virada: '2027-02-01', mesNovo: '2027-03', valor: 160200, primeiro: 'a mudança' },
    ]) {
      await abrir(page, 'Aluguel');
      await preencher(page, { Valor: String(valor / 100) });
      await botao(page, 'Salvar').click();
      await expect.poll(gravacoes.contextosPresos).toEqual([0]);
      await outro.clock.setFixedTime(new Date(`${virada}T12:00:00Z`));
      await outra.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect.poll(gravacoes.contextosPresos).toEqual([0, 1]);
      await gravacoes.soltar(() => [primeiro === 'a geração' ? 1 : 0, primeiro === 'a geração' ? 0 : 1], 300);
      const novo = { ...aluguel, valorCentavos: -valor };
      esperados[`aluguel-${mesNovo}`] = {};
      for (const id of Object.keys(esperados).filter((l) => l.startsWith('aluguel'))) {
        esperados[id] = previsto('aluguel', novo, `${id.slice('aluguel-'.length)}-15`);
      }
      await expect
        .poll(async () => {
          await gravacoes.soltar(naOrdem);
          return [await paineis(page).count(), await lancamentos()];
        })
        .toEqual([0, esperados]);
      expect((await recorrencias()).aluguel).toEqual({ ...novo, geradoAte: mesNovo });
      await passarOToqueDuplo(page);
    }
    expect(gravacoes.respostas.filter((s) => s !== 200).length).toBeGreaterThanOrEqual(2);
    await outro.close();
  });
});

test('o menu, o Voltar e o recarregar passam pelas telas', async ({ page }) => {
  await entrar(page, 'Ana');
  await expect(page.getByRole('navigation', { name: 'Telas' }).getByRole('button')).toHaveText(['Fluxo de caixa', 'Relatórios', 'Patrimônio', 'Recorrências', 'Cadastros']);
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  const janeiro = page.getByRole('heading', { name: mesPorExtenso('2027-01') });
  await menu(page, 'Recorrências').click();
  await expect(menu(page, 'Recorrências')).toHaveAttribute('aria-current', 'page');
  await expect(item(page, 'Aluguel')).toBeVisible();
  await menu(page, 'Cadastros').click();
  await expect(page.getByRole('group', { name: 'Tipo de cadastro' })).toBeVisible();
  // De qualquer uma, o Voltar leva ao fluxo de caixa, no mês em que ele estava.
  await page.goBack();
  await expect(janeiro).toBeVisible();
  await menu(page, 'Recorrências').click();
  await abrir(page, 'Aluguel');
  await page.goBack();
  await expect(paineis(page)).toHaveCount(0);
  await expect(item(page, 'Aluguel')).toBeVisible();
  await page.reload();
  await expect(item(page, 'Aluguel')).toBeVisible();
  await expect(menu(page, 'Recorrências')).toHaveAttribute('aria-current', 'page');
  await menu(page, 'Fluxo de caixa').click();
  await expect(linha(page, 'Mercado')).toBeVisible();
});

for (const largura of [1280, 360]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`as recorrências cabem em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
      const comprido = 'NomeCompridoSemEspaçoNenhumParaCaberNaTelaDoCelular123456789';
      await gravar(`${CASA}/categories/comprida`, { nome: comprido, mae: 'moradia', arquivada: false });
      await gravar(`${CASA}/recurrences/comprida`, {
        ...RECORRENCIAS.clube, descricao: comprido, valorCentavos: -123456789, regra: 'util', dia: 23, categoria: 'comprida',
      });
      const foto = (nome: string) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`) });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await abrirRecorrencias(page);
      await page.getByLabel('Mostrar arquivadas').check();
      await expect(item(page, comprido)).toBeVisible();
      expect(await cabe(page)).toBe(true);
      await foto('lista');
      await item(page, comprido).click();
      await expect(paineis(page)).toHaveCount(1);
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('formulario');
      await clicarEFechar(page, 'Cancelar');
      await abrir(page);
      await foto('nova');
      await campo(page, 'Semanas').check();
      await campo(page, 'Transferência').check();
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('nova-de-semanas');
    });
  }
}
