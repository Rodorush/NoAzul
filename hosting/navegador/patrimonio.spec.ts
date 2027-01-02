import { expect, type Page } from '@playwright/test';
import { criarContaGoogle, gravar, lerColecao, trocarRegras } from './emuladores.ts';
import { botao, cabe, entrar, paineis, painel, passarOToqueDuplo, test } from './pagina.ts';

/*
 * A tela de patrimônio: o saldo de todas as contas e a conferência das que estão fora do fluxo de caixa. O dia é
 * 10/12/2026.
 */

const CASA = 'households/casa1';
const conta = { titular: 'ana', arquivada: false };
const CONTAS = {
  banco: { ...conta, nome: 'Banco da Ana', tipo: 'caixa', fluxoDeCaixa: true },
  caixinha: { ...conta, nome: 'Caixinha', tipo: 'investimento', fluxoDeCaixa: true, mae: 'banco' },
  viagem: { ...conta, nome: 'Viagem', tipo: 'investimento', fluxoDeCaixa: false, mae: 'banco' },
  reserva: { ...conta, nome: 'Reserva', tipo: 'investimento', fluxoDeCaixa: false },
};
const ANCORAS = { banco: 100000, caixinha: 20000, reserva: 500000 };
const aporte = { data: '2026-12-09', descricao: 'Aporte', valorCentavos: -30000, natureza: 'transferencia', origem: 'manual', conta: 'banco', contraConta: 'reserva' };

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  const uid = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [uid] });
  await Promise.all([
    gravar(`${CASA}/people/ana`, { nome: 'Ana', uid, arquivada: false }),
    ...Object.entries(CONTAS).map(([id, campos]) => gravar(`${CASA}/accounts/${id}`, campos)),
    ...Object.entries(ANCORAS).map(([id, valorCentavos]) =>
      gravar(`${CASA}/anchors/conta-${id}-2026-12-04`, { conta: id, data: '2026-12-04', valorCentavos }),
    ),
    gravar(`${CASA}/transactions/aporte`, { ...aporte, status: 'realizado' }),
    gravar(`${CASA}/transactions/proximo`, { ...aporte, data: '2026-12-20', status: 'previsto' }),
  ]);
});

test.afterEach(() => trocarRegras());

const menu = (page: Page, tela: string) => page.getByRole('navigation', { name: 'Telas' }).getByRole('button', { name: tela });
const resumo = (page: Page) => page.locator('.doTotal');
const grupo = (page: Page, nome: string) => page.getByRole('list', { name: nome }).getByRole('listitem');

async function abrirPatrimonio(page: Page) {
  await entrar(page, 'Ana');
  await menu(page, 'Patrimônio').click();
  await expect(resumo(page)).toBeVisible();
}

test('o patrimônio soma todas as contas, e o aporte muda o fluxo de caixa e não o total', async ({ page }) => {
  await abrirPatrimonio(page);
  // 1.000 + 200 + 5.000, com o aporte de 300 só trocando de conta. O previsto do dia 20 não conta.
  await expect(resumo(page)).toHaveText(/Patrimônio\s*R\$\s6\.200,00\s*No fluxo de caixa\s*R\$\s900,00\s*Fora dele\s*R\$\s5\.300,00/);
  await expect(page.getByText('1 conta sem conferência está fora da soma.')).toBeVisible();
  await expect(grupo(page, 'Contas correntes')).toHaveText([/^Banco da Ana\s*R\$\s700,00\s*no fluxo de caixa · conferida em 05\/12$/]);
  await expect(grupo(page, 'Investimentos')).toHaveText([
    /^Banco da Ana › Caixinha\s*R\$\s200,00\s*no fluxo de caixa · conferida em 05\/12$/,
    /^Banco da Ana › Viagem\s*—\s*sem conferência$/,
    /^Reserva\s*R\$\s5\.300,00\s*conferida em 05\/12$/,
  ]);
  // O resgate lançado em outro aparelho também só troca o dinheiro de lugar.
  await gravar(`${CASA}/transactions/resgate`, { ...aporte, data: '2026-12-10', descricao: 'Resgate', valorCentavos: 10000, status: 'realizado' });
  await expect(resumo(page)).toHaveText(/R\$\s6\.200,00\s*No fluxo de caixa\s*R\$\s1\.000,00\s*Fora dele\s*R\$\s5\.200,00/);
});

