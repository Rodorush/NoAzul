import { expect, type Page } from '@playwright/test';
import { mesPorExtenso, reais } from '../src/telas/formatos.ts';
import { apagar, criarContaGoogle, gravar, lerColecao, SO_LEITURA, trocarRegras } from './emuladores.ts';
import { barra, botao, cabe, cabeNoPainel, desfazer, entrar, linha, linhas, paineis, painel, passarOToqueDuplo, preencher, prender, recusaAVista, test } from './pagina.ts';

/*
 * O que a página grava, conferido no servidor campo a campo, com as regras do `firestore.rules`. O dia é
 * 10/12/2026, uma quinta-feira, e a fatura do cartão Azul fecha em 20/12 e vence em 28/12.
 */

const CASA = 'households/casa1';
const mercado = {
  data: '2026-12-10', descricao: 'Mercado', valorCentavos: -5000, status: 'realizado', natureza: 'despesa', origem: 'manual', conta: 'corrente',
};
const luz = { ...mercado, data: '2026-12-15', descricao: 'Luz', valorCentavos: -20000, status: 'previsto', categoria: 'casa' };
const azul = { nome: 'Azul', titular: 'p1', arquivada: false, contaDebito: 'corrente', diaFechamento: 20, diaVencimento: 28 };
// De antes de 14 dias atrás, para a fatura aberta já ter projeção.
const loja = { cartao: 'azul', data: '2026-11-25', descricao: 'Loja', valorCentavos: -9000, parcelas: 1, origem: 'manual' };

const lancamentos = () => lerColecao(`${CASA}/transactions`);
const compras = () => lerColecao(`${CASA}/purchases`);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T09:00:00'));
  const ana = await criarContaGoogle('Ana');
  await gravar(CASA, { memberIds: [ana] });
  const conta = { titular: 'p1', arquivada: false, tipo: 'caixa', fluxoDeCaixa: true };
  const documentos: [string, Record<string, string | number | boolean>][] = [
    ['people/p1', { nome: 'Ana', arquivada: false }],
    ['accounts/corrente', { ...conta, nome: 'Banco da Ana' }],
    ['accounts/carteira', { ...conta, nome: 'Carteira' }],
    ['accounts/reserva', { ...conta, nome: 'Reserva', tipo: 'investimento', fluxoDeCaixa: false }],
    ['cards/azul', azul],
    ['categories/casa', { nome: 'Casa', arquivada: false }],
    ['categories/feira', { nome: 'Feira', mae: 'casa', arquivada: false }],
    ['anchors/conta-corrente-2026-12-08', { conta: 'corrente', data: '2026-12-08', valorCentavos: 100000 }],
    ['transactions/mercado', mercado],
    ['transactions/luz', luz],
    ['purchases/loja', loja],
  ];
  await Promise.all(documentos.map(([caminho, campos]) => gravar(`${CASA}/${caminho}`, campos)));
});

test.afterEach(() => trocarRegras());

const noBanco = (page: Page) => page.getByRole('group', { name: 'Contas' }).getByRole('button', { name: /Banco da Ana/ });

async function abrir(page: Page, descricao: string) {
  await linhas(page).getByRole('button', { name: descricao, exact: true }).click();
  await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText(descricao);
}

async function salvar(page: Page) {
  await botao(page, 'Salvar').click();
  await expect(paineis(page)).toHaveCount(0);
}

/** O único documento de [colecao] que não estava em [antes]. */
async function oNovo(colecao: () => Promise<Record<string, object>>, antes: string[]) {
  const novos = Object.entries(await colecao()).filter(([id]) => !antes.includes(id));
  expect(novos).toHaveLength(1);
  expect(novos[0][0]).toMatch(/^[A-Za-z0-9]{20}$/);
  return novos[0][1];
}

