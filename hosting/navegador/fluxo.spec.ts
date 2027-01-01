import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { mesCurto, mesPorExtenso, reais } from '../src/telas/formatos.ts';
import { apagar, criarContaGoogle, gravar, lerColecao } from './emuladores.ts';
import { cabe, entrar, test } from './pagina.ts';

/*
 * A tela do fluxo de caixa sobre a casa de `casos/casa-inteira.json`, que tem tudo junto e o resultado
 * esperado, o mesmo que o app e as regras da página conferem. Aqui se confere que a tela o mostra.
 */

type Json = Record<string, string | number | boolean>;
type Fluxo = {
  mes: string;
  conta?: string;
  anterior: number;
  calculado?: boolean;
  linhas: [string, number, number, string][];
  final: number;
  /** De onde o saldo passa a ser projeção: o anterior ou uma das linhas. */
  projecaoDesde?: string;
};
const { casa, casos } = JSON.parse(readFileSync('../casos/casa-inteira.json', 'utf8')) as {
  casa: { hoje: string } & Record<'contas' | 'cartoes' | 'ancoras' | 'compras', Json[]>;
  casos: { lancamentos: Json[]; esperado: { fluxo: Fluxo[]; conferencia: { contas: [string, number, string][]; total: number } } }[];
};
const [{ lancamentos, esperado }] = casos;

