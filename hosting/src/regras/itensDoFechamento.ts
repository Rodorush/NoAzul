import type { CasaNoDia } from './casaNoDia.ts';
import { somar } from './centavos.ts';
import { type Dia, mesDe } from './dias.ts';
import type { Fatura } from './faturas.ts';
import { type ColunaDoFechamento, fluxosDoFechamento } from './fechamentoDoMes.ts';
import type { FluxoDoMes, LinhaDeConferencia, LinhaDeLancamento } from './fluxoDoMes.ts';
import { podeMudar } from './previsto.ts';
import type { ItemDoRelatorio, Relatorio } from './relatorio.ts';

/** As linhas do quadro "Como o mês fecha" que se abrem. O saldo inicial e o final são um saldo, e não uma lista. */
export type LinhaDoFechamento = 'receitas' | 'despesas' | 'transferencias' | 'primeiraConferencia' | 'semLancamento' | 'foraDoSaldo';

/**
 * Um item de um valor do quadro.
 *
 * @property valorCentavos o que ele soma no valor, com o sinal do que faz no saldo: a despesa é negativa. Na linha
 * `foraDoSaldo`, ele desconta o que o lançamento pôs nas outras linhas sem mover o saldo.
 * @property item o lançamento, a compra, a fatura ou a estimativa, ou `null` no que a conferência do dia [data] achou.
 */
export type ItemDoFechamento = { data: Dia; valorCentavos: number; item: ItemDoRelatorio | null };

/** Os [itens] de uma [fatura] ou, com ela `null`, os que saem direto das contas. Todos em ordem de data. */
export type GrupoDoFechamento = { fatura: Fatura | null; valorCentavos: number; itens: ItemDoFechamento[] };

/** O que forma cada valor do quadro. A soma dos grupos é o próprio valor, e sem nenhum não há o que abrir. */
export type ItensDoFechamento = Record<ColunaDoFechamento, Record<LinhaDoFechamento, GrupoDoFechamento[]>>;

/**
 * O que forma cada valor do quadro do mês do [relatorio].
 *
 * As receitas e as despesas são os itens do relatório, com as compras do cartão dentro da fatura que as cobra. O resto
 * sai das linhas do fluxo de caixa.
 */
export function itensDoFechamento(noDia: Pick<CasaNoDia, 'faturas' | 'movimento'>, relatorio: Relatorio): ItensDoFechamento {
  const fluxos = fluxosDoFechamento(noDia, relatorio.mes);
  const faturas = new Map(noDia.faturas.map((f) => [f.id, f]));
  const doBloco = (bloco: 'receitas' | 'despesas', conta: (item: ItemDoRelatorio) => boolean) =>
    relatorio[bloco].grupos
      .flatMap((g) => g.partes.flatMap((p) => p.itens))
      .filter(conta)
      .map((item): ItemDoFechamento => {
        const { data, valorCentavos } = item;
        return { data, valorCentavos: bloco === 'receitas' ? valorCentavos : 0 - valorCentavos, item };
      });
  const daColuna = (fluxo: FluxoDoMes, conta: (item: ItemDoRelatorio) => boolean): Record<LinhaDoFechamento, GrupoDoFechamento[]> => ({
    receitas: agrupados(doBloco('receitas', conta), faturas),
    despesas: agrupados(doBloco('despesas', conta), faturas),
    transferencias: agrupados(
      lancamentosDe(fluxo)
        .filter((l) => l.lancamento.natureza === 'transferencia' && l.coluna !== 'entreContas')
        .map((l) => doLancamento(l, l.valor)),
      faturas,
    ),
    primeiraConferencia: agrupados(daConferencia(fluxo, 'primeiraConferencia'), faturas),
    semLancamento: agrupados(daConferencia(fluxo, 'semLancamento'), faturas),
    foraDoSaldo: agrupados(foraDoSaldo(fluxo), faturas),
  });
  return {
    realizado: daColuna(fluxos.realizado, (i) => !i.previsto),
    confirmado: daColuna(fluxos.confirmado, (i) => !i.podeMudar),
    projetado: daColuna(fluxos.projetado, () => true),
  };
}

const lancamentosDe = ({ linhas }: FluxoDoMes) => linhas.filter((l): l is LinhaDeLancamento => l.lancamento !== null);

function daConferencia({ linhas }: FluxoDoMes, coluna: LinhaDeConferencia['coluna']): ItemDoFechamento[] {
  return linhas.flatMap((l) => (l.lancamento === null && l.coluna === coluna ? [{ data: l.data, valorCentavos: l.valor, item: null }] : []));
}

/** O que cada linha moveu no saldo menos o que ela conta no quadro. Só sobra no realizado que não segue conferência nenhuma. */
function foraDoSaldo({ saldoAnterior, linhas }: FluxoDoMes): ItemDoFechamento[] {
  let antes = saldoAnterior ?? 0;
  return linhas.flatMap((l) => {
    const moveu = (l.saldo ?? antes) - antes;
    antes += moveu;
    if (l.lancamento === null) return [];
    const sobra = moveu - (l.coluna === 'entreContas' ? 0 : l.valor);
    return sobra === 0 ? [] : [doLancamento(l, sobra)];
  });
}

function doLancamento({ lancamento }: LinhaDeLancamento, valorCentavos: number): ItemDoFechamento {
  const { data, status } = lancamento;
  const certeza = { previsto: status === 'previsto', podeMudar: podeMudar(lancamento, undefined) };
  return { data, valorCentavos, item: { tipo: 'lancamento', mes: mesDe(data), data, valorCentavos, ...certeza, lancamento } };
}

/** Os [itens] das contas primeiro e, depois, os de cada fatura de cartão, na ordem em que elas saem da conta. */
function agrupados(itens: readonly ItemDoFechamento[], faturas: ReadonlyMap<string, Fatura>): GrupoDoFechamento[] {
  const porFatura = new Map<Fatura | null, ItemDoFechamento[]>();
  for (const item of itens) {
    const fatura = faturaDo(item.item, faturas);
    porFatura.set(fatura, [...(porFatura.get(fatura) ?? []), item]);
  }
  const paga = (fatura: Fatura | null) => (fatura === null ? '' : `${fatura.noFluxo.data} ${fatura.id}`);
  return [...porFatura]
    .sort(([a], [b]) => comparar(paga(a), paga(b)))
    .map(([fatura, dela]) => ({
      fatura,
      valorCentavos: somar(dela.map((i) => i.valorCentavos)),
      itens: dela.toSorted((a, b) => comparar(a.data, b.data)),
    }));
}

/** A fatura que cobra o [item], ou `null` no que sai direto da conta, como a fatura da planilha, que não tem cartão. */
function faturaDo(item: ItemDoRelatorio | null, faturas: ReadonlyMap<string, Fatura>): Fatura | null {
  if (item === null || item.tipo === 'lancamento') return null;
  return item.tipo === 'fatura' ? (faturas.get(item.fatura.id) ?? null) : item.fatura;
}

const comparar = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);
