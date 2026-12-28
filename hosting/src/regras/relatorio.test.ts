import { describe, expect, test } from 'vitest';
import { somar } from './centavos.ts';
import { maisMeses, type Mes, mesesDe } from './dias.ts';
import type { Cartao, Casa, Categoria, Compra, Lancamento } from './modelos.ts';
import { type Bloco, type ItemDoRelatorio, relatorioDoMes, type Soma } from './relatorio.ts';

/*
 * O relatório só existe na página. Por isso os casos dele ficam aqui, e não em `casos/`, que o app também lê. A casa é
 * inventada, e os resultados esperados foram somados à mão.
 */

const HOJE = '2027-03-10';

const lancamento = (id: string, data: string, valorCentavos: number, resto: Partial<Lancamento> = {}): Lancamento => ({
  id,
  data,
  descricao: id,
  valorCentavos,
  status: 'realizado',
  natureza: valorCentavos > 0 ? 'receita' : 'despesa',
  origem: 'manual',
  conta: 'corrente',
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
  data,
  descricao: id,
  valorCentavos,
  parcelas: 1,
  categoria: null,
  origem: 'captura',
  captura: null,
  estornadaEm: null,
  ...resto,
});

const categoria = (id: string, mae: string | null = null, arquivada = false): Categoria => ({ id, nome: id, mae, arquivada });

// Fecha no dia 20 e vence no 28 do mesmo mês.
const azul: Cartao = {
  id: 'azul',
  nome: 'Azul',
  titular: 'p1',
  banco: null,
  finais: [],
  contaDebito: 'corrente',
  diaFechamento: 20,
  diaVencimento: 28,
  arquivada: false,
};

const vazia: Casa = {
  pessoas: [],
  contas: [],
  cartoes: [azul],
  categorias: [
    categoria('moradia'),
    categoria('aluguel', 'moradia'),
    categoria('luz', 'moradia', true),
    categoria('salario'),
    categoria('transporte', null, true),
    categoria('uber', 'transporte'),
  ],
  lancamentos: [],
  compras: [],
  recorrencias: [],
  ancoras: [],
};

const faturaDoAzul = (mes: Mes, valorCentavos: number) =>
  lancamento(`fatura-azul-${mes}`, `${mes}-28`, valorCentavos, { natureza: 'fatura', cartao: 'azul' });

const casa: Casa = {
  ...vazia,
  lancamentos: [
    lancamento('cashback', '2026-12-13', 1000, { origem: 'captura' }),
    lancamento('salario-1', '2027-01-07', 500000, { categoria: 'salario' }),
    lancamento('salario-2', '2027-02-05', 500000, { categoria: 'salario' }),
    lancamento('salario-3', '2027-03-05', 520000, { categoria: 'salario' }),
    lancamento('aluguel-1', '2027-01-15', -150000, { categoria: 'aluguel' }),
    lancamento('aluguel-2', '2027-02-15', -150000, { categoria: 'aluguel' }),
    lancamento('aluguel-3', '2027-03-15', -150000, { categoria: 'aluguel', status: 'previsto' }),
    lancamento('condominio', '2027-03-08', -40000, { categoria: 'moradia' }),
    lancamento('conta de luz', '2027-01-20', -12000, { categoria: 'luz' }),
    lancamento('aporte', '2027-03-06', -70000, { natureza: 'transferencia', contraConta: 'reserva' }),
    lancamento('resgate', '2027-03-06', 30000, { natureza: 'transferencia', contraConta: 'reserva' }),
    // As compras somam 533,34 em janeiro, 563,33 em fevereiro e 58,34 em março.
    faturaDoAzul('2027-01', -60000),
    faturaDoAzul('2027-02', -56333),
    faturaDoAzul('2027-03', -5000),
    lancamento('Cartão da planilha', '2027-01-10', -80000, { natureza: 'fatura', origem: 'import', conta: null }),
  ],
  compras: [
    compra('geladeira', '2026-12-20', -100000, { parcelas: 3 }),
    compra('tv', '2027-02-25', -100001, { parcelas: 10 }),
    compra('corrida 1', '2027-02-10', -3000, { categoria: 'uber' }),
    compra('corrida 2', '2027-03-02', -2500, { categoria: 'uber' }),
    compra('devolvida', '2027-03-03', -99999, { categoria: 'uber', estornadaEm: '2027-03-04' }),
    compra('devolvida em 3x', '2027-01-05', -60000, { parcelas: 3, estornadaEm: '2027-03-01' }),
  ],
};