test.describe('lançar', () => {
  test('a despesa de hoje sai da conta escolhida, e o saldo muda', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(noBanco(page)).toContainText(reais(95000));
    await noBanco(page).click();
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await expect(painel(page).getByRole('heading')).toHaveText('Novo lançamento');
    await expect(painel(page).getByLabel('Valor', { exact: true })).toBeFocused();
    await expect(painel(page).getByLabel('Data')).toHaveValue('2026-12-10');
    await expect(painel(page).getByLabel('Conta')).toHaveValue('corrente');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Valor: '1.234,56', Descrição: '  Geladeira ', Categoria: 'Casa › Feira' });
    await expect(painel(page).getByLabel('Realizado')).toBeChecked();
    // O Enter num campo salva.
    await painel(page).getByLabel('Descrição').press('Enter');
    await expect(paineis(page)).toHaveCount(0);
    expect(await oNovo(lancamentos, ['mercado', 'luz'])).toEqual({
      data: '2026-12-10', descricao: 'Geladeira', valorCentavos: -123456, status: 'realizado', natureza: 'despesa', origem: 'manual', conta: 'corrente', categoria: 'feira',
    });
    await expect(linha(page, 'Geladeira')).toContainText(reais(-123456));
    await expect(noBanco(page)).toContainText(reais(95000 - 123456));
  });

  test('com outro mês à vista, a data sugerida é a de hoje, e a de depois dela nasce prevista, sem conta nem categoria', async ({ page }) => {
    await entrar(page, 'Ana');
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await expect(painel(page).getByLabel('Data')).toHaveValue('2026-12-10');
    await painel(page).getByLabel('Receita').check();
    await preencher(page, { Valor: '10', Data: '2027-01-01', Descrição: 'Bônus' });
    await expect(painel(page).getByLabel('Previsto')).toBeChecked();
    await salvar(page);
    expect(await oNovo(lancamentos, ['mercado', 'luz'])).toEqual({
      data: '2027-01-01', descricao: 'Bônus', valorCentavos: 1000, status: 'previsto', natureza: 'receita', origem: 'manual',
    });
    await expect(linha(page, 'Bônus')).toContainText('a receber');
  });

  test('o aporte e o resgate ficam com a conta do lado do fluxo de caixa', async ({ page }) => {
    await entrar(page, 'Ana');
    const transferir = async (de: string, para: string, descricao: string) => {
      const antes = Object.keys(await lancamentos());
      await page.getByRole('button', { name: 'Adicionar' }).click();
      await painel(page).getByLabel('Transferência').check();
      await expect(painel(page).getByLabel('Categoria')).toHaveCount(0);
      await preencher(page, { Valor: '300', Descrição: descricao, De: de });
      await expect(botao(page, 'Salvar')).toBeDisabled();
      await preencher(page, { Para: para });
      await salvar(page);
      return oNovo(lancamentos, antes);
    };
    const comuns = { data: '2026-12-10', status: 'realizado', natureza: 'transferencia', origem: 'manual', conta: 'corrente', contraConta: 'reserva' };
    expect(await transferir('Banco da Ana', 'Reserva (fora do fluxo)', 'Aporte')).toEqual({ ...comuns, descricao: 'Aporte', valorCentavos: -30000 });
    expect(await transferir('Reserva (fora do fluxo)', 'Banco da Ana', 'Resgate')).toEqual({ ...comuns, descricao: 'Resgate', valorCentavos: 30000 });
    await expect(linha(page, 'Aporte')).toContainText('Banco da Ana → Reserva');
    await expect(linha(page, 'Resgate')).toContainText('Reserva → Banco da Ana');
  });

  test('a compra parcelada diz em que faturas cai, e vai para elas', async ({ page }) => {
    await entrar(page, 'Ana');
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await painel(page).getByLabel('Cartão', { exact: true }).check();
    await preencher(page, { Valor: '100', Descrição: 'Tênis' });
    await painel(page).getByRole('combobox', { name: 'Cartão' }).selectOption('Azul');
    await expect(painel(page)).toContainText('Entra na fatura que vence em 28/12/2026.');
    await preencher(page, { Parcelas: '49' });
    await expect(painel(page)).toContainText('De 1 a 48.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Parcelas: '3' });
    await expect(painel(page)).toContainText('Uma parcela em cada fatura, de 28/12/2026 a 01/03/2027.');
    await salvar(page);
    expect(await oNovo(compras, ['loja'])).toEqual({
      cartao: 'azul', data: '2026-12-10', descricao: 'Tênis', valorCentavos: -10000, parcelas: 3, origem: 'manual',
    });
    expect(Object.keys(await lancamentos())).toHaveLength(2);
    await abrir(page, 'Fatura Azul');
    await expect(painel(page).getByRole('listitem').filter({ hasText: 'Tênis 1/3' })).toContainText(reais(-3334));
  });

  test('no cartão com mais de um final, a compra espera a escolha, e a fatura soma cada um', async ({ page }) => {
    await gravar(`${CASA}/cards/azul`, { ...azul, finais: '1111,2222' });
    await gravar(`${CASA}/cards/verde`, { ...azul, nome: 'Verde', finais: '3333' });
    await entrar(page, 'Ana');
    const final = painel(page).getByRole('combobox', { name: 'Final do cartão' });
    const cartao = painel(page).getByRole('combobox', { name: 'Cartão', exact: true });
    const novaCompra = async (descricao: string) => {
      await page.getByRole('button', { name: 'Adicionar' }).click();
      await painel(page).getByRole('radio', { name: 'Cartão' }).check();
      await preencher(page, { Valor: '50', Descrição: descricao });
    };
    await novaCompra('Tênis');
    await expect(final).toHaveCount(0);
    await cartao.selectOption('Azul');
    await expect(final.getByRole('option')).toHaveText(['Escolha o final', '1111', '2222', 'Sem final']);
    await expect(final).toHaveAccessibleDescription(/^Sem final é para/);
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await final.selectOption('2222');
    await expect(botao(page, 'Salvar')).toBeEnabled();
    // O cartão de um final só não pergunta, e a volta ao outro pergunta de novo.
    await cartao.selectOption('Verde');
    await expect(final).toHaveCount(0);
    await expect(botao(page, 'Salvar')).toBeEnabled();
    await cartao.selectOption('Azul');
    await expect(final).toHaveValue('');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await final.selectOption('2222');
    await salvar(page);
    const tenis = { cartao: 'azul', final: '2222', data: '2026-12-10', descricao: 'Tênis', valorCentavos: -5000, parcelas: 1, origem: 'manual' };
    expect(await oNovo(compras, ['loja'])).toEqual(tenis);
    const [idDoTenis] = Object.keys(await compras()).filter((id) => id !== 'loja');

    await novaCompra('Bolsa');
    await cartao.selectOption('Verde');
    await salvar(page);
    expect(await oNovo(compras, ['loja', idDoTenis])).toEqual({ ...tenis, cartao: 'verde', final: '3333', descricao: 'Bolsa' });

    await abrir(page, 'Fatura Azul');
    const doFinal = (nome: string) => painel(page).getByRole('group', { name: nome, exact: true });
    await expect(doFinal('Final 2222')).toHaveText(`Final 2222${reais(-5000)}Tênis10/12/2026${reais(-5000)}`);
    await expect(doFinal('Sem final')).toHaveText(`Sem final${reais(-9000)}Loja25/11/2026${reais(-9000)}`);
    await expect(doFinal('Final 1111')).toHaveCount(0);
    await expect(painel(page).getByRole('listitem').last()).toContainText('Estimativa até 19/12');

    // A compra posta em "Sem final" perde o campo, e a fatura com um grupo só não diz o final.
    await painel(page).getByRole('button', { name: 'Tênis', exact: true }).click();
    await expect(final).toHaveValue('2222');
    await final.selectOption('Sem final');
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    await expect(doFinal('Sem final')).toHaveCount(0);
    await expect(painel(page).getByRole('listitem')).toHaveCount(3);
    const { final: _, ...semFinal } = tenis;
    expect((await compras())[idDoTenis]).toEqual(semFinal);

    // No cartão que ficou com um final só, ela continua sem ele até o casal o escolher.
    await gravar(`${CASA}/cards/azul`, { ...azul, finais: '1111' });
    await painel(page).getByRole('button', { name: 'Tênis', exact: true }).click();
    await expect(final.getByRole('option')).toHaveText(['1111', 'Sem final']);
    await expect(final.locator('option:checked')).toHaveText('Sem final');
    await final.selectOption('1111');
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await compras())[idDoTenis]).toEqual({ ...tenis, final: '1111' });
    await painel(page).getByRole('button', { name: 'Tênis', exact: true }).click();
    await expect(final).toHaveValue('1111');
    await final.selectOption('Sem final');
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await compras())[idDoTenis]).toEqual(semFinal);
  });

  test('na compra do push, o final é o do aviso: não se edita, e volta com o Desfazer', async ({ page }) => {
    const doPush = { ...loja, final: '1111', origem: 'captura', captura: 'x1' };
    await gravar(`${CASA}/cards/azul`, { ...azul, finais: '1111,2222' });
    await gravar(`${CASA}/captures/x1`, { pacote: 'banco', texto: 'aviso' });
    await gravar(`${CASA}/purchases/cap-x1`, doPush);
    await apagar(`${CASA}/purchases/loja`);
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    const daLista = painel(page).getByRole('button', { name: 'Loja', exact: true });
    await daLista.click();
    await expect(paineis(page)).toHaveCount(2);
    const final = painel(page).getByRole('combobox', { name: 'Final do cartão' });
    await expect(final).toBeDisabled();
    await expect(final).toHaveValue('1111');
    await expect(final).not.toHaveAccessibleDescription(/./);
    await preencher(page, { Categoria: 'Casa' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect(await compras()).toEqual({ 'cap-x1': { ...doPush, categoria: 'casa' } });
    await passarOToqueDuplo(page);
    await daLista.click();
    await expect(paineis(page)).toHaveCount(2);
    await botao(page, 'Apagar').click();
    await expect(barra(page)).toContainText('Compra apagada.');
    expect(await compras()).toEqual({});
    await desfazer(page);
    await expect.poll(compras).toEqual({ 'cap-x1': { ...doPush, categoria: 'casa' } });
  });

  test('o que não pode ser salvo diz por quê, e nada é gravado', async ({ page }) => {
    await entrar(page, 'Ana');
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await preencher(page, { Valor: 'dez', Descrição: 'Feira' });
    await expect(painel(page)).toContainText('Exemplo: 1.234,56');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await preencher(page, { Valor: '10', Data: '2026-12-11' });
    await painel(page).getByLabel('Realizado').check();
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('O realizado já está no banco: a data vai até hoje.');
    await preencher(page, { Descrição: 'd'.repeat(201) });
    await expect(painel(page)).toContainText('A descrição tem até 200 caracteres.');
    expect(Object.keys(await lancamentos())).toHaveLength(2);
  });

  test('na tela baixa, com o formulário no topo, a recusa aparece sem rolar', async ({ page }) => {
    await entrar(page, 'Ana');
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await preencher(page, { Valor: '10', Data: '2026-12-11', Descrição: 'Feira' });
    await painel(page).getByLabel('Realizado').check();
    await recusaAVista(page, 'O realizado já está no banco: a data vai até hoje.');
    expect(Object.keys(await lancamentos())).toHaveLength(2);
    // Com ela à vista, os lugares já usados continuam acima dos botões.
    await painel(page).getByLabel('Descrição').fill('merc');
    const lugar = painel(page).getByRole('option', { name: /^Mercado/ });
    await expect(lugar).toBeInViewport({ ratio: 1 });
    const [doLugar, daRecusa] = await Promise.all([lugar, painel(page).getByRole('alert')].map((l) => l.boundingBox()));
    expect(doLugar!.y + doLugar!.height).toBeLessThanOrEqual(daRecusa!.y);
  });

  test('dois cliques em Salvar gravam um só', async ({ page, context }) => {
    let envios = 0;
    await context.route(/documents:commit/, (rota) => {
      envios++;
      return rota.continue();
    });
    await entrar(page, 'Ana');
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await preencher(page, { Valor: '10', Descrição: 'Feira' });
    await botao(page, 'Salvar').dblclick();
    await expect(paineis(page)).toHaveCount(0);
    await oNovo(lancamentos, ['mercado', 'luz']);
    expect(envios).toBe(1);
  });
});

