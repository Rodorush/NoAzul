import { describe, expect, test } from 'vitest';
import { casaNoDia } from '../../regras/casaNoDia.ts';
import type { Conferencia } from '../../regras/conferencia.ts';
import type { ItemDaFatura } from '../../regras/faturas.ts';
import { fluxoDoMes, type LinhaDoFluxo } from '../../regras/fluxoDoMes.ts';
import type { MenorSaldo } from '../../regras/menorSaldo.ts';
import type { Cartao, Casa, Compra, Conta, Lancamento } from '../../regras/modelos.ts';
import { MOTIVOS } from '../../regras/pendente.ts';
import { nomesDe } from '../comum/opcoes.ts';
import {
  linhaNaTela,
  nomeDaEstimativa,
  nomeDoFinal,
  textoDaCaixa,
  textoDaConferencia,
  textoDaDiferenca,
  textoDaDiferencaTotal,
  textoDaEstimativa,
  textoDaMedia,
  textoDasDatas,
  textoDasSugestoes,
  textoDoChequeEspecial,
  textoDoItem,
  textoDoLimite,
  textoDoMenorSaldo,
  textoDoMotivo,
  textoDoValor,
  textoNoChequeEspecial,
  textoSemConferencia,
} from './textos.ts';

const HOJE = '2026-12-10';

/** O texto com o espaço comum no lugar do que não quebra a linha, que o formatador põe depois do "R$". */
const comum = (texto: string | null) => texto?.replaceAll('\u00a0', ' ') ?? null;

const conta = (id: string, nome: string, tipo: Conta['tipo'] = 'caixa'): Conta => ({
  id,
  nome,
  tipo,
  titular: 'p1',
  banco: null,
  arquivada: false,
  fluxoDeCaixa: tipo === 'caixa',
  mae: null,
  recebeCashback: false,
  chequeEspecialCentavos: null,
});

const lancamento = (id: string, valorCentavos: number, resto: Partial<Lancamento> = {}): Lancamento => ({
  id,
  data: '2026-12-12',
  descricao: id,
  valorCentavos,
  status: 'realizado',
  natureza: valorCentavos > 0 ? 'receita' : 'despesa',
  origem: 'manual',
  conta: null,
  categoria: null,
  contraConta: null,
  recorrencia: null,
  cartao: null,
  captura: null,
  valorConfirmado: false,
  ...resto,
});

const compra = (id: string, data: string, valorCentavos: number, resto: Partial<Compra> = {}): Compra => ({
  id,
  cartao: 'azul',
  final: null,
  data,
  descricao: id,
  valorCentavos,
  parcelas: 1,
  categoria: null,
  origem: 'manual',
  captura: null,
  estornadaEm: null,
  foraDaMedia: false,
  prevista: false,
  ...resto,
});

const azul: Cartao = {
  id: 'azul',
  nome: 'Azul',
  titular: 'p1',
  banco: null,
  finais: [],
  limiteCentavos: null,
  contaDebito: 'c1',
  diaFechamento: 20,
  diaVencimento: 28,
  arquivada: false,
};

const casa = (resto: Partial<Casa> = {}): Casa => ({
  pessoas: [],
  contas: [conta('c1', 'Corrente'), conta('c2', 'Carteira'), conta('r', 'Reserva', 'investimento')],
  cartoes: [azul],
  categorias: [
    { id: 't', nome: 'Transporte', mae: null, arquivada: false },
    { id: 'u', nome: 'Uber', mae: 't', arquivada: false },
    { id: 'o', nome: 'Solta', mae: 'sumiu', arquivada: false },
  ],
  nomesDosLugares: [],
  lancamentos: [],
  compras: [],
  recorrencias: [],
  ancoras: [],
  ...resto,
});

const nomes = nomesDe(casa());

const deLancamento = (linhas: LinhaDoFluxo[]) => linhas.filter((l) => l.lancamento !== null);

/** Os lançamentos de dezembro como a tela os mostra. */
function linhas(c: Casa, conta: string | null = null) {
  const { faturas, movimento } = casaNoDia(c, HOJE);
  const porId = new Map(faturas.map((f) => [f.id, f]));
  return deLancamento(fluxoDoMes(movimento, '2026-12', conta).linhas).map((l) => linhaNaTela(l, porId, nomes, HOJE));
}

