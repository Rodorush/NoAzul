import { expect, type Locator, type Page } from '@playwright/test';
import { mesesDe } from '../src/regras/dias.ts';
import { mesPorExtenso, reais } from '../src/telas/formatos.ts';
import { apagar, criarContaGoogle, gravar, lerColecao, type Valor } from './emuladores.ts';
import { barra, botao, cabe, cabeNoPainel, desfazer, entrar, paineis, painel, passarOToqueDuplo, preencher, test } from './pagina.ts';

/*
 * Os relatórios sobre uma casa inventada, com o que se categoriza lido de volta do servidor. O dia é 10/03/2027, e a
 * média junta janeiro e fevereiro: a casa começou em dezembro.
 */

const CASA = 'households/casa1';
type Campos = Record<string, Valor>;

const lancamento = (data: string, descricao: string, valorCentavos: number, resto: Campos = {}): Campos => ({
  data, descricao, valorCentavos, natureza: valorCentavos > 0 ? 'receita' : 'despesa', status: 'realizado', origem: 'manual', conta: 'corrente', ...resto,
});
const compra = (data: string, descricao: string, valorCentavos: number, resto: Campos = {}): Campos => ({
  data, descricao, valorCentavos, cartao: 'azul', parcelas: 1, origem: 'captura', captura: 'aviso1', ...resto,
});
const farmacia = compra('2027-03-02', 'Farmácia', -8000);

const DOCUMENTOS: Record<string, Campos> = {
  'people/ana': { nome: 'Ana', arquivada: false },
  'accounts/corrente': { nome: 'Banco da Ana', tipo: 'caixa', titular: 'ana', fluxoDeCaixa: true, arquivada: false },
  // Fecha no dia 20 e vence no 28 do mesmo mês.
  'cards/azul': { nome: 'Azul', titular: 'ana', contaDebito: 'corrente', diaFechamento: 20, diaVencimento: 28, arquivada: false },
  // O saldo parte daqui: antes de março não há conferência.
  'anchors/conta-corrente-2027-03-01': { conta: 'corrente', data: '2027-03-01', valorCentavos: 100000 },
  'categories/moradia': { nome: 'Moradia', arquivada: false },
  'categories/aluguel': { nome: 'Aluguel', mae: 'moradia', arquivada: false },
  'categories/saude': { nome: 'Saúde', arquivada: false },
  'categories/salario': { nome: 'Salário', arquivada: false },
  'transactions/inicio': lancamento('2026-12-13', 'Cashback', 100, { origem: 'captura' }),
  'transactions/salario1': lancamento('2027-01-08', 'Salário', 400000, { categoria: 'salario' }),
  'transactions/salario2': lancamento('2027-02-05', 'Salário', 500000, { categoria: 'salario' }),
  'transactions/salario3': lancamento('2027-03-05', 'Salário', 500000, { categoria: 'salario' }),
  'transactions/aluguel1': lancamento('2027-01-15', 'Aluguel', -150000, { categoria: 'aluguel' }),
  'transactions/aluguel2': lancamento('2027-02-15', 'Aluguel', -150000, { categoria: 'aluguel' }),
  'transactions/aluguel3': lancamento('2027-03-15', 'Aluguel', -150000, { categoria: 'aluguel', status: 'previsto' }),
  'transactions/reparo': lancamento('2027-03-08', 'Reparo', -20000, { categoria: 'moradia' }),
  'transactions/dentista': lancamento('2027-01-12', 'Dentista', -30000, { categoria: 'saude' }),
  'transactions/aporte': lancamento('2027-03-06', 'Aporte', -70000, { natureza: 'transferencia', contraConta: 'reserva' }),
  // As compras do ciclo somam R$ 100,00, da loja.
  'transactions/fatura-azul-2027-02': lancamento('2027-02-28', 'Fatura Azul', -12500, { natureza: 'fatura', cartao: 'azul' }),
  'purchases/loja': compra('2027-02-10', 'Loja', -30000, { parcelas: 3, origem: 'manual' }),
  'purchases/farmacia': farmacia,
  'purchases/devolvida': compra('2027-03-03', 'Devolvida', -99900, { estornadaEm: '2027-03-04' }),
};