test.describe('editar e apagar', () => {
  test('o editado troca só o que mudou, e tirar a categoria tira o campo', async ({ page }) => {
    await gravar(`${CASA}/recurrences/conta-de-luz`, { nome: 'Luz' });
    await gravar(`${CASA}/transactions/luz`, { ...luz, recorrencia: 'conta-de-luz' });
    await entrar(page, 'Ana');
    await abrir(page, 'Luz');
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('200,00');
    await expect(painel(page).getByLabel('Categoria')).toHaveValue('casa');
    await expect(painel(page).getByLabel('Cartão')).toHaveCount(0);
    await preencher(page, { Valor: '210,50', Conta: 'Carteira', Categoria: 'Sem categoria' });
    await salvar(page);
    const { categoria: _, ...semCategoria } = luz;
    expect((await lancamentos()).luz).toEqual({ ...semCategoria, valorCentavos: -21050, conta: 'carteira', recorrencia: 'conta-de-luz' });
    await expect(linha(page, 'Luz')).toContainText('Carteira');
  });

  test('passar para transferência põe em De a conta que já tinha, mesmo arquivada', async ({ page }) => {
    await gravar(`${CASA}/accounts/carteira`, { nome: 'Carteira', titular: 'p1', tipo: 'caixa', fluxoDeCaixa: true, arquivada: true });
    await gravar(`${CASA}/transactions/mercado`, { ...mercado, conta: 'carteira' });
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await painel(page).getByLabel('Transferência').check();
    await expect(painel(page).getByLabel('De', { exact: true }).getByRole('option', { selected: true })).toHaveText('Carteira');
    await expect(painel(page).getByLabel('Para').getByRole('option', { name: 'Carteira' })).toHaveCount(0);
    await preencher(page, { Para: 'Banco da Ana' });
    await salvar(page);
    expect((await lancamentos()).mercado).toEqual({ ...mercado, natureza: 'transferencia', conta: 'carteira', contraConta: 'corrente' });
  });

  test('apagar tem Desfazer, que devolve o mesmo documento', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await botao(page, 'Apagar').click();
    await expect(paineis(page)).toHaveCount(0);
    await expect(linha(page, 'Mercado')).toHaveCount(0);
    expect(Object.keys(await lancamentos())).toEqual(['luz']);
    await expect(barra(page)).toContainText('Lançamento apagado.');
    await desfazer(page);
    await expect(linha(page, 'Mercado')).toHaveCount(1);
    await expect(barra(page)).toBeEmpty();
    expect((await lancamentos()).mercado).toEqual(mercado);
  });

  test('o Desfazer some sozinho em 10 segundos, e não com o ponteiro nele', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await botao(page, 'Apagar').click();
    const oDesfazer = barra(page).getByRole('button', { name: 'Desfazer' });
    await oDesfazer.hover();
    await page.waitForTimeout(11_000);
    await expect(oDesfazer).toBeVisible();
    await page.mouse.move(5, 5);
    await expect(barra(page)).toBeEmpty({ timeout: 12_000 });
  });

  test('no que veio do push, só o nome do lugar e a categoria mudam, e o apagado volta como era', async ({ page }) => {
    const pix = { ...mercado, descricao: 'Pix recebido', valorCentavos: 7000, natureza: 'receita', origem: 'captura', captura: 'x1' };
    await gravar(`${CASA}/captures/x1`, { pacote: 'banco', texto: 'aviso' });
    await gravar(`${CASA}/transactions/cap-x1`, pix);
    await entrar(page, 'Ana');
    await abrir(page, 'Pix recebido');
    await expect(painel(page)).toContainText('Veio do aviso do banco. Valor e data vêm dele, e aqui mudam só o nome do lugar e a categoria.');
    for (const campo of ['Valor', 'Data', 'Conta']) await expect(painel(page).getByLabel(campo)).toBeDisabled();
    await preencher(page, { Categoria: 'Casa' });
    await salvar(page);
    expect((await lancamentos())['cap-x1']).toEqual({ ...pix, categoria: 'casa' });
    await abrir(page, 'Pix recebido');
    await preencher(page, { Categoria: 'Sem categoria' });
    await salvar(page);
    expect((await lancamentos())['cap-x1']).toEqual(pix);

    await abrir(page, 'Pix recebido');
    await botao(page, 'Apagar').click();
    await expect(linha(page, 'Pix recebido')).toHaveCount(0);
    await desfazer(page);
    await expect(linha(page, 'Pix recebido')).toHaveCount(1);
    expect((await lancamentos())['cap-x1']).toEqual(pix);
  });

  test('no que veio da planilha, só a categoria muda, e ele não se apaga', async ({ page }) => {
    const { conta: _, ...semConta } = mercado;
    const importado = { ...semConta, descricao: 'Aporte antigo', natureza: 'transferencia', origem: 'import', contraConta: 'reserva' };
    await gravar(`${CASA}/transactions/imp-1`, importado);
    await entrar(page, 'Ana');
    await abrir(page, 'Aporte antigo');
    await expect(painel(page)).toContainText('Veio da planilha.');
    await expect(painel(page).getByLabel('De', { exact: true })).toHaveValue('');
    await expect(botao(page, 'Apagar')).toHaveCount(0);
    await preencher(page, { Categoria: 'Casa › Feira' });
    await salvar(page);
    expect((await lancamentos())['imp-1']).toEqual({ ...importado, categoria: 'feira' });
  });

  test('o apagado no celular com o formulário aberto avisa, e salvar não o recria', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await preencher(page, { Valor: '60' });
    await apagar(`${CASA}/transactions/mercado`);
    await expect(painel(page).getByRole('alert')).toHaveText('Este lançamento foi apagado em outro aparelho.');
    await expect(botao(page, 'Salvar')).toBeDisabled();
    await painel(page).getByLabel('Valor', { exact: true }).press('Enter');
    await botao(page, 'Cancelar').click();
    expect(Object.keys(await lancamentos())).toEqual(['luz']);
  });

  test('o previsto que o aviso do banco pagou com o formulário aberto não volta a previsto', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Luz');
    await preencher(page, { Valor: '210' });
    const pago = { ...luz, data: '2026-12-10', valorCentavos: -20550, status: 'realizado' };
    await gravar(`${CASA}/transactions/luz`, pago);
    await expect(linha(page, 'Luz')).toContainText('pago');
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('Este previsto já foi pago, mudou ou foi apagado em outro aparelho. Nada foi salvo.');
    // O que o casal digitou continua à vista.
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('210');
    // O Apagar também não mexe no que foi pago.
    await botao(page, 'Apagar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('Este previsto já foi pago, mudou ou foi apagado em outro aparelho. Nada foi salvo.');
    expect((await lancamentos()).luz).toEqual(pago);

    // Aberto de novo, já pago, ele volta a previsto se o casal quiser.
    await botao(page, 'Cancelar').click();
    await abrir(page, 'Luz');
    await painel(page).getByLabel('Previsto').check();
    await salvar(page);
    expect((await lancamentos()).luz).toEqual({ ...pago, status: 'previsto' });
  });
});

test.describe('o ✓', () => {
  const marcar = (page: Page, nome: string) => page.getByRole('button', { name: `Marcar como realizado: ${nome}` });

  test('o previsto futuro passa para hoje, e o atrasado mantém a data', async ({ page }) => {
    await gravar(`${CASA}/transactions/agua`, { ...luz, descricao: 'Água', data: '2026-12-07' });
    await entrar(page, 'Ana');
    await expect(linha(page, 'Mercado')).toBeVisible();
    await expect(marcar(page, 'Mercado')).toHaveCount(0);
    await marcar(page, 'Luz').click();
    await expect(linha(page, 'Luz')).toContainText('pago');
    await expect(marcar(page, 'Luz')).toHaveCount(0);
    await marcar(page, 'Água').click();
    await expect(marcar(page, 'Água')).toHaveCount(0);
    await expect(paineis(page)).toHaveCount(0);
    expect(await lancamentos()).toMatchObject({
      luz: { ...luz, status: 'realizado', data: '2026-12-10' },
      agua: { status: 'realizado', data: '2026-12-07' },
    });
    await expect(noBanco(page)).toContainText(reais(95000 - 20000));
  });

  test('o previsto diz se o valor pode mudar ou está confirmado, e o ✓ tira a marca', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(linha(page, 'Luz')).toContainText('pode mudar');
    await abrir(page, 'Luz');
    await expect(painel(page).getByLabel('Pode mudar')).toBeChecked();
    // O realizado não tem a pergunta.
    await painel(page).getByLabel('Realizado').check();
    await expect(painel(page).getByRole('group', { name: 'Valor do previsto' })).toHaveCount(0);
    await painel(page).getByLabel('Previsto').check();
    await painel(page).getByLabel('Confirmado').check();
    await salvar(page);
    expect((await lancamentos()).luz).toEqual({ ...luz, valorConfirmado: true });
    await expect(linha(page, 'Luz')).toContainText('confirmado');
    await expect(linha(page, 'Luz')).not.toContainText('pode mudar');

    await marcar(page, 'Luz').click();
    await expect(linha(page, 'Luz')).toContainText('pago');
    expect((await lancamentos()).luz).toEqual({ ...luz, status: 'realizado', data: '2026-12-10' });
  });

  test('a fatura fechada é paga hoje pela soma, e a aberta não tem o ✓', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(linha(page, 'Fatura Azul')).toContainText('projetada');
    await expect(marcar(page, 'Fatura Azul')).toHaveCount(0);
    await page.clock.setFixedTime(new Date('2026-12-21T09:00:00'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await marcar(page, 'Fatura Azul').click();
    await expect(linha(page, 'Fatura Azul')).toContainText('pago');
    expect((await lancamentos())['fatura-azul-2026-12']).toEqual({
      data: '2026-12-21', descricao: 'Fatura Azul', valorCentavos: -9000, status: 'realizado', natureza: 'fatura', origem: 'manual', conta: 'corrente', cartao: 'azul',
    });
  });
});