describe('a linha do fluxo de caixa', () => {
  const detalhe = (l: Lancamento) => linhas(casa({ lancamentos: [l] }))[0].detalhe;

  test('diz o dia, a situação, a origem, a categoria e a conta', () => {
    expect(detalhe(lancamento('a', -100))).toBe('12/12 · pago');
    expect(detalhe(lancamento('a', 100, { origem: 'import' }))).toBe('12/12 · recebido · planilha');
    expect(detalhe(lancamento('a', -100, { origem: 'captura', categoria: 'u', conta: 'c1' }))).toBe(
      '12/12 · pago · push · Transporte › Uber · Corrente',
    );
    expect(detalhe(lancamento('a', -100, { status: 'previsto', recorrencia: 'r1', categoria: 't' }))).toBe(
      '12/12 · a pagar · pode mudar · recorrente · Transporte',
    );
    expect(detalhe(lancamento('a', 100, { status: 'previsto', conta: 'c2' }))).toBe('12/12 · a receber · pode mudar · Carteira');
    expect(detalhe(lancamento('a', 100, { status: 'previsto', valorConfirmado: true }))).toBe('12/12 · a receber · confirmado');
  });

  test('o cadastro que sumiu não deixa a linha sem resposta', () => {
    const sumida = { natureza: 'transferencia', conta: 'c1', contraConta: 'x' } as const;
    expect(detalhe(lancamento('a', -100, sumida))).toBe('12/12 · pago · Corrente → (não encontrado)');
    expect(detalhe(lancamento('a', -100, { conta: 'c1', categoria: 'x' }))).toBe('12/12 · pago · Corrente');
    expect(detalhe(lancamento('a', -100, { categoria: 'o' }))).toBe('12/12 · pago · (não encontrado) › Solta');
  });

  test('a transferência diz de onde e para onde, pelo sinal', () => {
    const t = { natureza: 'transferencia', conta: 'c1', contraConta: 'r' } as const;
    expect(detalhe(lancamento('a', -100, t))).toBe('12/12 · pago · Corrente → Reserva');
    expect(detalhe(lancamento('a', 100, t))).toBe('12/12 · recebido · Reserva → Corrente');
    expect(detalhe(lancamento('a', -100, { ...t, conta: null }))).toBe('12/12 · pago · Sem conta → Reserva');
  });

  test('na conta que recebe, a transferência entra com o mesmo sentido', () => {
    const pix = lancamento('a', -100, { natureza: 'transferencia', conta: 'c1', contraConta: 'c2' });
    const [linha] = linhas(casa({ lancamentos: [pix] }), 'c2');
    expect(linha).toMatchObject({ valor: 100, cor: 'entra', detalhe: '12/12 · recebido · Corrente → Carteira' });
  });

  test('em Todas, a transferência entre contas do fluxo não tem sinal nem cor, e o aporte tem', () => {
    const t = { natureza: 'transferencia', conta: 'c1' } as const;
    const lancamentos = [lancamento('a', -100, { ...t, contraConta: 'c2' }), lancamento('b', -100, { ...t, contraConta: 'r' })];
    const [pix, aporte] = linhas(casa({ lancamentos }));
    expect(pix).toMatchObject({ valor: 100, cor: undefined, detalhe: '12/12 · entre contas · Corrente → Carteira' });
    expect(aporte).toMatchObject({ valor: -100, cor: 'negativo', detalhe: '12/12 · pago · Corrente → Reserva' });
  });

  test('a fatura diz quando fecha e o que dela é estimativa', () => {
    const compras = [compra('a', '2026-11-25', -10000), compra('b', '2026-12-05', -5000)];
    const [aberta] = linhas(casa({ compras }));
    // 150,00 em 16 dias, de 25/11 a 10/12: em 9 dias, até a véspera do fechamento, são 84,37 a mais.
    expect(aberta).toMatchObject({ valor: -23437, ehFatura: true, fundo: 'podeMudar', conta: 'Corrente' });
    expect(comum(aberta.detalhe)).toBe('28/12 · a pagar · pode mudar · fecha em 20/12 · projetada, com R$ 150,00 em compras · Corrente');

    const { faturas, movimento } = casaNoDia(casa({ compras }), '2026-12-21');
    const [fechada] = deLancamento(fluxoDoMes(movimento, '2026-12').linhas);
    expect(linhaNaTela(fechada, new Map(faturas.map((f) => [f.id, f])), nomes, '2026-12-21').detalhe).toBe(
      '28/12 · a pagar · pode mudar · fechada em 20/12 · Corrente',
    );
  });

  test('a fatura com compras previstas diz quanto delas é gasto e quanto é previsto', () => {
    const prevista = compra('p', '2026-12-15', -2000, { prevista: true });
    const detalhe = (compras: Compra[]) => comum(linhas(casa({ compras }))[0].detalhe);
    expect(detalhe([compra('a', '2026-11-25', -10000), prevista])).toContain(' · projetada, com R$ 100,00 em compras e R$ 20,00 em previstas · ');
    // Sem compra feita, não há média, e a prevista ainda está na linha.
    expect(linhas(casa({ compras: [prevista] }))[0].valor).toBe(-2000);
    expect(detalhe([prevista])).toContain(' · projetada, com R$ 20,00 em previstas · ');
  });

  test('a fatura paga não fala mais do fechamento, e a importada, sem cartão, não abre', () => {
    const paga = lancamento('fatura-azul-2026-12', -9000, { natureza: 'fatura', cartao: 'azul', conta: 'c1' });
    expect(linhas(casa({ lancamentos: [paga] }))[0]).toMatchObject({ detalhe: '12/12 · pago · Corrente', ehFatura: true });
    const importada = lancamento('x', -9000, { natureza: 'fatura', origem: 'import' });
    expect(linhas(casa({ lancamentos: [importada] }))[0].ehFatura).toBe(false);
  });
});

