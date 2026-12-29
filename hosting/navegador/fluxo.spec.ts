import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { mesPorExtenso, reais } from '../src/telas/formatos.ts';
import { apagar, criarContaGoogle, gravar } from './emuladores.ts';
import { cabe, entrar, test } from './pagina.ts';

/*
 * A tela do fluxo de caixa sobre a casa de `casos/casa-inteira.json`, que tem tudo junto e o resultado
 * esperado, o mesmo que o app e as regras da página conferem. Aqui se confere que a tela o mostra.
 */

type Json = Record<string, string | number | boolean>;
type Fluxo = { mes: string; conta?: string; anterior: number; calculado?: boolean; linhas: [string, number, number, string][] };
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

/** Confere cada linha da tabela: a descrição, a situação, o valor e o saldo. */
async function conferirOFluxo(page: Page, { anterior, calculado, linhas: esperadas }: Fluxo) {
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
  for (const [i, [id, valor, saldo, coluna]] of esperadas.entries()) {
    const linha = linhas(page).nth(i + 1);
    const nome = id.startsWith('fatura-azul') ? 'Fatura Azul' : id.startsWith('fatura-verde') ? 'Fatura Verde' : id;
    await expect(linha.getByRole('cell').nth(1)).toContainText(nome);
    await expect(linha.getByRole('cell').nth(4)).toHaveText(situacoes[coluna]);
    await expect(linha.getByRole('cell').nth(5)).toHaveText(reais(valor));
    await expect(linha.getByRole('cell').nth(6)).toHaveText(reais(saldo));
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
  }
});

test('o topo mostra o saldo no banco de cada conta, o dia da conferência e o aviso do total, que abre o mês dele', async ({ page }) => {
  await entrar(page, 'Ana');
  const { contas: saldos, total } = esperado.conferencia;
  await expect(contas(page)).toHaveText([`Todas${reais(total)}`, ...saldos.map(([id, saldo]) => NOMES[id] + reais(saldo))]);
  await expect(page.getByText('No banco hoje, pelo app. Conferido em 10/12.')).toBeVisible();
  await expect(contas(page).first()).toHaveAttribute('aria-pressed', 'true');

  // Com uma conta escolhida, o aviso é o mesmo, e tocar nele volta ao total.
  await contas(page).filter({ hasText: 'Banco da Ana' }).click();
  const aviso = page.getByRole('button', { name: /vermelho|O fluxo de caixa/ });
  await expect(aviso).toHaveCount(1);
  await expect(aviso).toHaveText(/^O fluxo de caixa fica em -R\$\s1\.150,80 em 05\/01/);
  await aviso.click();
  await expect(page.getByRole('heading', { name: 'janeiro de 2027' })).toBeVisible();
  await expect(contas(page).first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(page.getByRole('heading', { name: 'dezembro de 2026' })).toBeVisible();
});

test('a fatura mostra as compras dela e se fecha pelo botão, pelo Esc, pelo fundo e pelo Voltar', async ({ page }) => {
  await entrar(page, 'Ana');
  const abrir = linhas(page).getByRole('button', { name: 'Fatura Azul' });
  // O clique vale em qualquer lugar da linha.
  await linhas(page).filter({ hasText: 'Fatura Azul' }).getByRole('cell').last().click();
  await expect(painel(page).getByRole('heading', { name: 'Fatura Azul' })).toBeVisible();
  await expect(painel(page)).toContainText('fecha em 20/12 · vence em 28/12/2026 · debitada em Banco da Ana');
  await expect(painel(page)).toContainText(/Projetada em R\$\s320,00 até fechar: R\$\s10,00 por dia nos 9 dias que faltam\./);
  await expect(painel(page).getByRole('listitem')).toHaveText([
    `Loja a121/11/2026${reais(-15000)}`,
    `Loja a3 1/301/12/2026${reais(-3000)}`,
    `Loja a208/12/2026${reais(-5000)}`,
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

test('o topo tem um botão por fatura a pagar, com o gasto até agora, que a abre em qualquer mês', async ({ page }) => {
  await entrar(page, 'Ana');
  await expect(aPagar(page)).toHaveText([`Fatura Azul 28/12${reais(23000)}`, `Fatura Verde 05/01${reais(6800)}`]);
  // A verde só tem linha em janeiro. Com uma conta escolhida, as faturas são as mesmas.
  await contas(page).filter({ hasText: 'Carteira' }).click();
  await aPagar(page).filter({ hasText: 'Verde' }).click();
  await expect(painel(page).getByRole('heading', { name: 'Fatura Verde' })).toBeVisible();
  await expect(painel(page).getByRole('listitem')).toHaveText([`Loja v102/12/2026${reais(-6800)}`]);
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
  await expect(aPagar(page)).toHaveText([/^Fatura Azul 28\/12/, /^Fatura Verde 05\/01/, /^Fatura Azul 28\/01/]);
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
      await gravar(`${CASA}/accounts/outra`, { nome: 'Conta com um nome bem comprido, SemEspaçoNenhumNestaParteDele', tipo: 'caixa', titular: 'p1', arquivada: false, fluxoDeCaixa: true });
      const foto = (nome: string, fullPage: boolean) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`), fullPage });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await entrar(page, 'Ana');
      await expect(linhas(page).filter({ hasText: comprido })).toBeVisible();
      expect(await cabe(page)).toBe(true);
      // O quadro esconde o que passa dele, e a coluna cortada não apareceria na conta da página.
      expect(await page.locator('.quadro').evaluate((q) => q.scrollWidth <= q.clientWidth)).toBe(true);
      await foto('fluxo', true);
      await page.getByRole('button', { name: 'Fatura Azul', exact: true }).click();
      await expect(painel(page).locator('s').first()).toHaveText(comprido);
      expect(await painel(page).evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
      await foto('fatura', false);
    });
  }
}