test.describe('confirmar o valor', () => {
  const confirmar = (page: Page, nome: string) => page.getByRole('button', { name: `Confirmar o valor: ${nome}` });
  const marcar = (page: Page, nome: string) => page.getByRole('button', { name: `Marcar como realizado: ${nome}` });

  test('põe só a marca no previsto, some, e o ✓ fica no lugar dele', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(linha(page, 'Luz')).toContainText('pode mudar');
    // O realizado e a fatura ainda projetada não têm o que confirmar.
    await expect(page.getByRole('button', { name: /^Confirmar o valor/ })).toHaveCount(1);
    const lugar = async () => {
      const caixa = await marcar(page, 'Luz').boundingBox();
      return caixa && [caixa.x, Math.round(caixa.y), caixa.width, caixa.height];
    };
    const antes = await lugar();
    const fundo = (texto: string) => linha(page, texto).evaluate((tr) => getComputedStyle(tr).backgroundColor);
    const [incerto, pago] = [await fundo('Luz'), await fundo('Mercado')];
    await confirmar(page, 'Luz').click();
    await expect(linha(page, 'Luz')).toContainText('confirmado');
    expect(new Set([incerto, pago, await fundo('Luz')]).size).toBe(3);
    await expect(confirmar(page, 'Luz')).toHaveCount(0);
    expect(await lugar()).toEqual(antes);
    await expect(paineis(page)).toHaveCount(0);
    expect(await lancamentos()).toEqual({ mercado, luz: { ...luz, valorConfirmado: true } });

    // Volta atrás pelo formulário.
    await abrir(page, 'Luz');
    await painel(page).getByLabel('Pode mudar').check();
    await salvar(page);
    await expect(confirmar(page, 'Luz')).toHaveCount(1);
    expect((await lancamentos()).luz).toEqual(luz);
  });

  test('a fatura fechada fica com a soma das compras como valor do banco, e volta a elas', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-21T09:00:00'));
    await entrar(page, 'Ana');
    await expect(linha(page, 'Fatura Azul')).toContainText('pode mudar');
    await confirmar(page, 'Fatura Azul').click();
    await expect(linha(page, 'Fatura Azul')).toContainText('confirmado');
    await expect(marcar(page, 'Fatura Azul')).toHaveCount(1);
    expect((await lancamentos())['fatura-azul-2026-12']).toEqual({
      data: '2026-12-28', descricao: 'Fatura Azul', valorCentavos: -9000, status: 'previsto', natureza: 'fatura', origem: 'manual', conta: 'corrente', cartao: 'azul',
    });
    await abrir(page, 'Fatura Azul');
    await botao(page, 'Voltar às compras').click();
    await expect(paineis(page)).toHaveCount(0);
    await expect(confirmar(page, 'Fatura Azul')).toHaveCount(1);
    expect(await lancamentos()).toEqual({ mercado, luz });
  });

  test('na véspera do fechamento, a fatura já sem projeção não se confirma nem tem o ✓, e se paga adiantada na tela dela', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-19T09:00:00'));
    await entrar(page, 'Ana');
    await expect(linha(page, 'Fatura Azul')).toContainText('fecha em 20/12');
    await expect(linha(page, 'Fatura Azul')).not.toContainText('projetada');
    await expect(marcar(page, 'Luz')).toHaveCount(1);
    await expect(marcar(page, 'Fatura Azul')).toHaveCount(0);
    await expect(confirmar(page, 'Fatura Azul')).toHaveCount(0);

    await abrir(page, 'Fatura Azul');
    await painel(page).getByLabel('Realizado').check();
    await salvar(page);
    await expect(linha(page, 'Fatura Azul')).toContainText('pago');
    expect((await lancamentos())['fatura-azul-2026-12']).toEqual({
      data: '2026-12-19', descricao: 'Fatura Azul', valorCentavos: -9000, status: 'realizado', natureza: 'fatura', origem: 'manual', conta: 'corrente', cartao: 'azul',
    });
  });

  test('o previsto que o aviso do banco pagou nesse meio-tempo continua pago', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(confirmar(page, 'Luz')).toHaveCount(1);
    // A tela ainda mostra o previsto: a leitura da transação fica presa até a baixa chegar ao servidor.
    const presas = await prender(context, /documents:batchGet/);
    await confirmar(page, 'Luz').click();
    const pago = { ...luz, data: '2026-12-10', valorCentavos: -21000, status: 'realizado' };
    await gravar(`${CASA}/transactions/luz`, pago);
    await presas.soltar();
    await expect(barra(page)).toContainText('Este previsto já foi pago, mudou ou foi apagado em outro aparelho. Nada foi salvo.');
    await expect(linha(page, 'Luz')).toContainText('pago');
    expect((await lancamentos()).luz).toEqual(pago);
  });

  test('o clique duplo grava uma vez, e não abre a linha nem a realiza', async ({ page, context }) => {
    let envios = 0;
    await context.route(/documents:commit/, (rota) => {
      envios++;
      return rota.continue();
    });
    await entrar(page, 'Ana');
    await confirmar(page, 'Luz').dblclick();
    await expect(linha(page, 'Luz')).toContainText('confirmado');
    await page.waitForTimeout(500);
    await expect(paineis(page)).toHaveCount(0);
    expect(envios).toBe(1);
    expect((await lancamentos()).luz).toEqual({ ...luz, valorConfirmado: true });
  });

  test('sem internet, nada muda, e vale na volta', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(linha(page, 'Luz')).toBeVisible();
    await context.setOffline(true);
    await confirmar(page, 'Luz').click();
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.');
    await expect(linha(page, 'Luz')).toContainText('pode mudar');
    await context.setOffline(false);
    await expect(page.getByText('Estes números são de antes de ela cair.')).toBeHidden({ timeout: 20_000 });
    expect((await lancamentos()).luz).toEqual(luz);
    await barra(page).getByRole('button', { name: 'Fechar' }).click();
    await confirmar(page, 'Luz').click();
    await expect(linha(page, 'Luz')).toContainText('confirmado');
  });

  for (const largura of [1280, 1050, 1049, 360]) {
    test(`os dois botões cabem na lista em ${largura} px, com valores de milhões`, async ({ page }, info) => {
      await gravar(`${CASA}/transactions/luz`, { ...luz, descricao: 'Reforma do apartamento', valorCentavos: -123456789 });
      await gravar(`${CASA}/anchors/conta-corrente-2026-12-08`, { conta: 'corrente', data: '2026-12-08', valorCentavos: 987654321 });
      await page.setViewportSize({ width: largura, height: 740 });
      await entrar(page, 'Ana');
      await expect(confirmar(page, 'Reforma do apartamento')).toBeVisible();
      await page.screenshot({ path: info.outputPath(`confirmar-${largura}.png`) });
      expect(await cabe(page)).toBe(true);
      const [doValor, doCadeado, doV] = await Promise.all(
        [linha(page, 'Reforma').locator('.valor'), confirmar(page, 'Reforma do apartamento'), marcar(page, 'Reforma do apartamento')].map(
          (l) => l.boundingBox(),
        ),
      );
      if (!doValor || !doCadeado || !doV) throw new Error('falta um dos três na tela');
      const largo = largura >= 1050 ? 48 : 40;
      expect([doCadeado.width, doCadeado.height, doV.width, doV.height]).toEqual([largo, 48, largo, 48]);
      expect(doCadeado.x).toBeGreaterThanOrEqual(doValor.x + doValor.width);
      expect(doV.x).toBeGreaterThanOrEqual(doCadeado.x + doCadeado.width);
      // O quadro esconde o que passa dele.
      expect(await page.locator('.quadro').evaluate((q) => q.scrollWidth <= q.clientWidth)).toBe(true);
    });
  }
});