describe('a fatura', () => {
  const compras = [compra('a', '2026-11-25', -10000), compra('b', '2026-12-05', -5000)];
  const [dezembro, janeiro] = casaNoDia(casa({ compras }), HOJE).faturas;

  test('as datas, a conta, o valor e a estimativa', () => {
    expect(textoDasDatas(dezembro, nomes, HOJE)).toBe('fecha em 20/12 · vence em 28/12/2026 · debitada em Corrente');
    expect(textoDoValor(dezembro)).toBe('A soma das compras. Troque pelo valor do banco quando ele for diferente.');
    expect([dezembro, janeiro].map(nomeDaEstimativa)).toEqual(['Estimativa até 19/12', 'Estimativa até 19/01']);
    expect(comum(textoDaEstimativa(dezembro.projecao!))).toBe('R$ 9,37 por dia nos 9 dias que faltam');
    expect(comum(textoDaEstimativa(janeiro.projecao!))).toBe('R$ 9,37 por dia nos 31 dias do ciclo');
  });

  test('a estimativa de um dia só fala no singular', () => {
    const umDia = { ...dezembro.projecao!, dias: 1 };
    expect(textoDaEstimativa(umDia)).toMatch(/ por dia no dia que falta$/);
    expect(textoDaEstimativa({ ...umDia, cicloInteiro: true })).toMatch(/ por dia no dia do ciclo$/);
  });

  test('a estimativa que para no limite do cartão diz isso', () => {
    const noLimite = { ...dezembro.projecao!, noLimite: true };
    expect(comum(textoDaEstimativa(noLimite))).toBe('R$ 9,37 por dia nos 9 dias que faltam, até o limite do cartão');
    expect(textoDaEstimativa({ ...noLimite, cicloInteiro: true })).toMatch(/ nos 9 dias do ciclo, até o limite do cartão$/);
  });

  test('a média diz o que se gastou, em quantas compras e em que dias', () => {
    expect(comum(textoDaMedia(dezembro.projecao!))).toBe('R$ 9,37 por dia: R$ 150,00 em 2 compras, de 25/11 a 10/12 (16 dias).');
    const [comUma] = casaNoDia(casa({ compras: [compras[0]] }), HOJE).faturas;
    expect(comum(textoDaMedia(comUma.projecao!))).toBe('R$ 6,25 por dia: R$ 100,00 em 1 compra, de 25/11 a 10/12 (16 dias).');
  });

  test('a gravada diz também quanto as compras somam', () => {
    const gravada = lancamento('fatura-azul-2026-12', -9000, { natureza: 'fatura', cartao: 'azul', conta: 'c1' });
    const [fatura] = casaNoDia(casa({ compras, lancamentos: [gravada] }), HOJE).faturas;
    expect(comum(textoDoValor(fatura))).toBe(
      'Valor gravado: a compra nova e o estorno deste ciclo não mudam mais a fatura. As compras somam R$ 150,00.',
    );
  });

  test('a compra diz a parcela, a origem, o estorno e a categoria, e o crédito, o dia dele e o texto do banco de quem tem nome', () => {
    const item = (c: Compra, resto: Partial<ItemDaFatura> = {}): ItemDaFatura => ({
      compra: c,
      parcela: 1,
      valorCentavos: c.valorCentavos,
      situacao: 'cobrado',
      data: c.data,
      ...resto,
    });
    const loja = compra('Loja', '2026-12-05', -5000, { origem: 'captura', categoria: 'u' });
    expect(textoDoItem(item(loja), nomes)).toEqual({ nome: 'Loja', detalhe: '05/12/2026 · push · Transporte › Uber' });
    expect(textoDoItem(item({ ...loja, parcelas: 10 }, { parcela: 2 }), nomes).nome).toBe('Loja 2/10');
    expect(textoDoItem(item({ ...loja, foraDaMedia: true }), nomes).detalhe).toBe('05/12/2026 · push · fora da média · Transporte › Uber');
    const estornada = { ...loja, estornadaEm: '2026-12-08' };
    expect(textoDoItem(item(estornada, { situacao: 'riscado' }), nomes).detalhe).toBe(
      '05/12/2026 · push · estornada em 08/12/2026 · Transporte › Uber',
    );
    expect(textoDoItem(item(estornada, { situacao: 'credito', data: '2026-12-08' }), nomes)).toEqual({
      nome: 'Estorno: Loja',
      detalhe: '08/12/2026',
    });
    // Com o nome dado ao lugar, o do banco vai no detalhe.
    const comNome = nomesDe(casa({ nomesDosLugares: [{ lugar: 'LOJA', nome: 'Loja da Ana' }] }));
    expect(textoDoItem(item({ ...loja, parcelas: 10 }, { parcela: 2 }), comNome)).toEqual({
      nome: 'Loja da Ana 2/10',
      detalhe: '05/12/2026 · push: Loja · Transporte › Uber',
    });
    expect(textoDoItem(item(estornada, { situacao: 'credito', data: '2026-12-08' }), comNome)).toEqual({
      nome: 'Estorno: Loja da Ana',
      detalhe: '08/12/2026 · push: Loja',
    });
    expect(textoDoItem(item({ ...loja, origem: 'manual' }), comNome).nome).toBe('Loja');
  });

  test('a compra prevista diz para quando e em qual final', () => {
    const c = compra('Anuidade', '2026-12-15', -2000, { prevista: true, categoria: 'u' });
    const item = (resto: Partial<Compra>): ItemDaFatura => ({ compra: { ...c, ...resto }, parcela: 1, valorCentavos: -2000, situacao: 'cobrado', data: c.data });
    expect(textoDoItem(item({}), nomes)).toEqual({ nome: 'Anuidade', detalhe: 'prevista para 15/12/2026 · Transporte › Uber' });
    expect(textoDoItem(item({ final: '1111', foraDaMedia: true }), nomes).detalhe).toBe(
      'prevista para 15/12/2026 · final 1111 · fora da média · Transporte › Uber',
    );
  });
});

