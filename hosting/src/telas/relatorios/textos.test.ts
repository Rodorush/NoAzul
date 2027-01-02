import { describe, expect, test } from 'vitest';
import type { Fechamento } from '../../regras/fechamentoDoMes.ts';
import { type ItemDaFatura, montarFatura } from '../../regras/faturas.ts';
import type { LinhaDoFechamento } from '../../regras/itensDoFechamento.ts';
import type { Cartao, Categoria, Compra, Lancamento } from '../../regras/modelos.ts';
import type { ItemDoRelatorio, Relatorio } from '../../regras/relatorio.ts';
import type { Nomes } from '../comum/opcoes.ts';
import {
  detalheDaFatura,
  itemDoFechamentoNaTela,
  itemNaTela,
  linhasDoFechamento,
  nomeDaParte,
  nomeDoGrupo,
  notaDaLista,
  notasDoFechamento,
  textoDaMedia,
  textoEm12Meses,
  textoMedia,
  textoProjetado,
} from './textos.ts';

const HOJE = '2027-03-10';

/** O texto com o espaço comum no lugar do que não quebra a linha, que o formatador põe depois do "R$". */
const comum = (texto: string | null) => texto?.replaceAll('\u00a0', ' ') ?? null;

const nomes: Nomes = { conta: () => 'Corrente', cartao: () => 'Azul', categoria: () => null, lugar: () => null };

const lancamento = (resto: Partial<Lancamento>): Lancamento => ({
  id: 'l1',
  data: '2027-03-05',
  descricao: 'Aluguel',
  valorCentavos: -150000,
  status: 'realizado',
  natureza: 'despesa',
  origem: 'manual',
  conta: 'c1',
  categoria: null,
  contraConta: null,
  recorrencia: null,
  cartao: null,
  captura: null,
  valorConfirmado: false,
  ...resto,
});

const compra: Compra = {
  id: 'k1',
  cartao: 'azul',
  final: null,
  data: '2027-02-25',
  descricao: 'Loja',
  valorCentavos: -9000,
  parcelas: 3,
  categoria: null,
  origem: 'captura',
  captura: null,
  estornadaEm: null,
  foraDaMedia: false,
  prevista: false,
};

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

