import { describe, expect, test } from 'vitest';
import { casaNoDia } from '../../regras/casaNoDia.ts';
import type { Conferencia } from '../../regras/conferencia.ts';
import type { ItemDaFatura } from '../../regras/faturas.ts';
import { fluxoDoMes } from '../../regras/fluxoDoMes.ts';
import type { MenorSaldo } from '../../regras/menorSaldo.ts';
import type { LugarConhecido } from '../../regras/lugaresConhecidos.ts';
import type { Cartao, Casa, Compra, Conta, Lancamento } from '../../regras/modelos.ts';
import { MOTIVOS } from '../../regras/pendente.ts';
import {
  linhaNaTela,
  nomesDe,
  textoDaConferencia,
  textoDaDiferenca,
  textoDaDiferencaTotal,
  textoDaProjecao,
  textoDasDatas,
  textoDasParcelas,
  textoDasSugestoes,
  textoDoEsperado,
  textoDoEstorno,
  textoDoItem,
  textoDoLugar,
  textoDoMenorSaldo,
  textoDoMotivo,
  textoDosPendentes,
  textoDoValor,
  textoNenhumaNoVermelho,
  textoNoVermelho,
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
  ...resto,
});

const compra = (id: string, data: string, valorCentavos: number, resto: Partial<Compra> = {}): Compra => ({
  id,
  cartao: 'azul',
  data,
  descricao: id,
  valorCentavos,
  parcelas: 1,
  categoria: null,
  origem: 'manual',
  captura: null,
  estornadaEm: null,
  ...resto,
});

const azul: Cartao = {
  id: 'azul',
  nome: 'Azul',
  titular: 'p1',
  banco: null,
  finais: [],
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
  lancamentos: [],
  compras: [],
  ancoras: [],
  ...resto,
});

const nomes = nomesDe(casa());

/** As linhas de dezembro como a tela as mostra. */
function linhas(c: Casa, conta: string | null = null) {
  const { faturas, movimento } = casaNoDia(c, HOJE);
  const porId = new Map(faturas.map((f) => [f.id, f]));
  return fluxoDoMes(movimento, '2026-12', conta).linhas.map((l) => linhaNaTela(l, porId, nomes, HOJE));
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
      '12/12 · a pagar · recorrente · Transporte',
    );
    expect(detalhe(lancamento('a', 100, { status: 'previsto', conta: 'c2' }))).toBe('12/12 · a receber · Carteira');
  });

  test('o cadastro que sumiu não deixa a linha sem resposta', () => {
    expect(detalhe(lancamento('a', -100, { conta: 'x', categoria: 'x' }))).toBe('12/12 · pago · (não encontrado)');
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
    expect(linha).toMatchObject({ valor: 100, detalhe: '12/12 · recebido · Corrente → Carteira' });
  });

  test('a fatura diz quando fecha e o que dela é estimativa', () => {
    const compras = [compra('a', '2026-11-25', -10000), compra('b', '2026-12-05', -5000)];
    const [aberta] = linhas(casa({ compras }));
    // 150,00 em 16 dias, de 25/11 a 10/12: em 9 dias, até a véspera do fechamento, são 84,37 a mais.
    expect(aberta).toMatchObject({ valor: -23437, ehFatura: true, previsto: true, conta: 'Corrente' });
    expect(comum(aberta.detalhe)).toBe('28/12 · a pagar · fecha em 20/12 · projetada, com R$ 150,00 em compras · Corrente');

    const { faturas, movimento } = casaNoDia(casa({ compras }), '2026-12-21');
    const [fechada] = fluxoDoMes(movimento, '2026-12').linhas;
    expect(linhaNaTela(fechada, new Map(faturas.map((f) => [f.id, f])), nomes, '2026-12-21').detalhe).toBe(
      '28/12 · a pagar · fechada em 20/12 · Corrente',
    );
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

  test('as datas, a conta, o valor e a projeção', () => {
    expect(textoDasDatas(dezembro, nomes, HOJE)).toBe('fecha em 20/12 · vence em 28/12/2026 · debitada em Corrente');
    expect(textoDoValor(dezembro)).toBe('A soma das compras. Troque pelo valor do banco quando ele for diferente.');
    expect(comum(textoDaProjecao(dezembro))).toBe('Projetada em R$ 234,37 até fechar: R$ 9,37 por dia nos 9 dias que faltam.');
    expect(comum(textoDaProjecao(janeiro))).toBe('Projetada em R$ 290,62 até fechar: R$ 9,37 por dia nos 31 dias do ciclo.');
  });

  test('a projeção de um dia só fala no singular, e sem projeção não há texto', () => {
    const projecao = { valorCentavos: -2000, porDiaCentavos: -937, dias: 1, cicloInteiro: false };
    expect(textoDaProjecao({ ...dezembro, projecao })).toMatch(/ por dia no dia que falta\.$/);
    expect(textoDaProjecao({ ...dezembro, projecao: { ...projecao, cicloInteiro: true } })).toMatch(/ por dia no dia do ciclo\.$/);
    expect(textoDaProjecao({ ...dezembro, projecao: null })).toBeNull();
  });

  test('a gravada diz também quanto as compras somam', () => {
    const gravada = lancamento('fatura-azul-2026-12', -9000, { natureza: 'fatura', cartao: 'azul', conta: 'c1' });
    const [fatura] = casaNoDia(casa({ compras, lancamentos: [gravada] }), HOJE).faturas;
    expect(comum(textoDoValor(fatura))).toBe(
      'Valor gravado: a compra nova e o estorno deste ciclo não mudam mais a fatura. As compras somam R$ 150,00.',
    );
  });

  test('a compra diz a parcela, a origem, o estorno e a categoria, e o crédito, só o dia dele', () => {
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
    const estornada = { ...loja, estornadaEm: '2026-12-08' };
    expect(textoDoItem(item(estornada, { situacao: 'riscado' }), nomes).detalhe).toBe(
      '05/12/2026 · push · estornada em 08/12/2026 · Transporte › Uber',
    );
    expect(textoDoItem(item(estornada, { situacao: 'credito', data: '2026-12-08' }), nomes)).toEqual({
      nome: 'Estorno: Loja',
      detalhe: '08/12/2026',
    });
  });
});