test('o limite do cartão, com o disponível negativo quando o usado passa dele', () => {
  const uso = { limiteCentavos: 500000, usadoCentavos: 350000, disponivelCentavos: 150000 };
  expect(comum(textoDoLimite(uso))).toBe('Limite de R$ 5.000,00 · usado R$ 3.500,00 · disponível R$ 1.500,00');
  expect(comum(textoDoLimite({ ...uso, usadoCentavos: 510000, disponivelCentavos: -10000 }))).toContain('disponível -R$ 100,00');
});

test('a contagem das sugestões tem singular', () => {
  expect([1, 2].map(textoDasSugestoes)).toEqual(['1 categoria sugerida', '2 categorias sugeridas']);
});

/** A conferência a que cada teste muda só o que olha. */
const base: Conferencia = {
  hoje: '2026-12-10',
  contas: [],
  total: 0,
  conferidaEm: '2026-12-08',
  emDiasDiferentes: false,
  contasSemConferencia: 0,
  semConta: 0,
  realizadosSemConta: [],
  movidoHojeSemAncora: 0,
};

describe('a conferência', () => {
  test('no total', () => {
    expect(textoDaConferencia(base, null)).toBe('No banco hoje, pelo app. Conferido em 08/12.');
    expect(textoDaConferencia({ ...base, emDiasDiferentes: true }, null)).toBe(
      'No banco hoje, pelo app. Conferência mais antiga: 08/12.',
    );
    expect(textoDaConferencia({ ...base, conferidaEm: null }, null)).toBe('Nenhum saldo conferido');
  });

  test('numa conta, vale o dia dela, mesmo com as outras em dias diferentes', () => {
    const contas = [
      { conta: conta('c1', 'Corrente'), esperadoNoBanco: 0, conferidaEm: '2026-12-09', movidoHoje: 0 },
      { conta: conta('c2', 'Carteira'), esperadoNoBanco: null, conferidaEm: null, movidoHoje: 0 },
    ];
    expect(textoDaConferencia({ ...base, contas, emDiasDiferentes: true }, 'c1')).toBe('No banco hoje, pelo app. Conferido em 09/12.');
    expect(textoDaConferencia({ ...base, contas }, 'c2')).toBe('Esta conta ainda não foi conferida.');
  });

  test('o cheque especial é só da conta escolhida que o tem, com o disponível depois da primeira conferência', () => {
    const contas = [
      { conta: { ...conta('c1', 'Corrente'), chequeEspecialCentavos: 150000 }, esperadoNoBanco: -20000, conferidaEm: '2026-12-09', movidoHoje: 0 },
      { conta: conta('c2', 'Carteira'), esperadoNoBanco: 100, conferidaEm: '2026-12-09', movidoHoje: 0 },
      { conta: { ...conta('c3', 'Nova'), chequeEspecialCentavos: 100 }, esperadoNoBanco: null, conferidaEm: null, movidoHoje: 0 },
    ];
    const texto = (id: string | null) => textoDoChequeEspecial({ ...base, contas }, id);
    expect(comum(texto('c1') ?? '')).toBe('Cheque especial de R$ 1.500,00 · disponível R$ 1.300,00');
    expect(comum(texto('c3') ?? '')).toBe('Cheque especial de R$ 1,00');
    expect([texto('c2'), texto(null)]).toEqual([null, null]);
  });

  test('a diferença com o sinal dela, só quando há uma', () => {
    expect([0, null].map(textoDaDiferenca)).toEqual([null, null]);
    expect(comum(textoDaDiferenca(500) ?? '')).toBe('Diferença: +R$ 5,00');
    expect(comum(textoDaDiferenca(-500) ?? '')).toBe('Diferença: -R$ 5,00');
    expect([0, null].map(textoDaDiferencaTotal)).toEqual([null, null]);
    expect(comum(textoDaDiferencaTotal(500) ?? '')).toBe('Diferença no total: +R$ 5,00');
  });

  test('quantas contas faltam, só depois da primeira conferência', () => {
    expect(textoSemConferencia(base)).toBeNull();
    expect(textoSemConferencia({ ...base, contasSemConferencia: 1 })).toBe('1 conta sem conferência');
    expect(textoSemConferencia({ ...base, contasSemConferencia: 2 })).toBe('2 contas sem conferência');
    expect(textoSemConferencia({ ...base, conferidaEm: null, contasSemConferencia: 2 })).toBeNull();
  });
});

