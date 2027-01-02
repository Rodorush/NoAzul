import { type BrowserContext, expect, type Page } from '@playwright/test';
import { reais } from '../src/telas/formatos.ts';
import { apagar, criarContaGoogle, gravar, lerColecao, SO_LEITURA, trocarRegras, type Valor } from './emuladores.ts';
import { barra, botao, cabe, cabeNoPainel, desfazer, entrar, linha, linhas, paineis, painel, passarOToqueDuplo, preencher, test } from './pagina.ts';

/*
 * A compra prevista no cartão: lançada, na fatura, e confirmada pela compra do aviso do banco, com o que a página grava
 * conferido no servidor campo a campo, com as regras do `firestore.rules`. O dia é 10/12/2026, e a fatura do cartão Azul
 * fecha em 20/12 e vence em 28/12.
 */

const CASA = 'households/casa1';
type Documentos = Record<string, Record<string, Valor>>;

const loja = { cartao: 'azul', final: '1111', data: '2026-11-26', descricao: 'Loja', valorCentavos: -1000, parcelas: 1, origem: 'manual' };
// A média por dia conta desde a primeira compra do push, e só existe com 14 dias.
const primeira = { ...loja, data: '2026-11-25', descricao: 'POSTO EXEMPLO', valorCentavos: -9000, origem: 'captura', captura: 'x0' };
const anuidade = { ...loja, data: '2026-12-15', descricao: 'Anuidade', valorCentavos: -5000, categoria: 'casa', foraDaMedia: true, prevista: true };
const doBanco = { ...loja, data: '2026-12-09', descricao: 'LOJA EXEMPLO', valorCentavos: -5200, origem: 'captura', captura: 'x1' };
const COMPRAS: Documentos = { loja, anuidade, 'cap-x0': primeira, 'cap-x1': doBanco };
const CONFIRMADA: Documentos = { loja, 'cap-x0': primeira, 'cap-x1': { ...doBanco, categoria: 'casa', foraDaMedia: true } };