describe('um item', () => {
  const comuns = { mes: '2027-03', data: '2027-03-05', valorCentavos: 150000, previsto: false, podeMudar: false };
  const naTela = (item: ItemDoRelatorio) => {
    const { id, nome, detalhe } = itemNaTela(item, nomes);
    return [id, nome, comum(detalhe)];
  };

  test('o lançamento diz o dia, o que falta acontecer, de onde veio e a conta', () => {
    const l = (resto: Partial<Lancamento>, falta = {}) => naTela({ ...comuns, ...falta, tipo: 'lancamento', lancamento: lancamento(resto) });
    expect(l({})).toEqual(['l1', 'Aluguel', '05/03/2027 · Corrente']);
    expect(l({ recorrencia: 'r1' }, { previsto: true })).toEqual(['l1', 'Aluguel', '05/03/2027 · previsto · confirmado · recorrente · Corrente']);
    expect(l({}, { previsto: true, podeMudar: true })).toEqual(['l1', 'Aluguel', '05/03/2027 · previsto · pode mudar · Corrente']);
    expect(l({ origem: 'import', conta: null })).toEqual(['l1', 'Aluguel', '05/03/2027 · planilha']);
    expect(l({ origem: 'captura' })).toEqual(['l1', 'Aluguel', '05/03/2027 · push · Corrente']);
    // Com o nome dado ao lugar, o do banco vai no detalhe.
    const comNome = { ...nomes, lugar: () => 'Casa da Ana' };
    const { nome, detalhe } = itemNaTela({ ...comuns, tipo: 'lancamento', lancamento: lancamento({ origem: 'captura' }) }, comNome);
    expect([nome, detalhe]).toEqual(['Casa da Ana', '05/03/2027 · push: Aluguel · Corrente']);
  });

  test('a compra diz a parcela e a fatura em que é paga, e o crédito, que é um estorno', () => {
    const c = (resto: Partial<Compra>, podeMudar = false, doItem: Partial<ItemDaFatura> = {}) => {
      const item: ItemDaFatura = { compra: { ...compra, ...resto }, parcela: 2, valorCentavos: -3000, situacao: 'cobrado', data: compra.data, ...doItem };
      return naTela({ ...comuns, data: item.data, previsto: podeMudar, podeMudar, tipo: 'compra', item, fatura: montarFatura(azul, '2027-04') });
    };
    expect(c({}, true)).toEqual(['k1', 'Loja 2/3', '25/02/2027 · pode mudar · push · fatura Azul de 28/04']);
    expect(c({ parcelas: 1, origem: 'manual' })).toEqual(['k1', 'Loja', '25/02/2027 · fatura Azul de 28/04']);
    expect(c({ parcelas: 1, origem: 'manual', prevista: true }, true)).toEqual(['k1', 'Loja', '25/02/2027 · prevista · pode mudar · fatura Azul de 28/04']);
    const credito = { parcela: 0, situacao: 'credito', data: '2027-03-22' } as const;
    expect(c({ origem: 'manual' }, false, credito)).toEqual(['k1', 'Estorno: Loja', '22/03/2027 · fatura Azul de 28/04']);
  });

  test('a estimativa diz a média por dia do cartão, e não se abre', () => {
    const e = (dias: number, noLimite = false) => {
      const media = { compras: [], gastoCentavos: -3000, desde: '2027-02-24', dias: 15 };
      const projecao = { valorCentavos: -1800, aEntrarCentavos: -1800, porDiaCentavos: -200, dias, cicloInteiro: false, noLimite, media };
      const fatura = montarFatura(azul, '2027-03', [], null, [], projecao);
      return naTela({ ...comuns, data: '2027-03-29', previsto: true, podeMudar: true, tipo: 'estimativa', fatura });
    };
    expect(e(9)).toEqual([null, 'Fatura Azul', '29/03/2027 · pode mudar · R$ 2,00 por dia em 9 dias']);
    expect(e(1)).toEqual([null, 'Fatura Azul', '29/03/2027 · pode mudar · R$ 2,00 por dia em 1 dia']);
    expect(e(9, true)).toEqual([null, 'Fatura Azul', '29/03/2027 · pode mudar · R$ 2,00 por dia em 9 dias, até o limite do cartão']);
  });

  test('a fatura diz o que o banco cobrou e o que as compras somam, e não se abre', () => {
    const f = (comprasCentavos: number, resto: Partial<Lancamento> = {}) =>
      naTela({
        ...comuns,
        tipo: 'fatura',
        fatura: lancamento({ natureza: 'fatura', descricao: 'Fatura Azul', valorCentavos: -5000, ...resto }),
        comprasCentavos,
      });
    expect(f(-5834)).toEqual([null, 'Fatura Azul', '05/03/2027 · o banco cobrou R$ 50,00, e as compras somam R$ 58,34']);
    expect(f(8000, { valorCentavos: 0 })).toEqual([null, 'Fatura Azul', '05/03/2027 · os estornos passam das compras em R$ 80,00']);
    expect(f(0, { origem: 'import' })).toEqual([null, 'Fatura Azul', '05/03/2027 · planilha · nenhuma compra lançada']);
  });
});