describe('o menor saldo', () => {
  const m = (saldoCentavos: number, data: string, primeiroNegativo: string | null): MenorSaldo => ({
    ate: '2027-01-31',
    menor: { data, saldoCentavos },
    primeiroNegativo,
  });
  const texto = (menor: MenorSaldo, noBanco: number | null) => comum(textoDoMenorSaldo(menor, HOJE, noBanco));

  test('cada forma do aviso', () => {
    expect(texto(m(-5000, HOJE, HOJE), -5000)).toBe('O fluxo de caixa já está em -R$ 50,00');
    expect(texto(m(-9000, '2026-12-20', HOJE), -5000)).toBe('O fluxo de caixa já está no vermelho e chega a -R$ 90,00 em 20/12');
    expect(texto(m(-5000, HOJE, HOJE), 1000)).toBe('O fluxo de caixa fica em -R$ 50,00 hoje, com o que falta pagar');
    expect(texto(m(-5000, '2026-12-20', '2026-12-20'), 1000)).toBe('O fluxo de caixa fica em -R$ 50,00 em 20/12');
    expect(texto(m(-183762, '2027-01-05', '2027-01-01'), 1000)).toBe(
      'O fluxo de caixa entra no vermelho em 01/01 e chega a -R$ 1.837,62 em 05/01',
    );
    expect(texto(m(-9000, '2026-12-20', HOJE), 1000)).toBe(
      'O fluxo de caixa entra no vermelho hoje e chega a -R$ 90,00 em 20/12',
    );
  });

  test('no vermelho, se ele cabe no cheque especial das contas', () => {
    const noCheque = (menor: MenorSaldo, chequeEspecialCentavos: number | null) => {
      const corrente = { ...conta('c1', 'Corrente'), chequeEspecialCentavos };
      const contas = [{ conta: corrente, esperadoNoBanco: 1000, conferidaEm: '2026-12-09', movidoHoje: 0 }];
      const t = textoNoChequeEspecial(menor, HOJE, { ...base, contas, total: 1000 });
      return t === null ? null : comum(t);
    };
    const vermelho = m(-5000, '2026-12-20', '2026-12-20');
    expect(noCheque(vermelho, 5000)).toBe('Cabe no cheque especial');
    expect(noCheque(vermelho, 3000)).toBe('Passa do cheque especial em R$ 20,00');
    expect(noCheque(vermelho, null)).toBeNull();
    expect(noCheque(m(5000, HOJE, null), 5000)).toBeNull();
  });

  test('sem vermelho, o menor saldo com o dia', () => {
    expect(texto(m(5000, HOJE, null), 5000)).toBe('Não fica no vermelho até 31/01. Menor saldo: R$ 50,00 hoje');
    expect(texto(m(0, '2027-01-02', null), 5000)).toBe('Não fica no vermelho até 31/01. Menor saldo: R$ 0,00 em 02/01');
  });
});