test.beforeEach(async ({ context }) => {
  await context.clock.setFixedTime(new Date('2027-03-10T12:00:00Z'));
  const ana = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [ana] });
  await Promise.all(Object.entries(DOCUMENTOS).map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

const menu = (page: Page, tela: string) => page.getByRole('navigation', { name: 'Telas' }).getByRole('button', { name: tela });
const seta = (page: Page, nome: 'Mês anterior' | 'Próximo mês') => page.getByRole('button', { name: nome });
const titulo = (page: Page, mes: string) => page.getByRole('heading', { level: 2, name: mesPorExtenso(mes) });
const fechamento = (page: Page) => page.getByRole('table', { name: 'Como o mês fecha' }).getByRole('row');
/** Uma linha do quadro do fechamento: o nome, o realizado, o confirmado e o projetado. */
const fecha = (nome: string, realizado: number, confirmado = realizado, projetado = confirmado) =>
  nome + [realizado, confirmado, projetado].map(reais).join('');
const totais = (page: Page) => page.getByRole('group', { name: 'Totais' }).getByRole('button');
const grupos = (page: Page, lado: 'Despesas' | 'Receitas') => page.getByRole('list', { name: `${lado} por categoria` }).getByRole('button');
const grupo = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}\\s?-?R\\$`) });
const meses = (page: Page) => painel(page).getByRole('list', { name: 'Mês a mês' }).getByRole('listitem');
const itens = (page: Page, parte: string) => painel(page).getByRole('group', { name: parte }).getByRole('listitem');
/** O tamanho de cada barra da lista, em relação ao da maior. */
const barras = (lista: Locator) =>
  lista.locator('.medida > span').evaluateAll((bs) => {
    const larguras = bs.map((b) => b.getBoundingClientRect().width);
    return larguras.map((l) => l / Math.max(...larguras));
  });
const linha = (nome: string, valor: number, media: number) => `${nome}${reais(valor)}média ${reais(media)}`;

async function abrirRelatorios(page: Page) {
  await entrar(page, 'Ana');
  await menu(page, 'Relatórios').click();
  await expect(totais(page)).toHaveCount(3);
}

test('o mês tem os totais e uma linha por categoria, da maior para a menor, com a média', async ({ page }) => {
  await abrirRelatorios(page);
  await expect(titulo(page, '2027-03')).toBeVisible();
  // Aluguel 1.500, reparo 200 e a fatura de março, com a farmácia, 80, e a 2ª parcela da loja. O aporte e a devolvida ficam fora.
  await expect(totais(page)).toHaveText([
    `ReceitasQuanto ganhamos neste mês?${reais(500000)}média ${reais(450000)}`,
    `DespesasQuanto gastamos neste mês?${reais(20000)}projetado ${reais(188000)}média ${reais(171250)}`,
    `ResultadoQuanto ganhamos a mais do que gastamos neste mês?${reais(480000)}projetado ${reais(312000)}média ${reais(278750)}`,
  ]);
  await expect(page.getByText('A média é de 2 meses: de janeiro de 2027 a fevereiro de 2027.')).toBeVisible();
  await expect(grupos(page, 'Despesas')).toHaveText([
    linha('Moradia', 170000, 150000),
    linha('Sem categoria', 18000, 5000),
    linha('Saúde', 0, 15000),
    linha('Fatura sem compra lançada', 0, 1250),
  ]);
  await expect(grupos(page, 'Receitas')).toHaveText([linha('Salário', 500000, 450000), linha('Sem categoria', 0, 0)]);
});

test('o mês fecha do saldo inicial ao final, e o previsto confirmado passa para o confirmado', async ({ page }) => {
  await abrirRelatorios(page);
  // Conferido em 1.000, mais o salário, menos o reparo e o aporte: 5.100. O aluguel e a fatura, de 180, podem mudar.
  await expect(fechamento(page)).toHaveText([
    'RealizadoConfirmadoProjetado',
    fecha('Saldo inicial', 100000),
    fecha('Receitas', 500000),
    fecha('Despesas', -20000, -20000, -188000),
    fecha('Transferências', -70000),
    fecha('Saldo final', 510000, 510000, 342000),
  ]);
  // Só o realizado é saldo real, em verde. O resultado também é projeção, até o mês encerrar.
  await expect(fechamento(page).last().getByRole('cell')).toHaveClass(['entra', 'noAzul', 'noAzul']);
  await expect(totais(page).last().locator('strong')).toHaveClass('noAzul');
  await expect(page.getByText('o saldo inicial é calculado pelos lançamentos')).toBeVisible();
  await gravar(`${CASA}/transactions/aluguel3`, { ...DOCUMENTOS['transactions/aluguel3'], valorConfirmado: true });
  await expect(fechamento(page).last()).toHaveText(fecha('Saldo final', 510000, 360000, 342000));
  await expect(page.getByText('O saldo inicial muda de uma coluna para outra')).toHaveCount(0);
  // Falta só a fatura.
  await expect(totais(page).nth(1)).toHaveText(`DespesasQuanto gastamos neste mês?${reais(170000)}projetado ${reais(188000)}média ${reais(171250)}`);
  await seta(page, 'Mês anterior').click();
  await expect(page.getByText('Sem conferência até o fim deste mês, não há saldo.')).toBeVisible();
  await expect(fechamento(page)).toHaveCount(0);
  await expect(totais(page).last().locator('strong')).toHaveClass('entra');
  // O mês seguinte parte do saldo final deste.
  for (let i = 0; i < 2; i++) await seta(page, 'Próximo mês').click();
  await expect(fechamento(page).nth(1)).toHaveText(fecha('Saldo inicial', 510000, 360000, 342000));
  await expect(page.getByText('O saldo inicial muda de uma coluna para outra')).toBeVisible();
  await expect(page.getByText('o saldo inicial é calculado pelos lançamentos')).toHaveCount(0);
});

test('cada valor do quadro se abre na lista que o forma, com as compras dentro da fatura delas', async ({ page }, info) => {
  await gravar(`${CASA}/anchors/conta-corrente-2027-03-09`, { conta: 'corrente', data: '2027-03-09', valorCentavos: 480000 });
  await gravar(`${CASA}/accounts/reserva`, { nome: 'Reserva', tipo: 'investimento', titular: 'ana', fluxoDeCaixa: false, arquivada: false });
  await abrirRelatorios(page);
  const valor = (nome: string, coluna: string) => page.getByRole('button', { name: new RegExp(`^${nome}, ${coluna}: `) });
  const abrirValor = async (nome: string, coluna: string, centavos: number) => {
    await valor(nome, coluna).click();
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(`${nome} · ${coluna}`);
    await expect(painel(page)).toContainText(`março de 2027${reais(centavos)}`);
  };
  const fecharValor = async () => {
    await botao(page, 'Fechar').click();
    await expect(paineis(page)).toHaveCount(0);
    await passarOToqueDuplo(page);
  };
  const aluguel = `Aluguel15/03/2027 · previsto · pode mudar · Moradia › Aluguel · Banco da Ana${reais(-150000)}`;
  const reparo = `Reparo08/03/2027 · Moradia · Banco da Ana${reais(-20000)}`;

  await abrirValor('Despesas', 'Realizado', -20000);
  await expect(itens(page, 'Lançamentos')).toHaveText([reparo]);
  await fecharValor();
  await abrirValor('Despesas', 'Projetado', -188000);
  await expect(itens(page, 'Lançamentos')).toHaveText([reparo, aluguel]);
  const daFatura = painel(page).getByRole('group', { name: 'Fatura Azul' });
  await expect(daFatura).toContainText(`Fatura Azul${reais(-18000)}prevista para 29/03/2027 · pode mudar`);
  await expect(itens(page, 'Fatura Azul')).toHaveText([
    `Loja 2/310/02/2027 · pode mudar${reais(-10000)}`,
    `Farmácia02/03/2027 · pode mudar · push${reais(-8000)}`,
  ]);
  for (const largura of [1050, 320]) {
    await page.setViewportSize({ width: largura, height: 740 });
    expect(await cabeNoPainel(page)).toBe(true);
    await page.screenshot({ path: info.outputPath(`lista-${largura}.png`) });
  }
  // O que se muda no formulário muda a lista, que continua aberta embaixo dele.
  await itens(page, 'Lançamentos').filter({ hasText: 'Aluguel' }).getByRole('button').click();
  await expect(paineis(page)).toHaveCount(2);
  await gravar(`${CASA}/transactions/aluguel3`, { ...DOCUMENTOS['transactions/aluguel3'], valorCentavos: -160000 });
  await page.keyboard.press('Escape');
  await expect(painel(page)).toContainText(`março de 2027${reais(-198000)}`);
  await page.setViewportSize({ width: 1050, height: 740 });
  await fecharValor();

  await abrirValor('Transferências', 'Confirmado', -70000);
  await expect(itens(page, 'Lançamentos')).toHaveText([`Aporte06/03/2027 · Banco da Ana → Reserva${reais(-70000)}`]);
  await fecharValor();
  await abrirValor('Sem lançamento', 'Realizado', -30000);
  await expect(itens(page, 'Lançamentos')).toHaveText([`Conferência de 09/03/2027diferença entre a conferência e os lançamentos${reais(-30000)}`]);
  await expect(itens(page, 'Lançamentos').getByRole('button')).toHaveCount(0);
  await gravar(`${CASA}/transactions/faltava`, lancamento('2027-03-07', 'Faltava', -30000));
  await expect(painel(page)).toContainText('Nada aqui neste mês.');
  await fecharValor();
  // O saldo não é uma lista, e o valor sem nada não se abre.
  await expect(page.getByRole('button', { name: /^Saldo/ })).toHaveCount(0);
  for (let i = 0; i < 2; i++) await seta(page, 'Próximo mês').click();
  await expect(fechamento(page).nth(2)).toHaveText(fecha('Receitas', 0));
  await expect(valor('Receitas', 'Projetado')).toHaveCount(0);
});

test('as três colunas do fechamento cabem em qualquer largura, e uma embaixo da outra cada valor diz a coluna dele', async ({ page }, info) => {
  await gravar(`${CASA}/anchors/conta-corrente-2027-03-01`, { conta: 'corrente', data: '2027-03-01', valorCentavos: -9988877 });
  await abrirRelatorios(page);
  const quadro = page.locator('.quadro', { has: page.getByRole('table', { name: 'Como o mês fecha' }) });
  const semRolar = () => quadro.evaluate((q) => q.scrollWidth <= q.clientWidth);
  const valores = fechamento(page).last().getByRole('cell');
  // Volta à forma larga quando a janela cresce de novo.
  for (const [largura, forma] of [[1050, 'aoLado'], [500, 'emCima'], [320, 'empilhado'], [500, 'emCima'], [1050, 'aoLado']] as const) {
    await page.setViewportSize({ width: largura, height: 740 });
    await expect(quadro).toHaveAttribute('data-forma', forma);
    await quadro.screenshot({ path: info.outputPath(`fechamento-${largura}.png`) });
    expect(await semRolar(), `sem rolar em ${largura} px`).toBe(true);
    const alturas = await valores.evaluateAll((tds) => tds.map((td) => Math.round(td.getBoundingClientRect().top)));
    expect(new Set(alturas).size).toBe(forma === 'empilhado' ? 3 : 1);
    // A célula vazia do canto mantém cada título sobre a coluna dele no leitor de tela.
    if (forma !== 'empilhado') await expect(fechamento(page).first().getByRole('cell')).toHaveCount(1);
    const rotulos = await valores.evaluateAll((tds) => tds.map((td) => getComputedStyle(td, '::before').content));
    expect(rotulos).toEqual(forma === 'empilhado' ? ['"Realizado"', '"Confirmado"', '"Projetado"'] : ['none', 'none', 'none']);
  }
  // O valor que muda também muda a forma, com a janela do mesmo tamanho.
  await page.setViewportSize({ width: 500, height: 740 });
  await expect(quadro).toHaveAttribute('data-forma', 'emCima');
  await gravar(`${CASA}/anchors/conta-corrente-2027-03-01`, { conta: 'corrente', data: '2027-03-01', valorCentavos: -998887766554 });
  await expect(quadro).toHaveAttribute('data-forma', 'empilhado');
});

test('o que a conferência acha e ninguém lançou tem a linha dele, fora do resultado, até ser lançado', async ({ page }, info) => {
  // Até o dia 9, os lançamentos dão 5.100: faltam 300 no banco.
  await gravar(`${CASA}/anchors/conta-corrente-2027-03-09`, { conta: 'corrente', data: '2027-03-09', valorCentavos: 480000 });
  await abrirRelatorios(page);
  const daDiferenca = fechamento(page).filter({ hasText: 'Sem lançamento' });
  await expect(daDiferenca).toHaveText(fecha('Sem lançamento', -30000));
  await expect(fechamento(page).last()).toHaveText(fecha('Saldo final', 480000, 480000, 312000));
  await expect(totais(page).nth(2)).toContainText(reais(312000));
  await expect(page.getByText('Ela fica fora do resultado e diminui quando se lança o que falta')).toBeVisible();

  await menu(page, 'Fluxo de caixa').click();
  const noFluxo = page.getByRole('table').getByRole('row').filter({ hasText: 'Sem lançamento' });
  await expect(noFluxo).toContainText('diferença entre a conferência e os lançamentos');
  await expect(noFluxo.getByRole('cell').nth(2)).toHaveText(reais(-30000));
  await expect(noFluxo.getByRole('cell').nth(3)).toHaveText(reais(480000));
  await expect(noFluxo.getByRole('button')).toHaveCount(0);
  for (const largura of [1050, 360]) {
    await page.setViewportSize({ width: largura, height: 740 });
    expect(await cabe(page)).toBe(true);
    await page.screenshot({ path: info.outputPath(`diferenca-${largura}.png`), fullPage: true });
  }

  await gravar(`${CASA}/transactions/faltava`, lancamento('2027-03-07', 'Faltava', -30000));
  await expect(noFluxo).toHaveCount(0);
  await menu(page, 'Relatórios').click();
  await expect(fechamento(page).last()).toHaveText(fecha('Saldo final', 480000, 480000, 312000));
  await expect(daDiferenca).toHaveCount(0);
  await expect(totais(page).nth(2)).toContainText(reais(282000));
});

test('a categoria se abre no mês a mês, nas subcategorias e nos lançamentos delas', async ({ page }) => {
  await abrirRelatorios(page);
  await grupo(page, 'Moradia').click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Moradia');
  await expect(meses(page)).toHaveText([
    `março de 2027${reais(170000)}`,
    `fevereiro de 2027${reais(150000)}`,
    `janeiro de 2027${reais(150000)}`,
    ...mesesDe('2026-03', '2026-12').reverse().map((mes) => mesPorExtenso(mes) + reais(0)),
  ]);
  await expect(painel(page)).toContainText(`Em março de 2027, ${reais(150000)} ainda pode mudar.`);
  await expect(painel(page).getByRole('group', { name: 'Aluguel' })).toContainText(`Aluguel${reais(150000)}média ${reais(150000)}`);
  await expect(itens(page, 'Aluguel')).toHaveText([`Aluguel15/03/2027 · previsto · pode mudar · Banco da Ana${reais(150000)}`]);
  await expect(itens(page, 'Sem subcategoria')).toHaveText([`Reparo08/03/2027 · Banco da Ana${reais(20000)}`]);
  await botao(page, 'Fechar').click();
  await expect(paineis(page)).toHaveCount(0);

  // Em fevereiro, a diferença da fatura, que não se abre.
  await passarOToqueDuplo(page);
  await seta(page, 'Mês anterior').click();
  await grupo(page, 'Fatura sem compra lançada').click();
  await expect(painel(page)).toContainText('tarifa, juros ou compra que faltou lançar');
  await expect(itens(page, 'Lançamentos')).toHaveText([
    `Fatura Azul28/02/2027 · o banco cobrou ${reais(12500)}, e as compras somam ${reais(10000)}${reais(2500)}`,
  ]);
  await expect(itens(page, 'Lançamentos').getByRole('button')).toHaveCount(0);
  await itens(page, 'Lançamentos').click();
  await expect(paineis(page)).toHaveCount(1);
});

test('a categoria com receita e despesa tem o saldo do mês e o dos 12 meses, que se abre por dentro', async ({ page }) => {
  await gravar(`${CASA}/categories/plano`, { nome: 'Plano', mae: 'saude', arquivada: false });
  await gravar(`${CASA}/transactions/reembolso`, lancamento('2027-03-09', 'Reembolso', 12000, { categoria: 'plano' }));
  await gravar(`${CASA}/purchases/farmacia`, { ...farmacia, categoria: 'saude' });
  await abrirRelatorios(page);
  const saldos = page.getByRole('list', { name: 'Saldo por categoria' }).getByRole('button');
  await expect(page.getByText('O que deu lucro e o que deu prejuízo?')).toBeVisible();
  // Em março, 120 de reembolso menos 80 da farmácia, que conta com a fatura do dia 28. Em janeiro, os 300 do dentista.
  await expect(saldos).toHaveText([`Saúde${reais(4000)}12 meses ${reais(-26000)}`]);
  await expect(saldos.getByText(reais(4000))).toHaveClass(/noAzul/);
  await expect(saldos.getByText(reais(-26000))).toHaveClass(/noLaranja/);

  await saldos.click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Saúde · Saldo');
  await expect(meses(page)).toHaveText([
    `março de 2027${reais(4000)}`,
    `fevereiro de 2027${reais(0)}`,
    `janeiro de 2027${reais(-30000)}`,
    ...mesesDe('2026-04', '2026-12').reverse().map((mes) => mesPorExtenso(mes) + reais(0)),
  ]);
  await expect(painel(page).getByRole('list', { name: 'Mês a mês' }).getByText(reais(-30000))).toHaveClass(/negativo/);
  await expect(painel(page)).toContainText(`12 meses ${reais(-26000)}`);
  const parte = (nome: string) => painel(page).getByRole('group', { name: nome });
  await expect(parte('Plano')).toContainText(`Plano${reais(12000)}12 meses ${reais(12000)}`);
  await expect(itens(page, 'Plano')).toHaveText([`Reembolso09/03/2027 · Banco da Ana${reais(12000)}`]);
  await expect(parte('Sem subcategoria')).toContainText(`Sem subcategoria${reais(-8000)}12 meses ${reais(-38000)}`);
  await expect(itens(page, 'Sem subcategoria')).toHaveText([new RegExp(`^Farmácia02/03/2027 .*${reais(-8000).replace('$', '\\$')}$`)]);

  // O lançamento se abre ali, e sem a receita a categoria deixa de ter os dois lados.
  await itens(page, 'Plano').getByRole('button').click();
  await expect(paineis(page)).toHaveCount(2);
  await preencher(page, { Categoria: 'Salário' });
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(1);
  await expect(painel(page)).toContainText('Esta categoria não tem mais receita e despesa nos 12 meses.');
  await passarOToqueDuplo(page);
  await botao(page, 'Fechar').click();
  await expect(paineis(page)).toHaveCount(0);
  await expect(page.getByText('Saldo por categoria')).toHaveCount(0);
});

test('cada total se abre mês a mês', async ({ page }) => {
  await abrirRelatorios(page);
  const primeiros = { Receitas: [500000, 500000, 400000], Despesas: [188000, 162500, 180000], Resultado: [312000, 337500, 220000] };
  for (const [nome, valores] of Object.entries(primeiros)) {
    await totais(page).filter({ hasText: nome }).click();
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(nome);
    await expect(meses(page)).toHaveCount(13);
    for (const [i, valor] of valores.entries()) await expect(meses(page).nth(i)).toContainText(reais(valor));
    await page.keyboard.press('Escape');
    await expect(paineis(page)).toHaveCount(0);
  }
  await totais(page).first().click();
  // O primeiro mês da casa começou no meio.
  await expect(meses(page).nth(3)).toHaveText(`dezembro de 2026fora da média${reais(100)}`);
});

test('a parcela conta no mês em que a fatura dela é paga, e o mês sem nada diz isso', async ({ page }) => {
  await abrirRelatorios(page);
  await seta(page, 'Próximo mês').click();
  await expect(totais(page).nth(1)).toHaveText(`DespesasQuanto gastamos neste mês?${reais(0)}projetado ${reais(10000)}média ${reais(171250)}`);
  await grupo(page, 'Sem categoria').first().click();
  await expect(itens(page, 'Lançamentos')).toHaveText([`Loja 3/310/02/2027 · pode mudar · fatura Azul de 28/04${reais(10000)}`]);
  await botao(page, 'Fechar').click();
  await passarOToqueDuplo(page);
  for (let i = 0; i < 9; i++) await seta(page, 'Próximo mês').click();
  await expect(titulo(page, '2028-01')).toBeVisible();
  // A média é a mesma em todo mês à frente, e a categoria continua na lista por ela.
  await expect(totais(page).nth(1)).toHaveText(`DespesasQuanto gastamos neste mês?${reais(0)}média ${reais(171250)}`);
  await expect(grupos(page, 'Receitas')).toHaveText([linha('Salário', 0, 450000)]);
  for (let i = 0; i < 14; i++) await seta(page, 'Mês anterior').click();
  await expect(titulo(page, '2026-11')).toBeVisible();
  await expect(page.getByText('Nenhuma despesa neste mês nem nos 12 anteriores.')).toBeVisible();
  await expect(page.getByText('Nenhuma receita neste mês nem nos 12 anteriores.')).toBeVisible();
});

test('a compra feita depois do fechamento conta no mês seguinte, e a estimativa das faturas tem a linha dela', async ({ page }) => {
  // Com a farmácia, são 170 em 17 dias: 10 por dia nos 9 que faltam para fechar.
  await gravar(`${CASA}/purchases/padaria`, compra('2027-02-22', 'Padaria', -9000));
  await abrirRelatorios(page);
  await expect(totais(page).nth(1)).toHaveText(`DespesasQuanto gastamos neste mês?${reais(20000)}projetado ${reais(206000)}média ${reais(171250)}`);
  await expect(page.getByText('A compra no cartão conta no mês em que a fatura dela é paga.')).toBeVisible();
  await expect(grupos(page, 'Despesas').filter({ hasText: 'Estimativa' })).toHaveText(linha('Estimativa das faturas abertas', 9000, 0));
  await grupo(page, 'Estimativa das faturas abertas').click();
  await expect(painel(page)).toContainText('pela média por dia de cada cartão');
  await expect(itens(page, 'Lançamentos')).toHaveText([`Fatura Azul29/03/2027 · pode mudar · ${reais(1000)} por dia em 9 dias${reais(9000)}`]);
  await expect(itens(page, 'Lançamentos').getByRole('button')).toHaveCount(0);
  await botao(page, 'Fechar').click();
  await passarOToqueDuplo(page);
  await seta(page, 'Mês anterior').click();
  await expect(totais(page).nth(1)).toContainText(reais(162500));
  for (let i = 0; i < 2; i++) await seta(page, 'Próximo mês').click();
  await expect(totais(page).nth(1)).toContainText(reais(41000));
});

test('a compra ganha a categoria ali mesmo, e o valor muda de linha', async ({ page }) => {
  await abrirRelatorios(page);
  await grupo(page, 'Sem categoria').first().click();
  await expect(itens(page, 'Lançamentos')).toHaveText([
    `Loja 2/310/02/2027 · pode mudar · fatura Azul de 29/03${reais(10000)}`,
    `Farmácia02/03/2027 · pode mudar · push · fatura Azul de 29/03${reais(8000)}`,
  ]);
  // O clique vale em qualquer lugar da linha.
  await itens(page, 'Lançamentos').filter({ hasText: 'Farmácia' }).getByText(reais(8000)).click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Farmácia');
  await preencher(page, { Categoria: 'saude' });
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(1);
  await expect(itens(page, 'Lançamentos')).toHaveText([/^Loja 2\/3/]);
  await expect(meses(page).first()).toContainText(reais(10000));
  // Só a categoria mudou no documento.
  expect((await lerColecao(`${CASA}/purchases`)).farmacia).toEqual({ ...farmacia, categoria: 'saude' });
  await page.goBack();
  await expect(paineis(page)).toHaveCount(0);
  await expect(grupos(page, 'Despesas').filter({ hasText: 'Saúde' })).toHaveText(linha('Saúde', 8000, 15000));
  await expect(totais(page).nth(1)).toContainText(reais(188000));
});

test('a categoria nova se cadastra no formulário da compra, e a linha dela aparece no relatório', async ({ page }) => {
  await abrirRelatorios(page);
  await grupo(page, 'Sem categoria').first().click();
  await itens(page, 'Lançamentos').filter({ hasText: 'Farmácia' }).getByText(reais(8000)).click();
  await botao(page, 'Nova categoria').click();
  await expect(paineis(page)).toHaveCount(3);
  await preencher(page, { Nome: 'Remédios', 'Dentro de': 'Saúde' });
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(2);
  await expect(painel(page).getByLabel('Categoria', { exact: true }).locator('option:checked')).toHaveText('Saúde › Remédios');
  await passarOToqueDuplo(page);
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(1);
  const nova = Object.entries(await lerColecao(`${CASA}/categories`)).find(([, c]) => c.nome === 'Remédios');
  expect(nova?.[1]).toEqual({ nome: 'Remédios', mae: 'saude', arquivada: false });
  expect((await lerColecao(`${CASA}/purchases`)).farmacia).toEqual({ ...farmacia, categoria: nova?.[0] });
  await page.goBack();
  await expect(grupos(page, 'Despesas').filter({ hasText: 'Saúde' })).toHaveText(linha('Saúde', 8000, 15000));
});

test('o lançamento apagado sai da soma, e o Desfazer o devolve', async ({ page }) => {
  await abrirRelatorios(page);
  await grupo(page, 'Moradia').click();
  await painel(page).getByRole('button', { name: 'Reparo' }).click();
  await botao(page, 'Apagar').click();
  await expect(paineis(page)).toHaveCount(1);
  await expect(barra(page)).toContainText('Lançamento apagado.');
  await expect(meses(page).first()).toContainText(reais(150000));
  await expect(painel(page).getByRole('group', { name: 'Sem subcategoria' })).toHaveCount(0);
  await desfazer(page);
  await expect(itens(page, 'Sem subcategoria')).toHaveText([/^Reparo/]);
  expect((await lerColecao(`${CASA}/transactions`)).reparo).toEqual(DOCUMENTOS['transactions/reparo']);
});

test('o que muda em outro aparelho aparece com o painel aberto, até ele ficar vazio', async ({ page }) => {
  await abrirRelatorios(page);
  await grupo(page, 'Saúde').click();
  await expect(painel(page)).toContainText('Nada neste mês.');
  await gravar(`${CASA}/transactions/consulta`, lancamento('2027-03-09', 'Consulta', -25000, { categoria: 'saude' }));
  await expect(itens(page, 'Lançamentos')).toHaveText([/^Consulta/]);
  await expect(meses(page).first()).toContainText(reais(25000));
  await apagar(`${CASA}/transactions/consulta`);
  await apagar(`${CASA}/transactions/dentista`);
  await expect(painel(page)).toContainText('Nada aqui neste mês nem nos 12 anteriores.');
  await botao(page, 'Fechar').click();
  await expect(grupos(page, 'Despesas').filter({ hasText: 'Saúde' })).toHaveCount(0);
});

test('o mês é o mesmo do fluxo de caixa, e o menu, o Voltar e o recarregar valem', async ({ page }) => {
  await entrar(page, 'Ana');
  const nomes = ['Fluxo de caixa', 'Relatórios', 'Patrimônio', 'Recorrências', 'Cadastros'];
  await expect(page.getByRole('navigation', { name: 'Telas' }).getByRole('button')).toHaveText(nomes);
  await seta(page, 'Mês anterior').click();
  await menu(page, 'Relatórios').click();
  await expect(menu(page, 'Relatórios')).toHaveAttribute('aria-current', 'page');
  await expect(titulo(page, '2027-02')).toBeVisible();
  await seta(page, 'Mês anterior').click();
  await grupo(page, 'Moradia').click();
  await painel(page).getByRole('button', { name: 'Aluguel' }).click();
  await expect(paineis(page)).toHaveCount(2);
  await page.goBack();
  await expect(paineis(page)).toHaveCount(1);
  await page.goBack();
  await expect(paineis(page)).toHaveCount(0);
  await page.goBack();
  await expect(menu(page, 'Fluxo de caixa')).toHaveAttribute('aria-current', 'page');
  await expect(titulo(page, '2027-01')).toBeVisible();

  await menu(page, 'Relatórios').click();
  await grupo(page, 'Moradia').click();
  await page.reload();
  await expect(menu(page, 'Relatórios')).toHaveAttribute('aria-current', 'page');
  await expect(totais(page)).toHaveCount(3);
  await expect(paineis(page)).toHaveCount(0);
  expect(page.url()).toBe('http://127.0.0.1:5000/');
});

test('sem internet, os números ficam com o aviso, e a categoria não se perde numa fila', async ({ page, context }) => {
  await abrirRelatorios(page);
  await grupo(page, 'Sem categoria').first().click();
  await painel(page).getByRole('button', { name: 'Farmácia' }).click();
  await preencher(page, { Categoria: 'saude' });
  await context.setOffline(true);
  await botao(page, 'Salvar').click();
  await expect(painel(page).getByRole('alert')).not.toBeEmpty({ timeout: 20_000 });
  await expect(page.getByText('Sem conexão. Estes relatórios são de antes de ela cair.')).toBeAttached({ timeout: 20_000 });
  await expect(totais(page).nth(1)).toContainText(reais(188000));
  await context.setOffline(false);
  await expect(page.getByText('Sem conexão. Estes relatórios são de antes de ela cair.')).toHaveCount(0, { timeout: 20_000 });
  expect((await lerColecao(`${CASA}/purchases`)).farmacia).toEqual(farmacia);
});

for (const largura of [1280, 1050, 1049, 800, 600, 360]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`os relatórios e os painéis cabem em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
      const comprido = 'Categoria de nome comprido, com SessentaLetrasSemEspaçoNenhumNoMeioDelasTodas';
      await gravar(`${CASA}/categories/comprida`, { nome: comprido, arquivada: false });
      await gravar(`${CASA}/categories/sub`, { nome: `Sub${comprido}`, mae: 'comprida', arquivada: false });
      await gravar(`${CASA}/transactions/caro`, lancamento('2027-03-09', comprido, -123456789, { categoria: 'sub' }));
      await gravar(`${CASA}/transactions/caro2`, lancamento('2027-02-09', comprido, -98765432, { categoria: 'sub' }));
      // Com os dois lados, para o saldo por categoria.
      await gravar(`${CASA}/categories/dosDois`, { nome: `Saldo de ${comprido}`, arquivada: false });
      await gravar(`${CASA}/transactions/ganho`, lancamento('2027-03-09', comprido, 98765432, { categoria: 'dosDois' }));
      await gravar(`${CASA}/transactions/gasto`, lancamento('2027-02-09', comprido, -87654321, { categoria: 'dosDois' }));
      const foto = (nome: string, fullPage: boolean) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`), fullPage });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await abrirRelatorios(page);
      await expect(grupo(page, comprido)).toBeVisible();
      expect(await cabe(page)).toBe(true);
      // O quadro esconde o que passa dele, e a coluna cortada não apareceria na conta da página.
      expect(await page.locator('.quadro').evaluateAll((qs) => qs.every((q) => q.scrollWidth <= q.clientWidth))).toBe(true);
      expect(await totais(page).evaluateAll((ts) => ts.every((t) => t.scrollWidth <= t.clientWidth))).toBe(true);
      await foto('relatorio', true);
      // A barra cheia tem o mesmo tamanho em todas as linhas, seja qual for o texto ao lado.
      const trilhos = await page.locator('.linhas .medida').evaluateAll((ms) => ms.map((m) => Math.round(m.getBoundingClientRect().width)));
      expect(new Set(trilhos.slice(0, 5)).size).toBe(1);
      expect(trilhos[0]).toBeGreaterThan(50);
      for (const nome of [comprido, 'Moradia']) {
        await grupo(page, nome).click();
        expect(await cabeNoPainel(page)).toBe(true);
        const [, fevereiro, janeiro] = await barras(painel(page).getByRole('list', { name: 'Mês a mês' }));
        expect(fevereiro).toBeCloseTo(nome === comprido ? 98765432 / 123456789 : 150000 / 170000, 2);
        expect(janeiro).toBeCloseTo(nome === comprido ? 0 : 150000 / 170000, 2);
        await foto(nome === comprido ? 'comprida' : 'moradia', false);
        await page.keyboard.press('Escape');
        await expect(paineis(page)).toHaveCount(0);
      }
      await totais(page).last().click();
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('resultado', false);
      await page.keyboard.press('Escape');
      await expect(paineis(page)).toHaveCount(0);
      await page.getByRole('list', { name: 'Saldo por categoria' }).getByRole('button').click();
      await expect(painel(page).getByRole('group', { name: 'Lançamentos' })).toContainText(reais(98765432));
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('saldo', false);
    });
  }
}