const compras = () => lerColecao(`${CASA}/purchases`);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  const ana = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [ana] });
  const documentos: [string, Record<string, Valor>][] = [
    ['people/p1', { nome: 'Ana', arquivada: false }],
    ['accounts/corrente', { nome: 'Banco da Ana', titular: 'p1', arquivada: false, tipo: 'caixa', fluxoDeCaixa: true }],
    ['cards/azul', {
      nome: 'Azul', titular: 'p1', arquivada: false, contaDebito: 'corrente', diaFechamento: 20, diaVencimento: 28, finais: '1111,2222',
      limiteCentavos: 100000,
    }],
    ['categories/casa', { nome: 'Casa', arquivada: false }],
    ['anchors/conta-corrente-2026-12-08', { conta: 'corrente', data: '2026-12-08', valorCentavos: 500000 }],
    ['captures/x1', {
      pacote: 'com.nu.production', texto: 'Aviso inventado.', status: 'lancada', userId: ana, postedAt: { instante: '2026-12-09T15:00:00Z' },
      lancamento: 'purchases/cap-x1',
    }],
    ...Object.entries(COMPRAS).map(([id, campos]): [string, Record<string, Valor>] => [`purchases/${id}`, campos]),
  ];
  await Promise.all(documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

test.afterEach(() => trocarRegras());

const pergunta = (page: Page) => painel(page).getByRole('button', { name: 'É a prevista Anuidade de 15/12?' });
const conta = (page: Page) => painel(page).locator('.aoFechar dd');
const previstas = (page: Page) => painel(page).getByRole('group', { name: 'Previstas' });

async function abrirAFatura(page: Page) {
  await entrar(page, 'Ana');
  await linhas(page).getByRole('button', { name: 'Fatura Azul', exact: true }).click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Fatura Azul');
}

test('a prevista tem um grupo e uma linha na conta da fatura, e não usa o limite', async ({ page }) => {
  await entrar(page, 'Ana');
  // 152,00 em 16 dias, de 25/11 a 10/12: em 9 dias, até a véspera do fechamento, são 85,50.
  await expect(linha(page, 'Fatura Azul')).toContainText(`projetada, com ${reais(15200)} em compras e ${reais(5000)} em previstas`);
  await expect(linha(page, 'Fatura Azul')).toContainText(reais(-28750));
  await expect(page.getByRole('group', { name: 'Faturas a pagar' }).getByRole('button')).toHaveText([
    `Fatura Azul 28/12até agora ${reais(15200)}ao fechar ${reais(28750)}`,
  ]);
  await linhas(page).getByRole('button', { name: 'Fatura Azul', exact: true }).click();
  await expect(painel(page)).toContainText(`Limite de ${reais(100000)} · usado ${reais(15200)} · disponível ${reais(84800)}`);
  await expect(conta(page)).toHaveText([15200, 5000, 8550, 28750].map(reais));
  await expect(painel(page).locator('.aoFechar dt').nth(1)).toHaveText('Compras previstas');
  await expect(previstas(page)).toHaveText(
    `Previstas${reais(-5000)}Anuidadeprevista para 15/12/2026 · final 1111 · fora da média · Casa${reais(-5000)}`,
  );
  await expect(painel(page).getByRole('listitem').last()).toContainText('Estimativa até 19/12');
});

test('a prevista que passou do dia sem ser cobrada acompanha a fatura aberta', async ({ page }) => {
  await gravar(`${CASA}/purchases/anuidade`, { ...anuidade, data: '2026-11-10' });
  await abrirAFatura(page);
  await expect(previstas(page)).toContainText('prevista para 10/11/2026');
  // A 29 dias do aviso, ela não é a dele.
  await expect(painel(page).getByRole('button', { name: /^É a prevista/ })).toHaveCount(0);
});

test('a compra do aviso toma o lugar da prevista, e o Desfazer devolve as duas', async ({ page }) => {
  await abrirAFatura(page);
  await pergunta(page).click();
  await expect(barra(page)).toContainText('Anuidade: compra prevista confirmada.');
  await expect(pergunta(page)).toHaveCount(0);
  await expect(previstas(page)).toHaveCount(0);
  // Fora da média, ela deixa de puxar a estimativa.
  await expect(conta(page)).toHaveText([15200, 5625, 20825].map(reais));
  expect(await compras()).toEqual(CONFIRMADA);

  await desfazer(page);
  await expect(pergunta(page)).toBeVisible();
  await expect(barra(page)).toBeEmpty();
  expect(await compras()).toEqual(COMPRAS);
});

test('a recusa do servidor e a falta de internet não mudam nada', async ({ page, context }) => {
  await abrirAFatura(page);
  await trocarRegras(SO_LEITURA);
  await pergunta(page).click();
  await expect(barra(page)).toContainText('O servidor recusou. Nada foi salvo.');
  await trocarRegras();
  await context.setOffline(true);
  await passarOToqueDuplo(page);
  await pergunta(page).click();
  await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.');
  await context.setOffline(false);
  expect(await compras()).toEqual(COMPRAS);
});

test('com a resposta perdida, a página diz que não sabe, e a confirmação vale uma vez', async ({ page, context }) => {
  await abrirAFatura(page);
  await context.route(/documents:commit/, async (rota) => {
    await rota.fetch();
    await rota.abort();
  });
  await pergunta(page).click();
  await expect(barra(page)).toContainText('não dá para saber se salvou', { timeout: 20_000 });
  await expect(pergunta(page)).toHaveCount(0);
  expect(await compras()).toEqual(CONFIRMADA);
});

/** Faz o que [mudar] manda, como outro aparelho, entre o clique e a leitura da transação dele. */
async function antesDaLeitura(context: BrowserContext, mudar: () => Promise<unknown>) {
  let mudou: Promise<unknown> | undefined;
  await context.route(/documents:batchGet/, async (rota) => {
    await (mudou ??= mudar());
    await rota.continue();
  });
}

test('a já confirmada em outro aparelho não se repete nem falha', async ({ page, context }) => {
  await abrirAFatura(page);
  await antesDaLeitura(context, async () => {
    await gravar(`${CASA}/purchases/cap-x1`, CONFIRMADA['cap-x1']);
    await apagar(`${CASA}/purchases/anuidade`);
  });
  await pergunta(page).click();
  await expect(barra(page)).toContainText('Anuidade: compra prevista confirmada.');
  expect(await compras()).toEqual(CONFIRMADA);
});

test('a que mudou em outro aparelho não se confirma', async ({ page, context }) => {
  await abrirAFatura(page);
  const mudada = { ...anuidade, valorCentavos: -5100 };
  await antesDaLeitura(context, () => gravar(`${CASA}/purchases/anuidade`, mudada));
  await pergunta(page).click();
  await expect(barra(page)).toContainText('A compra prevista ou a do aviso mudou em outro aparelho. Nada foi salvo.');
  expect(await compras()).toEqual({ ...COMPRAS, anuidade: mudada });
});

test('a compra de data futura nasce prevista, e a página diz em qual fatura ela caiu', async ({ page }) => {
  await entrar(page, 'Ana');
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await painel(page).getByRole('radio', { name: 'Cartão' }).check();
  await painel(page).getByRole('combobox', { name: 'Cartão', exact: true }).selectOption('Azul');
  await painel(page).getByRole('combobox', { name: 'Final do cartão' }).selectOption('2222');
  await preencher(page, { Valor: '30', Data: '2026-12-20', Descrição: 'Seguro' });
  await expect(painel(page).getByRole('radio', { name: 'Previsto' })).toBeChecked();
  await expect(painel(page)).toContainText('Entra na fatura que vence em 28/01/2027.');

  await painel(page).getByRole('radio', { name: 'Realizado' }).check();
  await botao(page, 'Salvar').click();
  await expect(painel(page).getByRole('alert')).toHaveText('O realizado já está no banco: a data vai até hoje.');
  expect(await compras()).toEqual(COMPRAS);

  await painel(page).getByRole('radio', { name: 'Previsto' }).check();
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(0);
  await expect(barra(page)).toContainText('A compra prevista está na fatura Azul que vence em 28/01/2027.');
  const nova = Object.entries(await compras()).find(([id]) => !(id in COMPRAS));
  expect(nova?.[1]).toEqual({
    cartao: 'azul', final: '2222', data: '2026-12-20', descricao: 'Seguro', valorCentavos: -3000, parcelas: 1, origem: 'manual', prevista: true,
  });
});

test('à mão, a prevista passa a feita, e a feita que volta a prevista perde o estorno', async ({ page }) => {
  await gravar(`${CASA}/purchases/loja`, { ...loja, estornadaEm: '2026-12-01' });
  await abrirAFatura(page);
  const abrir = async (nome: string) => {
    await passarOToqueDuplo(page);
    await painel(page).getByRole('button', { name: nome, exact: true }).click();
    await passarOToqueDuplo(page);
  };
  await abrir('Anuidade');
  await expect(painel(page).getByLabel('Estornada')).toHaveCount(0);
  await painel(page).getByRole('radio', { name: 'Realizado' }).check();
  await expect(painel(page).getByLabel('Estornada')).toBeVisible();
  await preencher(page, { Data: '2026-12-10' });
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(1);
  await expect(previstas(page)).toHaveCount(0);
  const { prevista: _, ...feita } = anuidade;
  expect((await compras()).anuidade).toEqual({ ...feita, data: '2026-12-10' });

  await abrir('Loja');
  await painel(page).getByRole('radio', { name: 'Previsto' }).check();
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(1);
  await expect(previstas(page)).toContainText('prevista para 26/11/2026');
  expect((await compras()).loja).toEqual({ ...loja, prevista: true });
});

for (const [largura, altura, tema] of [
  [360, 740, 'light'],
  [360, 740, 'dark'],
  [1280, 800, 'light'],
] as const) {
  test(`a fatura com a pergunta cabe em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
    await page.setViewportSize({ width: largura, height: altura });
    await page.emulateMedia({ colorScheme: tema });
    await abrirAFatura(page);
    await expect(pergunta(page)).toBeVisible();
    expect(await cabe(page)).toBe(true);
    expect(await cabeNoPainel(page)).toBe(true);
    await page.screenshot({ path: info.outputPath(`prevista-${largura}-${tema}.png`) });
    await previstas(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`prevista-${largura}-${tema}-fim.png`) });
    await pergunta(page).click();
    await expect(barra(page)).toContainText('Anuidade: compra prevista confirmada.');
  });
}