test.describe('a categoria nova, pelo formulário', () => {
  const categorias = () => lerColecao(`${CASA}/categories`);
  const DA_CASA = { casa: { nome: 'Casa', arquivada: false }, feira: { nome: 'Feira', mae: 'casa', arquivada: false } };
  const escolhida = (page: Page) => painel(page).getByLabel('Categoria', { exact: true }).locator('option:checked');

  /** Abre o cadastro por cima do formulário, preenche os [campos], salva e devolve o id da categoria criada. */
  async function cadastrar(page: Page, campos: Record<string, string>) {
    const abertos = await paineis(page).count();
    const antes = Object.keys(await categorias());
    await botao(page, 'Nova categoria').click();
    await expect(paineis(page)).toHaveCount(abertos + 1);
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('Nova categoria');
    await expect(painel(page).getByLabel('Nome')).toBeFocused();
    await preencher(page, campos);
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(abertos);
    // O Salvar do lançamento fica no lugar do da categoria.
    await passarOToqueDuplo(page);
    const novas = Object.keys(await categorias()).filter((id) => !antes.includes(id));
    expect(novas).toHaveLength(1);
    return novas[0];
  }

  test('fica escolhida no lançamento novo, com o que já foi digitado, e só o Salvar o grava', async ({ page }) => {
    await entrar(page, 'Ana');
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await preencher(page, { Valor: '80', Descrição: 'Cinema', Conta: 'Carteira' });
    const lazer = await cadastrar(page, { Nome: '  Lazer ' });
    expect((await categorias())[lazer]).toEqual({ nome: 'Lazer', arquivada: false });
    await expect(escolhida(page)).toHaveText('Lazer');
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('80');
    await expect(painel(page).getByLabel('Descrição')).toHaveValue('Cinema');
    await expect(painel(page).getByLabel('Conta')).toHaveValue('carteira');
    expect(await lancamentos()).toEqual({ mercado, luz });
    await salvar(page);
    expect(await oNovo(lancamentos, ['mercado', 'luz'])).toEqual({
      ...mercado, descricao: 'Cinema', valorCentavos: -8000, conta: 'carteira', categoria: lazer,
    });
  });

  test('a subcategoria troca a categoria do previsto, e a do push também', async ({ page }) => {
    const pix = { ...mercado, descricao: 'Pix enviado', origem: 'captura', captura: 'x1' };
    await gravar(`${CASA}/captures/x1`, { pacote: 'banco', texto: 'aviso' });
    await gravar(`${CASA}/transactions/cap-x1`, pix);
    await entrar(page, 'Ana');
    await abrir(page, 'Luz');
    const energia = await cadastrar(page, { Nome: 'Energia', 'Dentro de': 'Casa' });
    expect((await categorias())[energia]).toEqual({ nome: 'Energia', mae: 'casa', arquivada: false });
    await expect(escolhida(page)).toHaveText('Casa › Energia');
    await salvar(page);
    await abrir(page, 'Pix enviado');
    const reparo = await cadastrar(page, { Nome: 'Reparo', 'Dentro de': 'Casa' });
    await salvar(page);
    expect(await lancamentos()).toEqual({ mercado, luz: { ...luz, categoria: energia }, 'cap-x1': { ...pix, categoria: reparo } });
  });

  test('na compra, por cima da fatura', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Loja' }).click();
    await expect(paineis(page)).toHaveCount(2);
    const roupa = await cadastrar(page, { Nome: 'Roupa' });
    await expect(escolhida(page)).toHaveText('Roupa');
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    await expect(painel(page).getByRole('listitem').filter({ hasText: 'Loja' })).toContainText('Roupa');
    expect((await compras()).loja).toEqual({ ...loja, categoria: roupa });
  });

  test('o Voltar e o Esc fecham só ela, e nada é gravado', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await preencher(page, { Valor: '60', Categoria: 'Casa' });
    for (const fechar of [() => page.goBack(), () => page.keyboard.press('Escape'), () => botao(page, 'Cancelar').click()]) {
      await botao(page, 'Nova categoria').click();
      await expect(paineis(page)).toHaveCount(2);
      await preencher(page, { Nome: 'Desistida' });
      await fechar();
      await expect(paineis(page)).toHaveCount(1);
      await expect(botao(page, 'Nova categoria')).toBeFocused();
      await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('60');
      await expect(escolhida(page)).toHaveText('Casa');
      await passarOToqueDuplo(page);
    }
    expect(await categorias()).toEqual(DA_CASA);
    expect(await lancamentos()).toEqual({ mercado, luz });
  });

  test('com o nome de outra do mesmo nível, ela é recusada, e o digitado fica', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await botao(page, 'Nova categoria').click();
    await preencher(page, { Nome: 'casa' });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('Já existe uma categoria com este nome no mesmo nível.');
    await expect(painel(page).getByLabel('Nome')).toHaveValue('casa');
    expect(await categorias()).toEqual(DA_CASA);
  });

  test('sem internet, os dois formulários ficam com o digitado, e vale na volta', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await preencher(page, { Valor: '60' });
    await botao(page, 'Nova categoria').click();
    await preencher(page, { Nome: 'Lazer' });
    await context.setOffline(true);
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('Sem conexão. Nada foi salvo.');
    await expect(painel(page).getByLabel('Nome')).toHaveValue('Lazer');
    expect(await categorias()).toEqual(DA_CASA);
    await context.setOffline(false);
    await expect(async () => {
      if ((await paineis(page).count()) === 2) await botao(page, 'Salvar').click();
      await expect(paineis(page)).toHaveCount(1, { timeout: 2_000 });
    }).toPass({ timeout: 25_000 });
    expect(Object.values(await categorias())).toContainEqual({ nome: 'Lazer', arquivada: false });
    await expect(escolhida(page)).toHaveText('Lazer');
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('60');
  });

  test('fechada no meio do envio, ela não troca a que se escolheu nesse meio-tempo', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await botao(page, 'Nova categoria').click();
    await preencher(page, { Nome: 'Lazer' });
    const presas = await prender(context, /documents:commit/);
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('button', { name: 'Salvando…' })).toBeVisible();
    await page.goBack();
    await expect(paineis(page)).toHaveCount(1);
    await preencher(page, { Categoria: 'Casa' });
    await presas.soltar();
    await expect(painel(page).getByLabel('Categoria', { exact: true }).locator('option')).toContainText(['Lazer']);
    await expect(escolhida(page)).toHaveText('Casa');
  });

  test('o campo nunca mostra a categoria nova como não encontrada', async ({ page }) => {
    await entrar(page, 'Ana');
    await page.getByRole('button', { name: 'Adicionar' }).click();
    // Tudo o que o campo mostra, a cada mudança da página.
    await page.evaluate(() => {
      const vistos = new Set<string>();
      Object.assign(window, { vistos });
      new MutationObserver(() => {
        for (const s of document.querySelectorAll('select')) vistos.add(s.selectedOptions[0]?.textContent ?? '');
      }).observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
    });
    for (let i = 0; i < 8; i++) {
      await cadastrar(page, { Nome: `Nova ${i}` });
      await expect(escolhida(page)).toHaveText(`Nova ${i}`);
    }
    const vistos = await page.evaluate(() => [...(window as unknown as { vistos: Set<string> }).vistos]);
    expect(vistos).toContain('Nova 7');
    expect(vistos).not.toContain('(não encontrado)');
  });
});