test('a conta fora do fluxo se confere na linha dela e entra na soma, e a do fluxo não abre', async ({ page }) => {
  await abrirPatrimonio(page);
  await expect(grupo(page, 'Contas correntes').getByRole('button')).toHaveCount(0);
  await expect(grupo(page, 'Investimentos').getByRole('button')).toHaveCount(2);

  await grupo(page, 'Investimentos').getByRole('button', { name: 'Viagem' }).click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Conferir Banco da Ana › Viagem');
  await painel(page).getByLabel('Banco da Ana › Viagem', { exact: true }).fill('800,00');
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(0);
  await expect(resumo(page)).toHaveText(/R\$\s7\.000,00\s*No fluxo de caixa\s*R\$\s900,00\s*Fora dele\s*R\$\s6\.100,00/);
  await expect(page.getByText('fora da soma')).toHaveCount(0);
  expect((await lerColecao(`${CASA}/anchors`))['conta-viagem-2026-12-09']).toEqual({ conta: 'viagem', data: '2026-12-09', valorCentavos: 80000 });

  // O Voltar fecha o painel antes de sair da tela.
  await passarOToqueDuplo(page);
  await grupo(page, 'Investimentos').getByRole('button', { name: 'Reserva' }).click();
  await expect(painel(page).getByLabel('Reserva', { exact: true })).toHaveValue('5300,00');
  await page.goBack();
  await expect(paineis(page)).toHaveCount(0);
  await expect(menu(page, 'Patrimônio')).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(menu(page, 'Fluxo de caixa')).toHaveAttribute('aria-current', 'page');
});

test('a conta do fluxo sem conferência deixa o dela em "Sem conta", e a soma das linhas fecha', async ({ page }) => {
  await gravar(`${CASA}/accounts/carteira`, { ...conta, nome: 'Carteira', tipo: 'caixa', fluxoDeCaixa: true });
  const feira = { data: '2026-12-09', descricao: 'Feira', valorCentavos: -4000, natureza: 'despesa', origem: 'manual', status: 'realizado', conta: 'carteira' };
  await Promise.all([
    gravar(`${CASA}/transactions/feira`, feira),
    gravar(`${CASA}/anchors/caixa-2026-12-04`, { data: '2026-12-04', valorCentavos: 0 }),
  ]);
  await abrirPatrimonio(page);
  await expect(grupo(page, 'Sem conta')).toHaveText([/^Sem conta\s*-R\$\s40,00/]);
  await expect(resumo(page)).toHaveText(/R\$\s6\.160,00\s*No fluxo de caixa\s*R\$\s860,00\s*Fora dele\s*R\$\s5\.300,00/);
  await expect(page.getByText('2 contas sem conferência estão fora da soma.')).toBeVisible();
});

for (const largura of [320, 360, 384]) {
  test(`a tela e o menu cabem em ${largura} de largura`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 740 });
    await gravar(`${CASA}/accounts/longa`, { ...CONTAS.viagem, nome: 'Reserva de emergência da família toda' });
    await gravar(`${CASA}/anchors/conta-longa-2026-12-04`, { conta: 'longa', data: '2026-12-04', valorCentavos: 123456789 });
    await abrirPatrimonio(page);
    await expect(grupo(page, 'Investimentos').filter({ hasText: 'família toda' })).toContainText(/1\.234\.567,89/);
    expect(await cabe(page)).toBe(true);
    expect(await page.locator('.quadro').evaluateAll((qs) => qs.every((q) => q.scrollWidth <= q.clientWidth))).toBe(true);
    const botoes = page.getByRole('navigation', { name: 'Telas' }).getByRole('button');
    await expect(botoes).toHaveCount(5);
    expect(await botoes.evaluateAll((bs) => bs.every((b) => b.scrollWidth <= b.clientWidth))).toBe(true);
    // Numa linha só, menos na tela mais estreita.
    expect(new Set(await botoes.evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().top))).size).toBe(largura < 360 ? 2 : 1);
  });
}