describe('a lista de um valor do quadro', () => {
  const comuns = { mes: '2027-03', data: '2027-03-05', valorCentavos: 150000, previsto: false, podeMudar: false };
  const comCategoria: Nomes = { ...nomes, conta: (id) => (id === 'c1' ? 'Corrente' : 'Reserva'), categoria: (id) => (id === null ? null : 'Moradia') };
  const naLista = (item: ItemDoRelatorio | null, linha: LinhaDoFechamento = 'despesas') => {
    const { id, nome, detalhe, valorCentavos } = itemDoFechamentoNaTela({ data: '2027-03-05', valorCentavos: -150000, item }, linha, comCategoria);
    return [id, nome, comum(detalhe), valorCentavos];
  };

  test('o item diz a categoria dele e tem o sinal do que faz no saldo', () => {
    expect(naLista({ ...comuns, tipo: 'lancamento', lancamento: lancamento({ categoria: 'm' }) })).toEqual([
      'l1',
      'Aluguel',
      '05/03/2027 · Moradia · Corrente',
      -150000,
    ]);
    const item: ItemDaFatura = { compra: { ...compra, categoria: 'm' }, parcela: 2, valorCentavos: -3000, situacao: 'cobrado', data: compra.data };
    expect(naLista({ ...comuns, data: item.data, tipo: 'compra', item, fatura: montarFatura(azul, '2027-04') })).toEqual([
      'k1',
      'Loja 2/3',
      '25/02/2027 · push · Moradia',
      -150000,
    ]);
  });

  test('a transferência diz de onde e para onde, e a fatura não se abre', () => {
    const l = (resto: Partial<Lancamento>) => naLista({ ...comuns, tipo: 'lancamento', lancamento: lancamento(resto) }, 'transferencias');
    expect(l({ natureza: 'transferencia', contraConta: 'c2', descricao: 'Aporte' })).toEqual(['l1', 'Aporte', '05/03/2027 · Corrente → Reserva', -150000]);
    expect(l({ natureza: 'fatura', cartao: 'azul', descricao: 'Fatura Azul' })[0]).toBeNull();
  });

  test('o que a conferência achou é o dia dela, e não se abre', () => {
    expect(naLista(null, 'semLancamento')).toEqual([null, 'Conferência de 05/03/2027', 'diferença entre a conferência e os lançamentos', -150000]);
    expect(naLista(null, 'primeiraConferencia')[2]).toBe('o que a conta já tinha, fora os lançamentos');
  });

  test('a fatura diz o dia em que sai da conta e se o valor pode mudar', () => {
    const fatura = montarFatura(azul, '2027-03');
    const itens = (podeMudar: boolean) => [
      { data: '2027-03-29', valorCentavos: -100, item: { ...comuns, previsto: true, podeMudar, tipo: 'estimativa' as const, fatura } },
    ];
    expect(detalheDaFatura(fatura, itens(true))).toBe('prevista para 29/03/2027 · pode mudar');
    expect(detalheDaFatura(fatura, itens(false))).toBe('prevista para 29/03/2027 · confirmado');
    const paga = montarFatura(azul, '2027-03', [], lancamento({ natureza: 'fatura', cartao: 'azul', data: '2027-03-30' }));
    expect(detalheDaFatura(paga, itens(false))).toBe('paga em 30/03/2027');
  });

  test('a nota diz o que entra na coluna ou o que é a linha', () => {
    expect(notaDaLista('despesas', 'confirmado')).toBe('O que já aconteceu e o previsto de valor confirmado.');
    expect(notaDaLista('transferencias', 'realizado')).toMatch(/^O que já aconteceu\. A transferência entre duas contas do fluxo de caixa/);
    expect(notaDaLista('semLancamento', 'realizado')).toMatch(/^Sem lançamento é a diferença/);
    expect(notaDaLista('foraDoSaldo', 'realizado')).toMatch(/O sinal vem trocado/);
  });
});

test('o nome da linha e o da subcategoria', () => {
  const categorias: Categoria[] = [
    { id: 't', nome: 'Transporte', mae: null, arquivada: false },
    { id: 'u', nome: 'Uber', mae: 't', arquivada: false },
  ];
  expect(['t', 'semCategoria', 'semCompra', 'estimativa'].map((id) => nomeDoGrupo(id, categorias))).toEqual([
    'Transporte',
    'Sem categoria',
    'Fatura sem compra lançada',
    'Estimativa das faturas abertas',
  ]);
  expect(['u', null].map((id) => nomeDaParte(id, [1, 2], categorias))).toEqual(['Uber', 'Sem subcategoria']);
  // Sozinha, a parte sem subcategoria é a categoria toda.
  expect(['u', null].map((id) => nomeDaParte(id, [1], categorias))).toEqual(['Uber', null]);
});

test('de que meses é a média, em que mês conta a compra, e o que há do previsto no mês que não acabou', () => {
  const texto = (mes: string, mesesDaMedia: string[]) => textoDaMedia({ mes, mesesDaMedia } as Relatorio, HOJE);
  const daCompra = ' A compra no cartão conta no mês em que a fatura dela é paga.';
  const ressalva = `${daCompra} O valor em destaque é o confirmado. O projetado e os valores por categoria somam também o que ainda pode mudar, com a estimativa das faturas abertas.`;
  expect(texto('2027-02', ['2027-01'])).toBe(`A média é de 1 mês: janeiro de 2027.${daCompra}`);
  expect(texto('2027-03', ['2027-02', '2027-01', '2026-12'])).toBe(
    `A média é de 3 meses: de dezembro de 2026 a fevereiro de 2027.${ressalva}`,
  );
  expect(texto('2027-04', [])).toBe(
    `Sem média ainda: ela precisa de um mês inteiro antes deste, e o primeiro mês da casa não conta.${ressalva}`,
  );
});