test.describe('a fatura', () => {
  const gravada = {
    data: '2026-12-28', descricao: 'Fatura Azul', valorCentavos: -9550, status: 'previsto', natureza: 'fatura', origem: 'manual', conta: 'corrente', cartao: 'azul',
  };

  test('aceita o valor do banco e volta às compras, com Desfazer', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('90,00');
    await expect(botao(page, 'Voltar às compras')).toHaveCount(0);
    // Sem mudança, nada é gravado.
    await salvar(page);
    expect(Object.keys(await lancamentos())).toHaveLength(2);

    await abrir(page, 'Fatura Azul');
    await preencher(page, { Valor: '95,50' });
    await salvar(page);
    expect((await lancamentos())['fatura-azul-2026-12']).toEqual(gravada);
    await expect(linha(page, 'Fatura Azul')).toContainText(reais(-9550));

    await abrir(page, 'Fatura Azul');
    await expect(painel(page)).toContainText('Valor gravado: a compra nova e o estorno deste ciclo não mudam mais a fatura.');
    await botao(page, 'Voltar às compras').click();
    await expect(barra(page)).toContainText('A fatura voltou à soma das compras.');
    await expect(linha(page, 'Fatura Azul')).toContainText('projetada');
    expect(Object.keys(await lancamentos())).toHaveLength(2);
    await desfazer(page);
    await expect(linha(page, 'Fatura Azul')).toContainText(reais(-9550));
    expect((await lancamentos())['fatura-azul-2026-12']).toEqual(gravada);
  });

  test('a soma que já é o valor do banco confirma a fatura', async ({ page }) => {
    const marca = painel(page).getByLabel('É o valor do banco');
    await entrar(page, 'Ana');
    await expect(linha(page, 'Fatura Azul')).toContainText('pode mudar');
    await abrir(page, 'Fatura Azul');
    await expect(marca).not.toBeChecked();
    // O valor trocado já é o do banco, e a paga não muda mais: nos dois a marca sai.
    await preencher(page, { Valor: '95' });
    await expect(marca).toHaveCount(0);
    await preencher(page, { Valor: '90' });
    await painel(page).getByLabel('Realizado').check();
    await expect(marca).toHaveCount(0);
    await painel(page).getByLabel('Previsto').check();
    await marca.check();
    await salvar(page);
    expect((await lancamentos())['fatura-azul-2026-12']).toEqual({ ...gravada, valorCentavos: -9000 });
    await expect(linha(page, 'Fatura Azul')).toContainText('confirmado');
    await abrir(page, 'Fatura Azul');
    await expect(marca).toHaveCount(0);
  });

  test('a data sozinha não grava a fatura, que ficaria confirmada sem o valor do banco', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await preencher(page, { Data: '2026-12-29' });
    await botao(page, 'Salvar').click();
    await expect(painel(page)).toContainText('Para mudar a data, ponha o valor do banco.');
    expect(Object.keys(await lancamentos())).toHaveLength(2);
    await painel(page).getByLabel('É o valor do banco').check();
    await salvar(page);
    expect((await lancamentos())['fatura-azul-2026-12']).toEqual({ ...gravada, valorCentavos: -9000, data: '2026-12-29' });
  });

  test('na tela baixa, a recusa aparece sem rolar, por mais compras que haja, e a barra não a cobre', async ({ page }) => {
    await gravar(`${CASA}/purchases/livraria`, { ...loja, descricao: 'Livraria', valorCentavos: -3000 });
    await gravar(`${CASA}/purchases/padaria`, { ...loja, descricao: 'Padaria', valorCentavos: -1000 });
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Padaria' }).click();
    await botao(page, 'Apagar').click();
    await expect(paineis(page)).toHaveCount(1);
    await expect(barra(page)).toContainText('Desfazer');
    await preencher(page, { Data: '2026-12-29' });
    await recusaAVista(page, 'Para mudar a data, ponha o valor do banco. Se ele é esta soma, marque "É o valor do banco".');
    await expect(barra(page)).toContainText('Desfazer');
    expect(Object.keys(await lancamentos())).toHaveLength(2);
  });

  test('marcada como realizada antes do vencimento, sai hoje', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await expect(painel(page).getByLabel('Data')).toHaveValue('2026-12-28');
    await painel(page).getByLabel('Realizado').check();
    await expect(painel(page).getByLabel('Data')).toHaveValue('2026-12-10');
    await salvar(page);
    expect((await lancamentos())['fatura-azul-2026-12']).toEqual({ ...gravada, valorCentavos: -9000, status: 'realizado', data: '2026-12-10' });
  });

  test('a compra se abre por cima, e a mudança dela aparece no valor da fatura', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Loja' }).click();
    await expect(paineis(page)).toHaveCount(2);
    await expect(painel(page).getByRole('heading')).toHaveText('Loja');
    await preencher(page, { Valor: '80' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('80,00');
    expect((await compras()).loja).toEqual({ ...loja, valorCentavos: -8000 });
  });

  test('a última compra apagada leva a fatura junto, e o Desfazer traz as duas', async ({ page }) => {
    await gravar(`${CASA}/purchases/outra`, { ...loja, descricao: 'Outra' });
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Outra' }).click();
    await botao(page, 'Apagar').click();
    // Ainda há compra: a fatura continua aberta, e a barra aparece nela.
    await expect(paineis(page)).toHaveCount(1);
    await expect(painel(page).locator('.barra')).toContainText('Compra apagada.');
    await painel(page).getByRole('button', { name: 'Loja' }).click();
    await botao(page, 'Apagar').click();
    await expect(paineis(page)).toHaveCount(0);
    await expect(linha(page, 'Fatura Azul')).toHaveCount(0);
    expect(await compras()).toEqual({});
    await desfazer(page);
    await expect(linha(page, 'Fatura Azul')).toHaveCount(1);
    expect(await compras()).toEqual({ loja });
    expect(page.url()).toBe('http://127.0.0.1:5000/');
  });

  test('o estorno que o aviso do banco marca com o formulário aberto continua ao salvar a categoria', async ({ page }) => {
    const doPush = { ...loja, descricao: 'Farmácia', origem: 'captura', captura: 'x2' };
    await gravar(`${CASA}/purchases/cap-x2`, doPush);
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Farmácia' }).click();
    await expect(painel(page).getByLabel('Estornada')).not.toBeChecked();
    await gravar(`${CASA}/purchases/cap-x2`, { ...doPush, estornadaEm: '2026-12-10' });
    await expect(painel(page).getByLabel('Data do estorno')).toHaveValue('2026-12-10');
    await preencher(page, { Categoria: 'casa' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await compras())['cap-x2']).toEqual({ ...doPush, categoria: 'casa', estornadaEm: '2026-12-10' });
  });

  test('marcar e desmarcar o estorno por engano não apaga o que o aviso do banco marca', async ({ page }) => {
    const doPush = { ...loja, descricao: 'Farmácia', origem: 'captura', captura: 'x2' };
    await gravar(`${CASA}/purchases/cap-x2`, doPush);
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Farmácia' }).click();
    await passarOToqueDuplo(page);
    await painel(page).getByLabel('Estornada').check();
    await expect(painel(page).getByLabel('Data do estorno')).toHaveValue('2026-12-10');
    // O aviso chega com a marca do engano ainda na tela.
    await gravar(`${CASA}/purchases/cap-x2`, { ...doPush, estornadaEm: '2026-12-09' });
    await page.waitForTimeout(1_000);
    await expect(painel(page).getByLabel('Data do estorno')).toHaveValue('2026-12-10');
    // Desfeito o engano, aparece o estorno do aviso.
    await painel(page).getByLabel('Estornada').click();
    await expect(painel(page).getByLabel('Data do estorno')).toHaveValue('2026-12-09');
    await preencher(page, { Categoria: 'casa' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await compras())['cap-x2']).toEqual({ ...doPush, categoria: 'casa', estornadaEm: '2026-12-09' });
  });

  test('a data nova que passa do estorno marcado com o formulário aberto é recusada com o motivo', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Loja' }).click();
    await gravar(`${CASA}/purchases/loja`, { ...loja, estornadaEm: '2026-12-05' });
    await expect(painel(page).getByLabel('Estornada')).toBeChecked();
    await preencher(page, { Data: '2026-12-08' });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('O estorno não pode ser de antes da compra.');
    await preencher(page, { Data: '2026-12-01' });
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await compras()).loja).toEqual({ ...loja, data: '2026-12-01', estornadaEm: '2026-12-05' });
  });

  test('desmarcar o estorno depois da resposta perdida o tira do servidor', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Loja' }).click();
    await passarOToqueDuplo(page);
    await painel(page).getByLabel('Estornada').check();
    // O servidor grava, e a resposta não volta.
    await context.route(/documents:commit/, async (rota) => {
      await rota.fetch();
      await rota.abort();
    });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toContainText('não dá para saber se salvou', { timeout: 15_000 });
    expect((await compras()).loja).toEqual({ ...loja, estornadaEm: '2026-12-10' });
    await context.unroute(/documents:commit/);
    await painel(page).getByLabel('Estornada').uncheck();
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await compras()).loja).toEqual(loja);
  });

  test('a compra que não se repete sai da média pela lista de onde a estimativa vem, e continua na fatura', async ({ page }) => {
    const doPush = { ...loja, descricao: 'Farmácia', valorCentavos: -3000, origem: 'captura', captura: 'x2' };
    await gravar(`${CASA}/purchases/cap-x2`, doPush);
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    const conta = painel(page).locator('.aoFechar dd');
    await expect(conta).toHaveText([12000, 6750, 18750].map(reais));
    await painel(page).getByRole('button', { name: 'Estimativa até 19/12' }).first().click();
    await expect(painel(page).getByRole('heading', { level: 2 })).toHaveText('De onde vem a estimativa');
    await expect(painel(page)).toContainText(`${reais(750)} por dia: ${reais(12000)} em 2 compras, de 25/11 a 10/12 (16 dias).`);
    const naMedia = painel(page).getByRole('listitem');
    await expect(naMedia).toHaveText([`Loja25/11/2026${reais(-9000)}`, `Farmácia25/11/2026 · push${reais(-3000)}`]);

    const marcar = async (nome: string, valor: boolean) => {
      await passarOToqueDuplo(page);
      await painel(page).getByRole('button', { name: nome, exact: true }).click();
      await passarOToqueDuplo(page);
      await painel(page).getByLabel('Não contar na média').setChecked(valor);
      await botao(page, 'Salvar').click();
    };
    await marcar('Loja', true);
    await expect(paineis(page)).toHaveCount(2);
    await expect(naMedia).toHaveText([`Farmácia25/11/2026 · push${reais(-3000)}`]);
    expect((await compras()).loja).toEqual({ ...loja, foraDaMedia: true });

    // Sem nenhuma na média, a lista dela se fecha, e a fatura volta a ser só a soma das compras.
    await marcar('Farmácia', true);
    await expect(paineis(page)).toHaveCount(1);
    await expect(conta).toHaveCount(0);
    expect((await compras())['cap-x2']).toEqual({ ...doPush, foraDaMedia: true });
    await expect(painel(page).getByRole('listitem')).toHaveText([
      `Farmácia25/11/2026 · push · fora da média${reais(-3000)}`,
      `Loja25/11/2026 · fora da média${reais(-9000)}`,
    ]);
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('120,00');

    await marcar('Farmácia', false);
    await expect(conta).toHaveText([12000, 1687, 13687].map(reais));
    expect((await compras())['cap-x2']).toEqual(doPush);

    // A parcelada nunca conta: a marca some com as parcelas e não vai junto.
    await passarOToqueDuplo(page);
    await painel(page).getByRole('button', { name: 'Loja', exact: true }).click();
    await expect(painel(page).getByLabel('Não contar na média')).toBeChecked();
    await preencher(page, { Parcelas: '2' });
    await expect(painel(page).getByLabel('Não contar na média')).toHaveCount(0);
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await compras()).loja).toEqual({ ...loja, parcelas: 2 });
  });

  test('o formulário aberto pela média fica quando a estimativa some, e só depois dele a média se fecha', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Estimativa até 19/12' }).last().click();
    await painel(page).getByRole('button', { name: 'Loja', exact: true }).click();
    await expect(paineis(page)).toHaveCount(3);
    await preencher(page, { Descrição: 'Loja da esquina' });
    // Em outro aparelho, a única compra da média sai dela.
    await gravar(`${CASA}/purchases/loja`, { ...loja, foraDaMedia: true });
    await expect(page.locator('.aoFechar')).toHaveCount(0);
    await expect(painel(page).getByLabel('Descrição', { exact: true })).toHaveValue('Loja da esquina');
    await passarOToqueDuplo(page);
    await botao(page, 'Cancelar').click();
    await expect(paineis(page)).toHaveCount(1);
    await expect(painel(page).getByRole('heading', { name: 'Fatura Azul' })).toBeVisible();
    // Os dois que se fecharam saíram também do histórico: a compra volta a abrir, e cada Voltar fecha um painel.
    await passarOToqueDuplo(page);
    await painel(page).getByRole('button', { name: 'Loja', exact: true }).click();
    await expect(paineis(page)).toHaveCount(2);
    await page.goBack();
    await expect(paineis(page)).toHaveCount(1);
    await page.goBack();
    await expect(paineis(page)).toHaveCount(0);
  });

  test('o crédito de estorno maior que as compras entra na conta do ao fechar com o sinal dele', async ({ page }) => {
    // Em 36 dias, a média é de R$ 2,50. A comprada em 05/11 está na fatura que já fechou, e o crédito dela, na aberta.
    const estornada = { ...loja, data: '2026-11-05', descricao: 'Sofá', valorCentavos: -10000, estornadaEm: '2026-12-05' };
    await gravar(`${CASA}/purchases/sofa`, estornada);
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    const conta = painel(page).locator('.aoFechar dd');
    await expect(conta).toHaveText([-1000, 2250, 1250].map(reais));
    await expect(conta).toHaveClass(['entra', 'noLaranja', 'noLaranja']);
    await expect(painel(page).getByRole('listitem').last()).toContainText(reais(-2250));
  });

  test('o estorno risca a compra, ou vira crédito quando a fatura já fechou', async ({ page }) => {
    const doPush = { ...loja, data: '2026-11-18', descricao: 'Farmácia', origem: 'captura', captura: 'x2' };
    await gravar(`${CASA}/purchases/cap-x2`, doPush);
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Loja' }).click();
    await passarOToqueDuplo(page);
    await painel(page).getByLabel('Estornada').check();
    await expect(painel(page).getByLabel('Data do estorno')).toHaveValue('2026-12-10');
    await expect(painel(page)).toContainText('A compra fica riscada e sai da soma da fatura.');
    await preencher(page, { 'Data do estorno': '2026-11-24' });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('O estorno não pode ser de antes da compra.');
    await preencher(page, { 'Data do estorno': '2026-12-10' });
    await botao(page, 'Salvar').click();
    await expect(painel(page).locator('s').first()).toHaveText('Loja');
    expect((await compras()).loja).toEqual({ ...loja, estornadaEm: '2026-12-10' });
    await botao(page, 'Cancelar').click();

    await page.getByRole('button', { name: 'Mês anterior' }).click();
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Farmácia' }).click();
    await expect(painel(page)).toContainText('aqui mudam só o nome do lugar, a categoria, o estorno e a marca da média');
    await passarOToqueDuplo(page);
    await painel(page).getByLabel('Estornada').check();
    await expect(painel(page)).toContainText(/já tinha fechado nesse dia: o crédito de R\$\s90,00 entra na que vence em 28\/12\/2026/);
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await compras())['cap-x2']).toEqual({ ...doPush, estornadaEm: '2026-12-10' });
    await painel(page).getByRole('button', { name: 'Farmácia' }).click();
    await passarOToqueDuplo(page);
    await painel(page).getByLabel('Estornada').uncheck();
    await botao(page, 'Salvar').click();
    await expect(paineis(page)).toHaveCount(1);
    expect((await compras())['cap-x2']).toEqual(doPush);
  });
});