test('o ✓ aparece no previsto lançado à mão que tem o que pagar', () => {
  const comOV = (c: Casa) => linhas(c).filter((l) => l.aRealizar).map((l) => l.id);
  const previsto = { status: 'previsto' } as const;
  const lancamentos = [
    lancamento('previsto', -100, previsto),
    lancamento('realizado', -100),
    lancamento('importado', -100, { ...previsto, origem: 'import' }),
    lancamento('do push', -100, { ...previsto, origem: 'captura' }),
  ];
  expect(comOV(casa({ lancamentos }))).toEqual(['previsto']);
  // Fechada em 20/11, a pagar em 30/11; a de dezembro ainda é estimativa.
  const compras = [compra('a', '2026-11-10', -10000)];
  const cartoes = [{ ...azul, diaFechamento: 5, diaVencimento: 12 }];
  expect(comOV(casa({ compras, cartoes }))).toEqual(['fatura-azul-2026-12']);
  expect(comOV(casa({ compras: [compra('a', '2026-11-10', -10000, { estornadaEm: '2026-11-11' })], cartoes }))).toEqual([]);
  expect(comOV(casa({ compras }))).toEqual([]);
  // A que ainda recebe compras não tem o ✓ nem com o valor do banco.
  const doBanco = lancamento('fatura-azul-2026-12', -10000, { ...previsto, data: '2026-12-28', natureza: 'fatura', cartao: 'azul' });
  expect(comOV(casa({ compras, lancamentos: [doBanco] }))).toEqual([]);
  expect(comOV(casa({ compras, cartoes, lancamentos: [doBanco] }))).toEqual(['fatura-azul-2026-12']);
});