const numeros = ({ valorCentavos, previstoCentavos, porMes, mediaCentavos }: Soma) => ({
  valor: valorCentavos,
  previsto: previstoCentavos,
  porMes,
  media: mediaCentavos,
});

const nomeDoItem = (i: ItemDoRelatorio) => {
  if (i.tipo === 'compra') return i.compra.parcelas > 1 ? `${i.compra.id} ${i.parcela}/${i.compra.parcelas}` : i.compra.id;
  return i.tipo === 'fatura' ? i.fatura.id : i.lancamento.id;
};

/** Cada grupo com o valor e a média, e cada parte com o valor, a média e os itens. */
const resumo = ({ grupos }: Bloco) =>
  grupos.map((g) => [
    g.id,
    g.valorCentavos,
    g.mediaCentavos,
    g.partes.map((p) => [p.categoria, p.valorCentavos, p.mediaCentavos, p.itens.map((i) => [nomeDoItem(i), i.valorCentavos])]),
  ]);

describe('o mês de hoje', () => {
  const r = relatorioDoMes(casa, '2027-03', HOJE);

  test('mostra os 6 meses anteriores, e a média é a dos encerrados, sem o primeiro da casa', () => {
    expect(r.meses).toEqual(['2027-03', '2027-02', '2027-01', '2026-12', '2026-11', '2026-10', '2026-09']);
    expect(r.mesesDaMedia).toEqual(['2027-02', '2027-01']);
  });

  test('os totais têm o previsto dentro, e a média sem a fração do centavo', () => {
    expect(numeros(r.receitas)).toEqual({ valor: 520000, previsto: 0, porMes: [520000, 500000, 500000, 1000, 0, 0, 0], media: 500000 });
    expect(numeros(r.despesas)).toEqual({
      valor: 201666,
      previsto: 150000,
      porMes: [201666, 196334, 281999, 33334, 0, 0, 0],
      media: 239166,
    });
    expect(numeros(r.sobra)).toEqual({
      valor: 318334,
      previsto: -150000,
      porMes: [318334, 303666, 218001, -32334, 0, 0, 0],
      media: 260833,
    });
  });

  test('as despesas vêm da maior para a menor, com as subcategorias e os itens dentro', () => {
    expect(resumo(r.despesas)).toEqual([
      ['moradia', 190000, 156000, [
        ['aluguel', 150000, 150000, [['aluguel-3', 150000]]],
        [null, 40000, 0, [['condominio', 40000]]],
        // Nada no mês, mas com média: a subcategoria arquivada continua com o que tem.
        ['luz', 0, 6000, []],
      ]],
      ['semCategoria', 10000, 38333, [[null, 10000, 38333, [['tv 2/10', 10000]]]]],
      ['transporte', 2500, 1500, [['uber', 2500, 1500, [['corrida 2', 2500]]]]],
      // O banco cobrou 50,00 dos 58,34 em compras.
      ['semCompra', -834, 43333, [[null, -834, 43333, [['fatura-azul-2027-03', -834]]]]],
    ]);
  });

  test('a receita que só houve no primeiro mês, que está fora da média, aparece com zero', () => {
    expect(resumo(r.receitas)).toEqual([
      ['salario', 520000, 500000, [[null, 520000, 500000, [['salario-3', 520000]]]]],
      ['semCategoria', 0, 0, [[null, 0, 0, []]]],
    ]);
  });
});