test.describe('quando a gravação falha', () => {
  const realizarLuz = (page: Page) => page.getByRole('button', { name: 'Marcar como realizado: Luz' });
  const COMECO = { mercado, luz };

  test('sem internet, a tela diz que não salvou, e nada se grava sozinho na volta', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await context.setOffline(true);
    await preencher(page, { Valor: '60' });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('Sem conexão. Nada foi salvo.');
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('60');
    await botao(page, 'Apagar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('Sem conexão. Nada foi apagado.');
    await botao(page, 'Cancelar').click();
    await realizarLuz(page).click();
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.');
    await expect(linha(page, 'Mercado')).toContainText(reais(-5000));
    await expect(linha(page, 'Luz')).toContainText('a pagar');

    await context.setOffline(false);
    await expect(page.getByText('Estes números são de antes de ela cair.')).toBeHidden({ timeout: 20_000 });
    await page.waitForTimeout(3_000);
    expect(await lancamentos()).toEqual(COMECO);
    await barra(page).getByRole('button', { name: 'Fechar' }).click();
    await realizarLuz(page).click();
    await expect(linha(page, 'Luz')).toContainText('pago');
  });

  test('sem internet, o Desfazer diz que não desfez, e vale na volta', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await botao(page, 'Apagar').click();
    await expect(barra(page)).toContainText('Lançamento apagado.');
    await context.setOffline(true);
    await desfazer(page);
    await expect(barra(page)).toContainText('Sem conexão. Nada foi desfeito.');
    await context.setOffline(false);
    await desfazer(page);
    await expect(barra(page)).toBeEmpty();
    expect(await lancamentos()).toEqual(COMECO);
  });

  test('a conexão que trava antes do envio não grava, nem depois do prazo', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await preencher(page, { Valor: '60' });
    const presas = await prender(context, /documents:batchGet/);
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('button', { name: 'Salvando…' })).toBeDisabled();
    await expect(painel(page).getByLabel('Valor', { exact: true })).toBeDisabled();
    await expect(painel(page).getByRole('alert')).toHaveText('Sem conexão. Nada foi salvo.', { timeout: 15_000 });
    await presas.soltar();
    await page.waitForTimeout(2_000);
    expect(await lancamentos()).toEqual(COMECO);
    await salvar(page);
    expect((await lancamentos()).mercado).toEqual({ ...mercado, valorCentavos: -6000 });
  });

  test('a conexão que trava também impede o ✓, o Apagar e o Desfazer', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await expect(linha(page, 'Luz')).toBeVisible();
    const presas = await prender(context, /documents:batchGet/);
    await realizarLuz(page).click();
    await expect(realizarLuz(page)).toBeDisabled();
    await abrir(page, 'Mercado');
    await botao(page, 'Apagar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('Sem conexão. Nada foi apagado.', { timeout: 15_000 });
    await botao(page, 'Cancelar').click();
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.');
    await expect(realizarLuz(page)).toBeEnabled();
    await presas.soltar();
    expect(await lancamentos()).toEqual(COMECO);

    await abrir(page, 'Mercado');
    await botao(page, 'Apagar').click();
    const oDesfazer = barra(page).getByRole('button', { name: 'Desfazer' });
    await expect(oDesfazer).toBeVisible();
    const deNovo = await prender(context, /documents:batchGet/);
    await passarOToqueDuplo(page);
    await oDesfazer.click();
    await expect(barra(page)).toContainText('Desfazendo…');
    await expect(barra(page)).toContainText('Sem conexão. Nada foi desfeito.', { timeout: 15_000 });
    await deNovo.soltar();
    expect(await lancamentos()).toEqual({ luz });
    await oDesfazer.click();
    await expect(barra(page)).toBeEmpty();
    expect(await lancamentos()).toEqual(COMECO);
  });

  test('a resposta perdida diz que não sabe, e salvar de novo deixa um só', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await preencher(page, { Valor: '10', Descrição: 'Feira' });
    // O servidor grava, e a resposta não volta.
    await context.route(/documents:commit/, async (rota) => {
      await rota.fetch();
      await rota.abort();
    });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText(
      'O servidor não respondeu, e não dá para saber se salvou. Tente de novo: nada se repete.',
      { timeout: 15_000 },
    );
    await oNovo(lancamentos, ['mercado', 'luz']);
    // Virar compra agora deixaria o lançamento e a compra.
    await expect(painel(page).getByLabel('Cartão', { exact: true })).toBeDisabled();
    await context.unroute(/documents:commit/);
    await preencher(page, { Valor: '12' });
    await salvar(page);
    expect(await oNovo(lancamentos, ['mercado', 'luz'])).toMatchObject({ descricao: 'Feira', valorCentavos: -1200 });
    await expect(linha(page, 'Feira')).toHaveCount(1);
  });

  test('a recusa do servidor é dita, e nada muda', async ({ page }) => {
    await entrar(page, 'Ana');
    await expect(linha(page, 'Mercado')).toBeVisible();
    await trocarRegras(SO_LEITURA);
    await abrir(page, 'Mercado');
    await preencher(page, { Valor: '60' });
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('O servidor recusou. Nada foi salvo.');
    await botao(page, 'Apagar').click();
    await expect(painel(page).getByRole('alert')).toHaveText('O servidor recusou. Nada foi apagado.');
    await botao(page, 'Cancelar').click();
    await realizarLuz(page).click();
    await expect(barra(page)).toContainText('O servidor recusou. Nada foi salvo.');
    expect(await lancamentos()).toEqual(COMECO);

    await trocarRegras();
    await abrir(page, 'Mercado');
    await botao(page, 'Apagar').click();
    await expect(barra(page)).toContainText('Lançamento apagado.');
    await trocarRegras(SO_LEITURA);
    await desfazer(page);
    await expect(barra(page)).toContainText('O servidor recusou. Nada foi desfeito.');
    expect(await lancamentos()).toEqual({ luz });
  });

  test('o painel fechado no meio do envio não o interrompe, e a falha aparece na barra', async ({ page, context }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await preencher(page, { Valor: '60' });
    const presas = await prender(context, /documents:batchGet/);
    await botao(page, 'Salvar').click();
    await expect(painel(page).getByRole('button', { name: 'Salvando…' })).toBeVisible();
    // O Esc não fecha enquanto salva, e o Voltar fecha sempre.
    await page.keyboard.press('Escape');
    await expect(paineis(page)).toHaveCount(1);
    await page.goBack();
    await expect(paineis(page)).toHaveCount(0);
    await expect(barra(page)).toContainText('Sem conexão. Nada foi salvo.', { timeout: 15_000 });
    await presas.soltar();
  });
});