describe('o lugar já usado', () => {
  const texto = (lugar: Partial<LugarConhecido>) =>
    textoDoLugar({ nome: 'x', natureza: null, conta: null, para: null, cartao: null, categoria: null, ...lugar }, nomes);

  test('diz o tipo, a conta ou o cartão e a categoria', () => {
    expect(texto({ natureza: 'despesa', conta: 'c2', categoria: 'u' })).toBe('Despesa · Carteira · Transporte › Uber');
    expect(texto({ natureza: 'receita', conta: 'c1' })).toBe('Receita · Corrente');
    expect(texto({ cartao: 'azul', categoria: 't' })).toBe('Cartão · Azul · Transporte');
    expect(texto({ natureza: 'transferencia', conta: 'c1', para: 'r' })).toBe('Transferência · Corrente → Reserva');
  });

  test('o que ele não preenche não aparece', () => {
    expect(texto({ natureza: 'despesa' })).toBe('Despesa');
    expect(texto({ categoria: 't' })).toBe('Cartão · Transporte');
    expect(texto({ natureza: 'transferencia' })).toBe('Transferência');
  });

  test('a contagem das sugestões tem singular', () => {
    expect([1, 2].map(textoDasSugestoes)).toEqual(['1 categoria sugerida', '2 categorias sugeridas']);
  });
});

describe('a conferência', () => {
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

  test('o que se espera na conta, e a diferença com o sinal dela', () => {
    const naConta = (esperadoNoBanco: number | null) => ({ conta: conta('c1', 'Corrente'), esperadoNoBanco, conferidaEm: null, movidoHoje: 0 });
    expect(comum(textoDoEsperado(naConta(-1234)))).toBe('O app espera: -R$ 12,34');
    expect(textoDoEsperado(naConta(null))).toBe('Primeira conferência: o saldo vira o ponto de partida.');
    expect(textoDaDiferenca(0)).toBe('Bate com o app.');
    expect(comum(textoDaDiferenca(500))).toBe('Diferença: +R$ 5,00');
    expect(comum(textoDaDiferenca(-500))).toBe('Diferença: -R$ 5,00');
    expect(textoDaDiferencaTotal(0)).toBe('O total bate com o app.');
    expect(comum(textoDaDiferencaTotal(500))).toBe('Diferença no total: +R$ 5,00');
  });

  test('quantas contas faltam, só depois da primeira conferência', () => {
    expect(textoSemConferencia(base)).toBeNull();
    expect(textoSemConferencia({ ...base, contasSemConferencia: 1 })).toBe('1 conta sem conferência');
    expect(textoSemConferencia({ ...base, contasSemConferencia: 2 })).toBe('2 contas sem conferência');
    expect(textoSemConferencia({ ...base, conferidaEm: null, contasSemConferencia: 2 })).toBeNull();
  });

  test('nenhuma conta no vermelho, com a ressalva da que falta conferir', () => {
    expect(textoNenhumaNoVermelho('2027-01-31', base)).toBe('Nenhuma conta fica no vermelho até 31/01');
    expect(textoNenhumaNoVermelho('2027-01-31', { ...base, contasSemConferencia: 1 })).toBe(
      'Nenhuma conta conferida fica no vermelho até 31/01',
    );
  });
});