test('no mês passado, a fatura entra só com o que passa das compras, e a da planilha, inteira', () => {
  const r = relatorioDoMes(casa, '2027-01', HOJE);
  expect(r.mesesDaMedia).toEqual([]);
  expect(resumo(r.despesas)).toEqual([
    ['moradia', 162000, null, [
      ['aluguel', 150000, null, [['aluguel-1', 150000]]],
      ['luz', 12000, null, [['conta de luz', 12000]]],
    ]],
    ['semCompra', 86666, null, [[null, 86666, null, [['Cartão da planilha', 80000], ['fatura-azul-2027-01', 6666]]]]],
    ['semCategoria', 33333, null, [[null, 33333, null, [['geladeira 2/3', 33333]]]]],
  ]);
  const faturas = r.despesas.grupos[1].partes[0].itens;
  expect(faturas.map((i) => i.tipo === 'fatura' && i.comprasCentavos)).toEqual([0, -53334]);
});

test('a fatura com o valor das compras não tem o que mostrar', () => {
  const ids = relatorioDoMes(casa, '2027-02', HOJE).despesas.grupos.map((g) => g.id);
  expect(ids).toEqual(['moradia', 'semCategoria', 'transporte', 'semCompra']);
  // Ela só aparece pela média de janeiro.
  expect(relatorioDoMes(casa, '2027-02', HOJE).despesas.grupos[3]).toMatchObject({ valorCentavos: 0, mediaCentavos: 86666 });
});

test('no mês que não chegou, a parcela é prevista, e o mês de hoje não entra na média', () => {
  const r = relatorioDoMes(casa, '2027-04', HOJE);
  expect(r.mesesDaMedia).toEqual(['2027-02', '2027-01']);
  expect(r.despesas).toMatchObject({ valorCentavos: 10000, previstoCentavos: 10000 });
});

test('o previsto atrasado e a compra com data futura contam no mês da data, como previstos', () => {
  const r = relatorioDoMes(
    {
      ...vazia,
      lancamentos: [lancamento('atrasado', '2027-03-01', -1000, { status: 'previsto' }), lancamento('pago', '2027-03-01', -200)],
      compras: [compra('de hoje', '2027-03-10', -30), compra('de amanhã', '2027-03-11', -4)],
    },
    '2027-03',
    HOJE,
  );
  expect(r.despesas).toMatchObject({ valorCentavos: 1234, previstoCentavos: 1004 });
});

test('a parcelada atravessa o ano, com o resto dos centavos na primeira, e soma a compra', () => {
  const c = { ...vazia, compras: [compra('x', '2026-11-30', -10000, { parcelas: 3, origem: 'manual' })] };
  const valores = mesesDe('2026-10', '2027-02').map((mes) => relatorioDoMes(c, mes, HOJE).despesas.valorCentavos);
  expect(valores).toEqual([0, 3334, 3333, 3333, 0]);
});

test('a categoria que não existe mais é como não ter nenhuma, e a subcategoria sem a categoria dela vira uma linha', () => {
  const c: Casa = {
    ...vazia,
    categorias: [categoria('solta', 'sumiu')],
    lancamentos: [
      lancamento('a', '2027-03-01', -300, { categoria: 'solta' }),
      lancamento('b', '2027-03-01', -200, { categoria: 'apagada' }),
      lancamento('c', '2027-03-01', -100),
    ],
  };
  expect(resumo(relatorioDoMes(c, '2027-03', HOJE).despesas)).toEqual([
    ['solta', 300, null, [[null, 300, null, [['a', 300]]]]],
    ['semCategoria', 300, null, [[null, 300, null, [['b', 200], ['c', 100]]]]],
  ]);
});