test('o saldo dos 12 meses vai com o sinal', () => {
  expect(comum(textoEm12Meses({ valorCentavos: 0, porMes: [0], em12MesesCentavos: -123456 }))).toBe('12 meses -R$ 1.234,56');
});

test('a média só aparece quando há, e o projetado, quando não é o confirmado', () => {
  expect([textoMedia(null), textoMedia(0), textoMedia(9000)].map(comum)).toEqual([null, 'média R$ 0,00', 'média R$ 90,00']);
  const projetado = (valorCentavos: number, podeMudarCentavos: number) =>
    comum(textoProjetado({ valorCentavos, podeMudarCentavos, porMes: [valorCentavos], mediaCentavos: null }));
  expect([projetado(9000, 0), projetado(9000, 9000), projetado(0, -1000)]).toEqual([null, 'projetado R$ 90,00', 'projetado R$ 0,00']);
});

describe('o quadro do fechamento', () => {
  const lado = (resto: Partial<Fechamento>): Fechamento => ({
    inicialCentavos: 1000,
    receitasCentavos: 500,
    despesasCentavos: 200,
    transferenciasCentavos: 0,
    primeiraConferenciaCentavos: 0,
    semLancamentoCentavos: 0,
    foraDoSaldoCentavos: 0,
    finalCentavos: 1300,
    ...resto,
  });

  const iguais = { realizado: lado({}), confirmado: lado({}), projetado: lado({}), calculado: false };

  test('cada linha tem o valor das três colunas, na ordem delas', () => {
    const com = (receitasCentavos: number) => lado({ receitasCentavos, finalCentavos: 800 + receitasCentavos });
    const linhas = linhasDoFechamento({ realizado: com(500), confirmado: com(700), projetado: com(900), calculado: false });
    expect(linhas.map((l) => l.valores)).toEqual([[1000, 1000, 1000], [500, 700, 900], [-200, -200, -200], [1300, 1500, 1700]]);
  });

  test('as linhas entre o saldo inicial e o final somam a diferença deles', () => {
    const cheio = lado({ transferenciasCentavos: -100, primeiraConferenciaCentavos: 40, semLancamentoCentavos: -30, foraDoSaldoCentavos: 5, finalCentavos: 1215 });
    const linhas = linhasDoFechamento({ ...iguais, confirmado: cheio });
    expect(linhas.map((l) => [l.nome, l.valores[1]])).toEqual([
      ['Saldo inicial', 1000],
      ['Receitas', 500],
      ['Despesas', -200],
      ['Transferências', -100],
      ['Primeira conferência', 40],
      ['Sem lançamento', -30],
      ['Fora do saldo', 5],
      ['Saldo final', 1215],
    ]);
  });

  test('o que não há no mês fica de fora, e o que há só no projetado aparece', () => {
    const nomes = (projetado: Fechamento) => linhasDoFechamento({ ...iguais, projetado }).map((l) => l.nome);
    expect(nomes(lado({}))).toEqual(['Saldo inicial', 'Receitas', 'Despesas', 'Saldo final']);
    expect(nomes(lado({ transferenciasCentavos: -100, finalCentavos: 1200 }))).toContain('Transferências');
  });

  test('as notas dizem quando o saldo inicial muda de coluna ou é calculado, quando falta lançar e quando há o que não conta', () => {
    expect(notasDoFechamento(iguais)).toHaveLength(1);
    const outroInicial = lado({ inicialCentavos: 900, finalCentavos: 1200 });
    expect(notasDoFechamento({ ...iguais, projetado: outroInicial })[1]).toMatch(/^O saldo inicial muda de uma coluna/);
    expect(notasDoFechamento({ ...iguais, calculado: true })[1]).toMatch(/^Sem conferência antes deste mês/);
    const falta = lado({ semLancamentoCentavos: 10, finalCentavos: 1310 });
    expect(notasDoFechamento({ realizado: falta, confirmado: falta, projetado: falta, calculado: false })[1]).toMatch(/^Sem lançamento é a diferença/);
    const fora = lado({ foraDoSaldoCentavos: 10, finalCentavos: 1310 });
    expect(notasDoFechamento({ ...iguais, projetado: fora })[1]).toMatch(/^Fora do saldo é o que/);
  });
});