test('o fundo separa o que pode mudar do confirmado, e o realizado não tem fundo', () => {
  const previsto = { status: 'previsto' } as const;
  const lancamentos = [
    lancamento('pode mudar', -100, previsto),
    lancamento('confirmado', -100, { ...previsto, valorConfirmado: true }),
    lancamento('realizado', -100),
    lancamento('fatura-azul-2026-12', -100, { ...previsto, natureza: 'fatura', cartao: 'azul' }),
  ];
  expect(Object.fromEntries(linhas(casa({ lancamentos, cartoes: [azul] })).map((l) => [l.id, l.fundo]))).toEqual({
    'pode mudar': 'podeMudar',
    confirmado: 'confirmado',
    realizado: undefined,
    'fatura-azul-2026-12': 'confirmado',
  });
});

test('o botão de confirmar aparece no que tem o ✓ e ainda pode mudar', () => {
  const comOBotao = (c: Casa) => linhas(c).filter((l) => l.aConfirmar).map((l) => l.id);
  const previsto = { status: 'previsto' } as const;
  const lancamentos = [
    lancamento('pode mudar', -100, previsto),
    lancamento('confirmado', -100, { ...previsto, valorConfirmado: true }),
    lancamento('realizado', -100),
    lancamento('importado', -100, { ...previsto, origem: 'import' }),
  ];
  expect(comOBotao(casa({ lancamentos }))).toEqual(['pode mudar']);
  // Fechada em 05/12, a pagar em 14/12, e depois com o valor do banco.
  const compras = [compra('a', '2026-11-10', -10000)];
  const cartoes = [{ ...azul, diaFechamento: 5, diaVencimento: 12 }];
  const fechada = { compras, cartoes };
  expect(comOBotao(casa(fechada))).toEqual(['fatura-azul-2026-12']);
  const doBanco = lancamento('fatura-azul-2026-12', -10000, { ...previsto, data: '2026-12-14', natureza: 'fatura', cartao: 'azul' });
  expect(comOBotao(casa({ ...fechada, lancamentos: [doBanco] }))).toEqual([]);
  expect(comOBotao(casa({ compras }))).toEqual([]);
});

test('a fatura com a projeção de um dia anterior não se confirma nem se paga no dia em que fecha', () => {
  const { faturas, movimento } = casaNoDia(casa({ compras: [compra('a', '2026-11-25', -10000)] }), HOJE);
  const [linha] = deLancamento(fluxoDoMes(movimento, '2026-12', null).linhas);
  const porId = new Map(faturas.map((f) => [f.id, f]));
  expect(porId.get(linha.lancamento.id)?.projecao).not.toBeNull();
  const { aConfirmar, aRealizar } = linhaNaTela(linha, porId, nomes, '2026-12-20');
  expect({ aConfirmar, aRealizar }).toEqual({ aConfirmar: false, aRealizar: false });
});

describe('a caixa de entrada', () => {
  test('a faixa conta os avisos', () => {
    expect(textoDaCaixa(0, 0)).toBeNull();
    expect(textoDaCaixa(1, 0)).toBe('1 aviso para ver na caixa de entrada');
    expect(textoDaCaixa(12, 0)).toBe('12 avisos para ver na caixa de entrada');
    expect(textoDaCaixa(0, 1)).toBe('1 receita sem categoria na caixa de entrada');
    expect(textoDaCaixa(1, 14)).toBe('1 aviso para ver e 14 receitas sem categoria na caixa de entrada');
  });

  test('cada motivo diz o que fazer, e o que a página não conhece tem um texto geral', () => {
    const textos = [
      textoDoMotivo({ status: 'naoEntendida', motivo: null }),
      textoDoMotivo({ status: 'semCadastro', motivo: null }),
      ...MOTIVOS.map((motivo) => textoDoMotivo({ status: 'semCadastro', motivo })),
    ];
    expect(new Set(textos).size).toBe(MOTIVOS.length + 2);
    // Os cadastros que faltam se fazem aqui mesmo.
    expect(textos.some((t) => t.includes('no app'))).toBe(false);
  });
});

test('o nome das compras de cada final na fatura', () => {
  expect(['1111', null].map(nomeDoFinal)).toEqual(['Final 1111', 'Sem final']);
});