test.describe('os painéis', () => {
  test('o Voltar fecha um por vez, e o Avançar não reabre', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await painel(page).getByRole('button', { name: 'Loja' }).click();
    await expect(paineis(page)).toHaveCount(2);
    await page.goBack();
    await expect(paineis(page)).toHaveCount(1);
    await expect(painel(page).getByRole('button', { name: 'Loja' })).toBeFocused();
    await page.goBack();
    await expect(paineis(page)).toHaveCount(0);
    await page.goForward();
    await page.waitForTimeout(500);
    await expect(paineis(page)).toHaveCount(0);
    // Depois do Avançar, abrir e fechar continuam valendo um passo cada.
    await abrir(page, 'Mercado');
    await page.goBack();
    await expect(paineis(page)).toHaveCount(0);
    await expect(linhas(page).first()).toBeVisible();
  });

  test('o clique fora fecha só a fatura em que nada mudou, e o Esc fecha sempre', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Fatura Azul');
    await page.mouse.click(20, 400);
    await expect(paineis(page)).toHaveCount(0);
    await abrir(page, 'Fatura Azul');
    await preencher(page, { Valor: '95' });
    await page.mouse.click(20, 400);
    await page.waitForTimeout(300);
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('95');
    await botao(page, 'Cancelar').click();
    await expect(paineis(page)).toHaveCount(0);
    await abrir(page, 'Mercado');
    await preencher(page, { Valor: '60' });
    await page.mouse.click(20, 400);
    await page.waitForTimeout(300);
    await expect(painel(page).getByLabel('Valor', { exact: true })).toHaveValue('60');
    await page.keyboard.press('Escape');
    await expect(paineis(page)).toHaveCount(0);
    await expect(linhas(page).getByRole('button', { name: 'Mercado', exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await page.mouse.click(20, 400);
    await page.waitForTimeout(300);
    await expect(paineis(page)).toHaveCount(1);
    expect(await lancamentos()).toEqual({ mercado, luz });
  });

  test('o duplo clique abre a fatura uma vez, e no ✓ não abre a linha', async ({ page }) => {
    await entrar(page, 'Ana');
    await linha(page, 'Fatura Azul').getByRole('cell').nth(1).dblclick();
    await page.waitForTimeout(500);
    await expect(paineis(page)).toHaveCount(1);
    await botao(page, 'Cancelar').click();
    await expect(paineis(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Marcar como realizado: Luz' }).dblclick();
    await expect(linha(page, 'Luz')).toContainText('pago');
    await page.waitForTimeout(500);
    await expect(paineis(page)).toHaveCount(0);
  });

  test('a página recarregada com o formulário aberto volta sem ele', async ({ page }) => {
    await entrar(page, 'Ana');
    await abrir(page, 'Mercado');
    await page.reload();
    await expect(linha(page, 'Mercado')).toBeVisible();
    await expect(paineis(page)).toHaveCount(0);
    await abrir(page, 'Mercado');
    await botao(page, 'Cancelar').click();
    await expect(paineis(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: mesPorExtenso('2026-12') })).toBeVisible();
  });
});

for (const largura of [1280, 360]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`os formulários cabem em ${largura} px, no tema ${tema}`, async ({ page }, info) => {
      const comprido = 'ContaDeNomeCompridoSemEspaçoNenhumParaCaberNaTelaDoCelular123456789';
      await gravar(`${CASA}/accounts/comprida`, { nome: comprido, tipo: 'caixa', titular: 'p1', arquivada: false, fluxoDeCaixa: true });
      await gravar(`${CASA}/purchases/loja`, { ...loja, descricao: comprido });
      const foto = (nome: string) => page.screenshot({ path: info.outputPath(`${nome}-${largura}-${tema}.png`) });
      await page.setViewportSize({ width: largura, height: 740 });
      await page.emulateMedia({ colorScheme: tema });
      await entrar(page, 'Ana');
      await expect(linha(page, 'Mercado')).toBeVisible();
      await foto('lista');
      await page.getByRole('button', { name: 'Adicionar' }).click();
      await preencher(page, { Valor: '1.234,56', Descrição: comprido });
      await painel(page).getByLabel('Transferência').check();
      await preencher(page, { De: comprido, Para: 'Reserva (fora do fluxo)' });
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('transferencia');
      await painel(page).getByLabel('Despesa').check();
      await botao(page, 'Nova categoria').scrollIntoViewIfNeeded();
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('categoria');
      await botao(page, 'Nova categoria').click();
      await expect(paineis(page)).toHaveCount(2);
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('novaCategoria');
      await botao(page, 'Cancelar').click();
      await expect(paineis(page)).toHaveCount(1);
      await passarOToqueDuplo(page);
      await botao(page, 'Cancelar').click();
      await abrir(page, 'Fatura Azul');
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('fatura');
      await painel(page).getByRole('button', { name: 'Estimativa até 19/12' }).first().click();
      await expect(paineis(page)).toHaveCount(2);
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('media');
      await botao(page, 'Fechar').click();
      await expect(paineis(page)).toHaveCount(1);
      await passarOToqueDuplo(page);
      await painel(page).getByRole('button', { name: comprido }).click();
      await painel(page).getByLabel('Estornada').check();
      expect(await cabeNoPainel(page)).toBe(true);
      await foto('compra');
      await botao(page, 'Apagar').click();
      await expect(barra(page)).toContainText('Compra apagada.');
      expect(await cabe(page)).toBe(true);
      await foto('barra');
    });
  }
}