describe('o menor saldo', () => {
  const m = (saldoCentavos: number, data: string, primeiroNegativo: string | null): MenorSaldo => ({
    conta: conta('c1', 'Corrente'),
    menor: { data, saldoCentavos },
    primeiroNegativo,
  });
  const texto = (menor: MenorSaldo, noBanco: number | null) => comum(textoNoVermelho(menor, HOJE, noBanco));

  test('cada forma do aviso', () => {
    expect(texto(m(-5000, HOJE, HOJE), -5000)).toBe('Corrente já está em -R$ 50,00');
    expect(texto(m(-9000, '2026-12-20', HOJE), -5000)).toBe('Corrente já está no vermelho e chega a -R$ 90,00 em 20/12');
    expect(texto(m(-5000, HOJE, HOJE), 1000)).toBe('Corrente fica em -R$ 50,00 hoje, com o que falta pagar');
    expect(texto(m(-5000, '2026-12-20', '2026-12-20'), 1000)).toBe('Corrente fica em -R$ 50,00 em 20/12');
    expect(texto(m(-183762, '2027-01-05', '2027-01-01'), 1000)).toBe(
      'Corrente entra no vermelho em 01/01 e chega a -R$ 1.837,62 em 05/01',
    );
    expect(texto(m(-9000, '2026-12-20', HOJE), 1000)).toBe('Corrente entra no vermelho hoje e chega a -R$ 90,00 em 20/12');
  });

  test('o total e a conta escolhida', () => {
    expect(texto({ ...m(-5000, '2026-12-20', '2026-12-20'), conta: null }, 0)).toBe('O total das contas fica em -R$ 50,00 em 20/12');
    expect(comum(textoDoMenorSaldo(m(5000, HOJE, null), '2027-01-31', HOJE))).toBe('Menor saldo até 31/01: R$ 50,00 hoje');
    expect(comum(textoDoMenorSaldo(m(0, '2027-01-02', null), '2027-01-31', HOJE))).toBe('Menor saldo até 31/01: R$ 0,00 em 02/01');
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
});

describe('no formulário da compra', () => {
  const [azul] = casa().cartoes;

  test('a dica diz em que fatura ela cai', () => {
    expect(textoDasParcelas(azul, '2026-12-19', 1)).toBe('Entra na fatura que vence em 28/12/2026.');
    expect(textoDasParcelas(azul, '2026-12-20', 1)).toBe('Entra na fatura que vence em 28/01/2027.');
    // 28/02/2027 é domingo.
    expect(textoDasParcelas(azul, '2026-12-19', 3)).toBe('Uma parcela em cada fatura, de 28/12/2026 a 01/03/2027.');
  });

  test('o estorno risca a compra, ou vira crédito quando a fatura já fechou', () => {
    const estornada = (estornadaEm: string | null) => comum(textoDoEstorno(compra('a', '2026-12-10', -9000, { estornadaEm }), azul));
    expect(estornada('2026-12-19')).toBe('A compra fica riscada e sai da soma da fatura.');
    expect(estornada('2026-12-20')).toBe(
      'A fatura da compra já tinha fechado nesse dia: o crédito de R$ 90,00 entra na que vence em 28/01/2027.',
    );
    expect(estornada('2026-12-09')).toBeNull();
    expect(estornada(null)).toBeNull();
  });
});

describe('a caixa de entrada', () => {
  test('a faixa conta os avisos', () => {
    expect(textoDosPendentes(1)).toBe('1 aviso para ver na caixa de entrada');
    expect(textoDosPendentes(12)).toBe('12 avisos para ver na caixa de entrada');
  });

  test('cada motivo diz o que fazer, e o que a página não conhece tem um texto geral', () => {
    const textos = [
      textoDoMotivo({ status: 'naoEntendida', motivo: null }),
      textoDoMotivo({ status: 'semCadastro', motivo: null }),
      ...MOTIVOS.map((motivo) => textoDoMotivo({ status: 'semCadastro', motivo })),
    ];
    expect(new Set(textos).size).toBe(MOTIVOS.length + 2);
    // A página ainda não tem os cadastros.
    for (const texto of textos.filter((t) => t.includes('Cadastros'))) expect(texto).toContain('em Cadastros, no app');
  });
});