const CASA = 'households/casa1';
const NOMES: Record<string, string> = { corrente: 'Banco da Ana', carteira: 'Carteira', reserva: 'Reserva' };
const lancamento = (l: Json) => ({
  descricao: l.id,
  natureza: (l.valorCentavos as number) > 0 ? 'receita' : 'despesa',
  origem: 'manual',
  ...l,
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${casa.hoje}T09:00:00`));
  const ana = await criarContaGoogle('Ana');
  const semId = ({ id: _, ...campos }: Json) => campos;
  const documentos: [string, Json][] = [
    ...casa.contas.map((c): [string, Json] => [
      `accounts/${c.id}`,
      { ...semId(c), nome: NOMES[c.id as string], titular: 'p1', arquivada: false, fluxoDeCaixa: c.tipo === 'caixa' },
    ]),
    ...casa.cartoes.map((c): [string, Json] => [`cards/${c.id}`, { ...semId(c), titular: 'p1', arquivada: false }]),
    ...casa.ancoras.map((a): [string, Json] => [`anchors/${a.conta ? `conta-${a.conta}` : 'caixa'}-${a.data}`, a]),
    ...casa.compras.map((c): [string, Json] => [
      `purchases/${c.id}`,
      { descricao: `Loja ${c.id}`, parcelas: 1, origem: 'manual', ...semId(c) },
    ]),
    ...lancamentos.map((l): [string, Json] => [`transactions/${l.id}`, semId(lancamento(l))]),
  ];
  await gravar(CASA, { memberIds: [ana] });
  await Promise.all(documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

const contas = (page: Page) => page.getByRole('group', { name: 'Contas' }).getByRole('button');
const aPagar = (page: Page) => page.getByRole('group', { name: 'Faturas a pagar' }).getByRole('button');
const linhas = (page: Page) => page.getByRole('table').getByRole('row').filter({ has: page.getByRole('cell') });
const painel = (page: Page) => page.getByRole('dialog');

async function abrirOMes(page: Page, mes: string) {
  const titulo = page.getByRole('heading', { level: 2, name: mesPorExtenso(mes) });
  while (!(await titulo.isVisible())) await page.getByRole('button', { name: 'Próximo mês' }).click();
}

/** A cor do saldo: verde ou vermelho no real, e azul ou laranja na projeção. */
const corDe = (centavos: number, projecao: boolean) =>
  centavos === 0 ? /^$/ : new RegExp(`^${projecao ? (centavos > 0 ? 'noAzul' : 'noLaranja') : centavos > 0 ? 'entra' : 'negativo'}$`);

/** Confere cada linha da tabela: a descrição, a situação, o valor e o saldo, com a cor dele. */
async function conferirOFluxo(page: Page, { mes, anterior, calculado, linhas: esperadas, projecaoDesde }: Fluxo) {
  const situacoes: Record<string, string> = {
    aReceber: 'a receber',
    recebido: 'recebido',
    aPagar: 'a pagar',
    pago: 'pago',
    entreContas: 'entre contas',
  };
  await expect(linhas(page)).toHaveCount(esperadas.length + 1);
  const nota = calculado ? 'calculado pelos lançamentos, sem conferência antes deste mês' : '';
  await expect(linhas(page).first()).toHaveText(`Saldo anterior${nota}${reais(anterior)}`);
  // O fim de um mês que ainda não acabou é projeção mesmo sem previsto dentro.
  let projecao = projecaoDesde === 'anterior' || mes > casa.hoje.slice(0, 7);
  await expect(linhas(page).first().getByText(reais(anterior))).toHaveClass(corDe(anterior, projecao));
  for (const [i, [id, valor, saldo, coluna]] of esperadas.entries()) {
    const linha = linhas(page).nth(i + 1);
    const nome = id.startsWith('fatura-azul') ? 'Fatura Azul' : id.startsWith('fatura-verde') ? 'Fatura Verde' : id;
    await expect(linha.getByRole('cell').nth(1)).toContainText(nome);
    await expect(linha.getByRole('cell').nth(4)).toHaveText(situacoes[coluna]);
    await expect(linha.getByRole('cell').nth(5)).toHaveText(reais(valor));
    await expect(linha.getByRole('cell').nth(6)).toHaveText(reais(saldo));
    projecao ||= id === projecaoDesde;
    await expect(linha.getByRole('cell').nth(6).locator('span')).toHaveClass(corDe(saldo, projecao));
  }
}

test('cada mês, no total e por conta, tem as linhas e os saldos esperados', async ({ page }) => {
  await entrar(page, 'Ana');
  // A recarga com o login pela metade o interromperia.
  await expect(contas(page)).toHaveCount(3);
  for (const fluxo of esperado.fluxo) {
    await page.reload();
    await contas(page).filter({ hasText: fluxo.conta ? NOMES[fluxo.conta] : 'Todas' }).click();
    await abrirOMes(page, fluxo.mes);
    await conferirOFluxo(page, fluxo);
    // O topo já traz o saldo do fim da lista, de todas e da conta escolhida.
    const noFim = contas(page).and(page.locator('[aria-pressed=true]')).locator('.doTopo').last();
    await expect(noFim).toHaveText(`fim de ${mesCurto(fluxo.mes)} ${reais(fluxo.final)}`);
    await expect(noFim.locator('strong')).toHaveClass(corDe(fluxo.final, true));
  }
});

test('o topo mostra o saldo de hoje e o do fim do mês em cada conta, o dia da conferência e o aviso do total, que abre o mês dele', async ({ page }) => {
  await entrar(page, 'Ana');
  const { contas: saldos, total } = esperado.conferencia;
  const final = (conta?: string) => esperado.fluxo.find((f) => f.mes === '2026-12' && f.conta === conta)?.final ?? NaN;
  await expect(contas(page)).toHaveText([
    `Todashoje ${reais(total)}fim de dez ${reais(final())}`,
    ...saldos.map(([id, saldo]) => `${NOMES[id]}hoje ${reais(saldo)}fim de dez ${reais(final(id))}`),
  ]);
  await expect(contas(page).nth(1).locator('strong')).toHaveClass(['entra', 'noLaranja']);
  await expect(page.getByText('No banco hoje, pelo app. Conferido em 10/12.')).toBeVisible();
  await expect(contas(page).first()).toHaveAttribute('aria-pressed', 'true');

  // Com uma conta escolhida, o aviso é o mesmo, e tocar nele volta ao total.
  await contas(page).filter({ hasText: 'Banco da Ana' }).click();
  const aviso = page.getByRole('button', { name: /vermelho|O fluxo de caixa/ });
  await expect(aviso).toHaveCount(1);
  await expect(aviso).toHaveText(/^O fluxo de caixa fica em -R\$\s1\.150,80 em 05\/01/);
  // O banco ainda não está negativo: é uma projeção.
  await expect(aviso).toHaveClass('aviso noLaranja');
  await aviso.click();
  await expect(page.getByRole('heading', { name: 'janeiro de 2027' })).toBeVisible();
  await expect(contas(page).first()).toHaveAttribute('aria-pressed', 'true');
  // O saldo de hoje é o mesmo, e o projetado acompanha o mês à vista.
  await expect(contas(page).first()).toHaveText(`Todashoje ${reais(total)}fim de jan ${reais(350920)}`);
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(page.getByRole('heading', { name: 'dezembro de 2026' })).toBeVisible();
});

test('a conta que não muda até o fim do mês mostra só o saldo de hoje, e o do fim volta no mês em que há um previsto', async ({ page }) => {
  await gravar(`${CASA}/accounts/parada`, { nome: 'Conta parada', tipo: 'caixa', titular: 'p1', arquivada: false, fluxoDeCaixa: true });
  await gravar(`${CASA}/anchors/conta-parada-2026-12-10`, { conta: 'parada', data: '2026-12-10', valorCentavos: 50000 });
  await gravar(`${CASA}/transactions/anuidade`, lancamento({ id: 'anuidade', data: '2027-01-20', valorCentavos: -5000, status: 'previsto', conta: 'parada' }));
  await entrar(page, 'Ana');
  const parada = contas(page).filter({ hasText: 'Conta parada' });
  await expect(parada).toHaveText(`Conta paradahoje ${reais(50000)}`);
  await expect(parada.locator('strong')).toHaveClass(['entra']);
  // As outras têm previsto em dezembro, e continuam com os dois.
  await expect(contas(page).filter({ hasText: 'fim de dez' })).toHaveCount(3);
  await abrirOMes(page, '2027-01');
  await expect(parada).toHaveText(`Conta paradahoje ${reais(50000)}fim de jan ${reais(45000)}`);
  await expect(parada.locator('strong')).toHaveClass(['entra', 'noAzul']);
});

test('o cheque especial diz quanto resta na conta escolhida e se o vermelho do total cabe nele', async ({ page }) => {
  await entrar(page, 'Ana');
  const aviso = page.getByRole('button', { name: /^O fluxo de caixa fica em -R\$\s1\.150,80 em 05\/01/ });
  await expect(aviso).toBeVisible();
  await expect(page.getByText('heque especial')).toHaveCount(0);
  const comCheque = (chequeEspecialCentavos: number) =>
    gravar(`${CASA}/accounts/corrente`, { nome: 'Banco da Ana', tipo: 'caixa', titular: 'p1', arquivada: false, fluxoDeCaixa: true, chequeEspecialCentavos });
  await comCheque(100000);
  await expect(aviso).toHaveText(/ em 05\/01\. Passa do cheque especial em R\$\s150,80›$/);
  await comCheque(115080);
  await expect(aviso).toHaveText(/ em 05\/01\. Cabe no cheque especial›$/);
  // Em "Todas", só o aviso fala dele. O saldo e a projeção não mudam.
  await expect(page.getByText(/^Cheque especial de/)).toHaveCount(0);
  await expect(contas(page).nth(1)).toContainText(reais(192000));
  await contas(page).nth(1).click();
  await expect(page.getByText(/^Cheque especial de/)).toHaveText(`Cheque especial de ${reais(115080)} · disponível ${reais(307080)}`);
  await contas(page).filter({ hasText: 'Carteira' }).click();
  await expect(page.getByText(/^Cheque especial de/)).toHaveCount(0);
});

test('a fatura mostra as compras dela e se fecha pelo botão, pelo Esc, pelo fundo e pelo Voltar', async ({ page }) => {
  await entrar(page, 'Ana');
  const abrir = linhas(page).getByRole('button', { name: 'Fatura Azul' });
  // O clique vale em qualquer lugar da linha.
  await linhas(page).filter({ hasText: 'Fatura Azul' }).getByRole('cell').last().click();
  await expect(painel(page).getByRole('heading', { name: 'Fatura Azul' })).toBeVisible();
  await expect(painel(page)).toContainText('fecha em 20/12 · vence em 28/12/2026 · debitada em Banco da Ana');
  // Até agora mais a estimativa dá o "ao fechar" do topo, e a lista das compras soma o mesmo.
  const porDia = `Estimativa até 19/12${reais(1000)} por dia nos 9 dias que faltam`;
  await expect(painel(page).locator('.aoFechar > div')).toHaveText([
    `Até agora${reais(23000)}`,
    `${porDia}${reais(9000)}`,
    `Ao fechar${reais(32000)}`,
  ]);
  await expect(painel(page).locator('.aoFechar dd')).toHaveClass(['negativo', 'noLaranja', 'noLaranja']);
  await expect(painel(page).getByRole('listitem')).toHaveText([
    `Loja a121/11/2026${reais(-15000)}`,
    `Loja a3 1/301/12/2026${reais(-3000)}`,
    `Loja a208/12/2026${reais(-5000)}`,
    `${porDia}${reais(-9000)}`,
  ]);
  await painel(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(painel(page)).toBeHidden();

  await abrir.focus();
  await page.keyboard.press('Enter');
  await expect(painel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(painel(page)).toBeHidden();
  await expect(abrir).toBeFocused();

  await abrir.click();
  await page.mouse.click(20, 400);
  await expect(painel(page)).toBeHidden();

  await abrir.click();
  await expect(painel(page)).toBeVisible();
  await page.goBack();
  await expect(painel(page)).toBeHidden();
  await expect(linhas(page).first()).toBeVisible();
  expect(page.url()).toBe('http://127.0.0.1:5000/');
});

test('as setas da fatura levam às vizinhas do cartão no mesmo painel, e ela diz quanto resta do limite', async ({ page }) => {
  const { id: _, ...azul } = casa.cartoes.find((c) => c.id === 'azul')!;
  await gravar(`${CASA}/cards/azul`, { ...azul, titular: 'p1', arquivada: false, limiteCentavos: 100000 });
  await entrar(page, 'Ana');
  const [anterior, proxima] = ['Fatura anterior', 'Próxima fatura'].map((name) => painel(page).getByRole('button', { name }));
  const naTela = async (mes: string, compras: string[]) => {
    await expect(painel(page).getByRole('heading', { name: mes })).toBeVisible();
    await expect(painel(page).getByRole('listitem').getByRole('button')).toHaveText(compras);
    // A de dezembro e as duas parcelas da frente, sem a estimativa. É a mesma conta em toda fatura do cartão.
    await expect(painel(page)).toContainText(`Limite de ${reais(100000)} · usado ${reais(29000)} · disponível ${reais(71000)}`);
  };
  const doTopo = aPagar(page).filter({ hasText: 'Azul' });
  await doTopo.click();
  await naTela('dezembro de 2026', ['Loja a1', 'Loja a3 1/3', 'Loja a2', 'Estimativa até 19/12']);
  await expect(anterior).toBeDisabled();
  await proxima.click();
  await naTela('janeiro de 2027', ['Loja a3 2/3', 'Estimativa até 19/01']);
  await expect(painel(page)).toContainText('vence em 28/01/2027');
  await expect(proxima).toBeFocused();
  await page.keyboard.press('Enter');
  await naTela('fevereiro de 2027', ['Loja a3 3/3']);
  await expect(proxima).toBeDisabled();

  // Com uma mudança por salvar, a seta trava. Desfeita, ela volta.
  const valor = painel(page).getByLabel('Valor', { exact: true });
  await valor.fill('31');
  await expect(anterior).toBeDisabled();
  await expect(painel(page)).toContainText('Salve ou cancele a mudança para ir a outra fatura.');
  await valor.fill('30,00');
  await anterior.click();
  await naTela('janeiro de 2027', ['Loja a3 2/3', 'Estimativa até 19/01']);

  // A que se salva é a que está à vista, e um Voltar só fecha o painel.
  await valor.fill('45,00');
  await painel(page).getByRole('button', { name: 'Salvar' }).click();
  await expect(painel(page)).toBeHidden();
  const gravadas = Object.values(await lerColecao(`${CASA}/transactions`)).filter((l) => l.natureza === 'fatura');
  expect(gravadas).toMatchObject([{ data: '2027-01-28', valorCentavos: -4500, cartao: 'azul', status: 'previsto' }]);
  await doTopo.click();
  await expect(painel(page)).toContainText(`usado ${reais(30500)}`);
  await proxima.click();
  await expect(painel(page).getByRole('heading', { name: 'janeiro de 2027' })).toBeVisible();
  await page.goBack();
  await expect(painel(page)).toBeHidden();
  await expect(doTopo).toBeFocused();
  await expect(linhas(page).first()).toBeVisible();
});

test('o topo tem um botão por fatura a pagar, com o gasto até agora e o projetado, que a abre em qualquer mês', async ({ page }) => {
  await entrar(page, 'Ana');
  await expect(aPagar(page)).toHaveText([
    `Fatura Azul 28/12até agora ${reais(23000)}ao fechar ${reais(32000)}`,
    `Fatura Verde 05/01até agora ${reais(6800)}ao fechar ${reais(12580)}`,
  ]);
  await expect(aPagar(page).first().locator('strong')).toHaveClass(['negativo', 'noLaranja']);
  // A verde só tem linha em janeiro. Com uma conta escolhida, as faturas são as mesmas.
  await contas(page).filter({ hasText: 'Carteira' }).click();
  await aPagar(page).filter({ hasText: 'Verde' }).click();
  await expect(painel(page).getByRole('heading', { name: 'Fatura Verde' })).toBeVisible();
  await expect(painel(page).getByRole('listitem')).toHaveText([
    `Loja v102/12/2026${reais(-6800)}`,
    `Estimativa até 27/12${reais(340)} por dia nos 17 dias que faltam${reais(-5780)}`,
  ]);
  await page.keyboard.press('Escape');
  await expect(painel(page)).toBeHidden();
  await expect(aPagar(page).filter({ hasText: 'Verde' })).toBeFocused();
  await expect(contas(page).filter({ hasText: 'Carteira' })).toHaveAttribute('aria-pressed', 'true');

  // Paga, ela sai do topo.
  await gravar(`${CASA}/transactions/fatura-azul-2026-12`, {
    data: '2026-12-10', descricao: 'Fatura Azul', valorCentavos: -23000, status: 'realizado', natureza: 'fatura', origem: 'manual', conta: 'corrente', cartao: 'azul',
  });
  await expect(aPagar(page)).toHaveText([/^Fatura Verde/]);
});

test('o que muda no celular aparece sem recarregar, com a fatura aberta e sem trocar o mês', async ({ page }) => {
  await entrar(page, 'Ana');
  const [{ total }, mercado] = [esperado.conferencia, linhas(page).filter({ hasText: 'mercado' })];
  await expect(mercado).toHaveCount(1);
  await gravar(`${CASA}/transactions/feira`, {
    data: '2026-12-10', descricao: 'Feira', valorCentavos: -1000, status: 'realizado', natureza: 'despesa', origem: 'captura', conta: 'corrente',
  });
  await expect(linhas(page).filter({ hasText: 'Feira' })).toContainText('push');
  await expect(contas(page).first()).toContainText(reais(total - 1000));
  await apagar(`${CASA}/transactions/mercado`);
  await expect(mercado).toHaveCount(0);

  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await linhas(page).getByRole('button', { name: 'Fatura Verde' }).click();
  await gravar(`${CASA}/purchases/nova`, {
    cartao: 'verde', data: '2026-12-09', descricao: 'Loja nova', valorCentavos: -4000, parcelas: 1, origem: 'captura',
  });
  await expect(painel(page).getByRole('listitem').filter({ hasText: 'Loja nova' })).toContainText(`push${reais(-4000)}`);
  // A última compra que sai leva a fatura junto, e o painel se fecha.
  await gravar(`${CASA}/cards/verde`, { nome: 'Verde' });
  await expect(painel(page)).toBeHidden();
  await expect(page.getByRole('heading', { name: 'janeiro de 2027' })).toBeVisible();

  await gravar(`${CASA}/anchors/conta-carteira-2026-12-10`, { conta: 'carteira', data: '2026-12-10', valorCentavos: 12345 });
  await expect(contas(page).filter({ hasText: 'Carteira' })).toContainText(reais(12345));
  await expect(page.getByText('Conferência mais antiga: 10/12.')).toBeVisible();
});

test('a conta escolhida que é arquivada volta ao total', async ({ page }) => {
  await entrar(page, 'Ana');
  await contas(page).filter({ hasText: 'Carteira' }).click();
  await expect(linhas(page)).toHaveCount(2);
  await gravar(`${CASA}/accounts/carteira`, { nome: 'Carteira', tipo: 'caixa', titular: 'p1', arquivada: true, fluxoDeCaixa: true });
  await expect(contas(page)).toHaveCount(2);
  await expect(contas(page).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(linhas(page)).toHaveCount(esperado.fluxo[0].linhas.length + 1);
});

test('a internet que cai mantém os números, com o aviso, e a volta traz o que mudou', async ({ page, context }) => {
  await entrar(page, 'Ana');
  const aviso = page.getByText('Sem conexão. Estes números são de antes de ela cair.');
  await expect(linhas(page).filter({ hasText: 'mercado' })).toBeVisible();
  await expect(aviso).toBeHidden();
  await context.setOffline(true);
  await expect(aviso).toBeVisible({ timeout: 20_000 });
  await expect(contas(page).first()).toContainText(reais(esperado.conferencia.total));
  await gravar(`${CASA}/transactions/mercado`, { ...lancamento(lancamentos[1]), descricao: 'mercado caro', valorCentavos: -9000 });
  await context.setOffline(false);
  await expect(linhas(page).filter({ hasText: 'mercado caro' })).toBeVisible({ timeout: 20_000 });
  await expect(aviso).toBeHidden();
});

test('a conexão que trava sem cair vira "Sem conexão", e tentar de novo não a usa outra vez', async ({ page, context }) => {
  await entrar(page, 'Ana');
  await expect(contas(page)).toHaveCount(3);
  await context.route(/Firestore\/Listen/, () => {});
  await page.reload();
  await expect(page.getByText('Carregando…')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('R$');
  await expect(page.getByRole('heading', { name: 'Sem conexão' })).toBeVisible({ timeout: 25_000 });
  await context.unroute(/Firestore\/Listen/);
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(contas(page)).toHaveCount(3);
});

test('o dia que vira com a página aberta muda o que ela mostra', async ({ page }) => {
  await entrar(page, 'Ana');
  const fatura = linhas(page).filter({ hasText: 'Fatura Azul' });
  await expect(fatura).toContainText('fecha em 20/12');
  await page.clock.setFixedTime(new Date('2026-12-21T00:01:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(fatura).toContainText('fechada em 20/12');
  // A que fechou espera o vencimento, e a seguinte já recebe compras.
  // A que fechou não tem mais projeção.
  await expect(aPagar(page)).toHaveText([`Fatura Azul 28/12a pagar ${reais(23000)}`, /^Fatura Verde 05\/01até agora/, /^Fatura Azul 28\/01/]);
});

test('a casa vazia e o mês sem lançamento dizem isso', async ({ page }) => {
  const bia = await criarContaGoogle('Bia');
  await gravar('households/casa2', { memberIds: [bia] });
  await entrar(page, 'Bia');
  await expect(contas(page)).toHaveText(['Todassem conferência']);
  await expect(page.getByText('Nenhum saldo conferido', { exact: true })).toBeVisible();
  await expect(page.getByText('Nenhum saldo conferido até o fim deste mês.')).toBeVisible();
  await expect(page.getByText('Nenhum lançamento neste mês.')).toBeVisible();
});

for (const largura of [1280, 1050, 1049, 360]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`o fluxo e a fatura cabem em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
      const comprido = 'Supermercado e Padaria do Bairro Novo da Vila Exemplo Longe Unidade 123456789012345678901234567890';
      await gravar(`${CASA}/categories/mae`, { nome: 'Categoria de nome comprido, com SessentaLetrasSemEspaçoNenhum', arquivada: false });
      await gravar(`${CASA}/categories/filha`, { nome: 'Subcategoria', mae: 'mae', arquivada: false });
      await gravar(`${CASA}/transactions/comprido`, {
        data: '2026-12-11', descricao: comprido, valorCentavos: -123456789, status: 'previsto', natureza: 'despesa', origem: 'captura', conta: 'corrente', categoria: 'filha',
      });
      await gravar(`${CASA}/transactions/pix`, {
        data: '2026-12-11', descricao: 'Pix', valorCentavos: -123456789, status: 'previsto', natureza: 'transferencia', origem: 'manual', conta: 'corrente', contraConta: 'outra',
      });
      await gravar(`${CASA}/purchases/comprida`, {
        cartao: 'azul', data: '2026-12-09', descricao: comprido, valorCentavos: -1234567, parcelas: 1, origem: 'captura', estornadaEm: '2026-12-10',
      });
      await gravar(`${CASA}/purchases/doFinal`, {
        cartao: 'azul', final: '1111', data: '2026-12-09', descricao: comprido, valorCentavos: -123456789, parcelas: 1, origem: 'manual',
      });
      const { id: _, ...azul } = casa.cartoes.find((c) => c.id === 'azul')!;
      await gravar(`${CASA}/cards/azul`, { ...azul, titular: 'p1', arquivada: false, limiteCentavos: 1234567890, finais: '1111,2222' });
      await gravar(`${CASA}/accounts/outra`, { nome: 'Conta com um nome bem comprido, SemEspaçoNenhumNestaParteDele', tipo: 'caixa', titular: 'p1', arquivada: false, fluxoDeCaixa: true });
      const foto = (nome: string, fullPage: boolean) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`), fullPage });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await entrar(page, 'Ana');
      await expect(linhas(page).filter({ hasText: comprido })).toBeVisible();
      expect(await cabe(page)).toBe(true);
      // No cartão do topo, o nome fica em cima dos dois valores, e nenhum deles se corta.
      const [nome, hoje, noFim] = await contas(page).first().locator(':scope > span').all();
      expect(await nome.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
      const alturas = await Promise.all([nome, hoje, noFim].map(async (n) => (await n.boundingBox())!));
      expect(alturas[0].y + alturas[0].height).toBeLessThanOrEqual(alturas[1].y);
      expect(alturas[1].y + alturas[1].height).toBeLessThanOrEqual(alturas[2].y);
      expect(alturas[2].height).toBe(alturas[1].height);
      // O quadro esconde o que passa dele, e a coluna cortada não apareceria na conta da página.
      expect(await page.locator('.quadro').evaluate((q) => q.scrollWidth <= q.clientWidth)).toBe(true);
      await foto('fluxo', true);
      await page.getByRole('button', { name: 'Fatura Azul', exact: true }).click();
      await expect(painel(page).locator('s').first()).toHaveText(comprido);
      expect(await painel(page).evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
      await expect(painel(page)).toContainText('disponível');
      await foto('fatura', false);
      await expect(painel(page).getByRole('group', { name: 'Final 1111' })).toContainText(reais(-123456789));
      await painel(page).getByRole('heading', { name: 'Sem final' }).scrollIntoViewIfNeeded();
      await foto('finais', false);
    });
  }
}