test('no mesmo valor, a linha de maior média vem antes, e depois vale o nome', () => {
  const c: Casa = {
    ...vazia,
    categorias: ['Água', 'Zelo', 'Bar', 'Cinema'].map((id) => categoria(id)),
    lancamentos: [
      lancamento('inicio', '2027-01-01', 1, { origem: 'captura' }),
      lancamento('antes', '2027-02-01', -500, { categoria: 'Cinema' }),
      ...['Zelo', 'Bar', 'Água', 'Cinema'].map((id) => lancamento(id, '2027-03-01', -100, { categoria: id })),
      lancamento('sem', '2027-03-01', -100),
    ],
  };
  const { grupos } = relatorioDoMes(c, '2027-03', HOJE).despesas;
  expect(grupos.map((g) => g.id)).toEqual(['Cinema', 'Água', 'Bar', 'Zelo', 'semCategoria']);
});

describe('os meses da média', () => {
  const doPush = (mes: Mes) => compra(mes, `${mes}-15`, -6000);
  const media = (compras: Compra[], mes: Mes = '2027-03') => {
    const r = relatorioDoMes({ ...vazia, compras }, mes, HOJE);
    return [r.mesesDaMedia.length, r.despesas.mediaCentavos];
  };

  test('nenhum, um e o máximo de seis', () => {
    expect(media([])).toEqual([0, null]);
    expect(media([doPush('2027-03')])).toEqual([0, null]);
    expect(media([doPush('2027-02')])).toEqual([0, null]);
    expect(media([doPush('2027-01'), doPush('2027-02')])).toEqual([1, 6000]);
    expect(media(mesesDe('2026-08', '2027-02').map(doPush))).toEqual([6, 6000]);
    expect(media(mesesDe('2026-01', '2027-02').map(doPush))).toEqual([6, 6000]);
  });

  test('o mês sem gasto nenhum conta como zero', () => {
    expect(media([doPush('2026-12'), doPush('2027-02')])).toEqual([2, 3000]);
  });

  test('a compra lançada à mão com data de antes do push não puxa o começo para trás', () => {
    const antiga = compra('antiga', '2026-10-05', -9000, { parcelas: 9, origem: 'manual' });
    expect(media([antiga, doPush('2027-01'), doPush('2027-02')])).toEqual([1, 7000]);
    // Sem nada do push nem da planilha, ela é o que há.
    expect(media([antiga])).toEqual([4, 1000]);
  });
});

test('as partes somam o grupo, os grupos somam o total, e os meses somam tudo o que há na casa', () => {
  const meses = mesesDe('2026-11', '2028-01');
  const total = { receitas: 0, despesas: 0 };
  for (const mes of meses) {
    const r = relatorioDoMes(casa, mes, HOJE);
    for (const lado of ['receitas', 'despesas'] as const) {
      const { grupos, valorCentavos, previstoCentavos, porMes } = r[lado];
      expect(porMes).toEqual(porMes.map((_, i) => somar(grupos.map((g) => g.porMes[i]))));
      expect(somar(grupos.map((g) => g.previstoCentavos))).toBe(previstoCentavos);
      for (const g of grupos) {
        expect(g.porMes).toEqual(porMes.map((_, i) => somar(g.partes.map((p) => p.porMes[i]))));
        for (const p of g.partes) expect(somar(p.itens.map((i) => i.valorCentavos))).toBe(p.valorCentavos);
      }
      // O que um mês diz dos anteriores é o que cada um deles diz de si.
      expect(porMes).toEqual(porMes.map((_, i) => relatorioDoMes(casa, maisMeses(mes, -i), HOJE)[lado].valorCentavos));
      total[lado] += valorCentavos;
    }
  }
  const soma = (natureza: Lancamento['natureza']) =>
    somar(casa.lancamentos.filter((l) => l.natureza === natureza).map((l) => l.valorCentavos));
  expect(total.receitas).toBe(soma('receita'));
  // As parcelas que ainda não caíram numa fatura gravada: as 9 últimas da tv.
  expect(total.despesas).toBe(0 - soma('despesa') - soma('fatura') + 9 * 10000);
});
