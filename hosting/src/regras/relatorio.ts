import { dividir, somar } from './centavos.ts';
import { type Dia, maisMeses, type Mes, mesDe } from './dias.ts';
import type { Fatura, ItemDaFatura } from './faturas.ts';
import type { Casa, Categoria, Compra, Lancamento } from './modelos.ts';
import { podeMudar } from './previsto.ts';
import { contasDoFluxo, mexeNoFluxo } from './saldoProjetado.ts';

/** Quantos meses antes do que está à vista o relatório mostra, e no máximo quantos a média junta. */
const MESES_ANTES = 12;

/** Quantos meses o saldo por categoria junta, com o que está à vista. */
const MESES_DO_SALDO = 12;

/**
 * O que põe valor no relatório.
 *
 * @property mes o mês em que ele conta: o da data ou, na compra, o em que a fatura dela sai da conta.
 * @property data o dia dele: na compra, o em que ela foi feita, e no crédito, o do estorno.
 * @property valorCentavos o que ele soma no bloco dele: a receita e a despesa são positivas. O crédito do estorno é
 * negativo, e a fatura também, quando o banco cobrou menos que as compras lançadas.
 * @property previsto se ainda não aconteceu. A compra é prevista até a fatura dela ser paga.
 * @property podeMudar se o valor ainda não é certo. O da compra se acerta com o valor do banco na fatura dela.
 * @property comprasCentavos o que as compras lançadas somam na [fatura], negativo como ela, ou positivo se os créditos
 * passam delas. É 0 na que não tem nenhuma, como a da planilha.
 */
export type ItemDoRelatorio = { mes: Mes; data: Dia; valorCentavos: number; previsto: boolean; podeMudar: boolean } & (
  | { tipo: 'lancamento'; lancamento: Lancamento }
  | { tipo: 'compra'; item: ItemDaFatura; fatura: Fatura }
  | { tipo: 'fatura'; fatura: Lancamento; comprasCentavos: number }
  | { tipo: 'estimativa'; fatura: Fatura }
);

/**
 * Uma soma no mês à vista e nos outros.
 *
 * @property valorCentavos o valor projetado, com tudo o que é previsto.
 * @property podeMudarCentavos a parte de [valorCentavos] que ainda pode mudar. O resto dele é o valor confirmado.
 * @property porMes a soma em cada um dos meses do relatório, na ordem deles.
 * @property mediaCentavos a média dos meses que contam nela, ou `null` quando nenhum conta.
 */
export type Soma = { valorCentavos: number; podeMudarCentavos: number; porMes: number[]; mediaCentavos: number | null };

/** O que aconteceu mais o previsto de valor confirmado: a soma sem o que ainda pode mudar. */
export const confirmadoDe = ({ valorCentavos, podeMudarCentavos }: Pick<Soma, 'valorCentavos' | 'podeMudarCentavos'>): number =>
  valorCentavos - podeMudarCentavos;

/** Os [itens] do mês à vista numa subcategoria ou, com a [categoria] `null`, direto na categoria do grupo. */
export type Parte = Soma & { categoria: string | null; itens: ItemDoRelatorio[] };

/**
 * Uma linha do relatório, com o que há dentro dela.
 *
 * @property id o da categoria ou, nos outros dois tipos, o próprio [tipo].
 * @property tipo `semCategoria` junta o que não tem uma, `semCompra`, o que as faturas cobraram além das compras
 * lançadas, e `estimativa`, o que as faturas abertas e as próximas ainda devem receber de compras.
 */
export type Grupo = Soma & { id: string; tipo: 'categoria' | 'semCategoria' | 'semCompra' | 'estimativa'; partes: Parte[] };

/** As receitas ou as despesas, com os [grupos] do maior valor para o menor. */
export type Bloco = Soma & { grupos: Grupo[] };

/**
 * O que entrou menos o que saiu: positivo no lucro, negativo no prejuízo.
 *
 * @property valorCentavos o saldo do mês à vista, projetado, com tudo o que é previsto.
 * @property porMes o de cada um dos 12 meses até o à vista, do mais novo para o mais antigo.
 * @property em12MesesCentavos a soma de [porMes].
 */
export type Saldo = { valorCentavos: number; porMes: number[]; em12MesesCentavos: number };

/** Um [item] do mês à vista com o que ele faz no saldo: a despesa diminui. */
export type ItemDoSaldo = { item: ItemDoRelatorio; valorCentavos: number };

/** O saldo de uma subcategoria ou, com a [categoria] `null`, do que foi posto direto na categoria. */
export type ParteDoSaldo = Saldo & { categoria: string | null; itens: ItemDoSaldo[] };

/** O saldo da categoria [id], que tem receita e despesa nos 12 meses. As [partes] somam o que ela soma. */
export type SaldoDaCategoria = Saldo & { id: string; partes: ParteDoSaldo[] };

/**
 * As receitas e as despesas de um mês, por categoria, ao lado dos meses anteriores.
 *
 * @property meses o [mes] e os 12 anteriores, do mais novo para o mais antigo.
 * @property mesesDaMedia os que entram na média: os 12 últimos já encerrados, menos o primeiro da casa, que começou no
 * meio. No mês à frente, são os mesmos do mês de hoje, e podem não estar em [meses].
 * @property resultado as receitas menos as despesas.
 * @property saldos o saldo de cada categoria que tem os dois lados, do maior para o menor.
 */
export type Relatorio = {
  mes: Mes;
  meses: Mes[];
  mesesDaMedia: Mes[];
  receitas: Bloco;
  despesas: Bloco;
  resultado: Soma;
  saldos: SaldoDaCategoria[];
};

/**
 * O relatório do [mes], com o previsto junto, e quanto dele ainda pode mudar. Cada coisa conta uma vez:
 *
 * - A receita e a despesa contam no mês da data.
 * - A compra no cartão conta na categoria dela, no mês em que a fatura é paga, e a parcelada, uma parcela em cada
 *   fatura. O crédito do estorno abate na fatura em que cai, e a compra riscada não conta.
 * - Da fatura conta só o que passa das compras: a diferença para o valor do banco e, na que ainda recebe compras, a
 *   estimativa do que falta. A da planilha, que não tem compra nenhuma, conta inteira.
 * - A transferência não é gasto nem ganho.
 * - O que é de uma conta fora do fluxo de caixa não conta: só o saldo dela o mostra.
 *
 * Assim o resultado é igual às entradas menos as saídas do fluxo de caixa do mês, sem as transferências.
 *
 * @param faturas as da casa, com a projeção, como o fluxo de caixa as usa.
 */
export function relatorioDoMes(casa: Casa, faturas: readonly Fatura[], mes: Mes, hoje: Dia): Relatorio {
  const meses = Array.from({ length: MESES_ANTES + 1 }, (_, i) => maisMeses(mes, -i));
  const inicio = primeiroMes(casa.lancamentos, faturas.flatMap((f) => f.itens.map((item) => item.compra)));
  const fimDaMedia = mes < mesDe(hoje) ? mes : mesDe(hoje);
  const mesesDaMedia = Array.from({ length: MESES_ANTES }, (_, i) => maisMeses(fimDaMedia, -1 - i)).filter(
    (m) => inicio !== null && m > inicio,
  );
  const somados = (itens: readonly ItemDoRelatorio[], valorDe = (i: ItemDoRelatorio) => i.valorCentavos): Soma => {
    const somaDos = (quais: (i: ItemDoRelatorio) => boolean) => somar(itens.filter(quais).map(valorDe));
    const porMes = meses.map((m) => somaDos((i) => i.mes === m));
    const daMedia = somaDos((i) => mesesDaMedia.includes(i.mes));
    return {
      valorCentavos: porMes[0],
      podeMudarCentavos: somaDos((i) => i.mes === mes && i.podeMudar),
      porMes,
      mediaCentavos: mesesDaMedia.length === 0 ? null : dividir(daMedia, mesesDaMedia.length),
    };
  };

  const categorias = new Map(casa.categorias.map((c) => [c.id, c]));
  const bloco = (itens: readonly ItemDoRelatorio[]): Bloco => {
    const porGrupo = agrupar(itens, (i) => lugarDoItem(i, categorias).grupo);
    const grupos = [...porGrupo].map(([id, doGrupo]): Grupo => {
      const porParte = agrupar(doGrupo, (i) => lugarDoItem(i, categorias).parte);
      const partes = [...porParte].map(([categoria, daParte]): Parte => {
        const doMes = daParte.filter((i) => i.mes === mes).sort(porData);
        return { categoria, itens: doMes, ...somados(daParte) };
      });
      const tipo = id === 'semCategoria' || id === 'semCompra' || id === 'estimativa' ? id : 'categoria';
      return { id, tipo, partes: naOrdem(partes, (p) => p.categoria, categorias), ...somados(doGrupo) };
    });
    return { grupos: naOrdem(grupos, (g) => g.id, categorias), ...somados(itens) };
  };

  const itens = itensDe(casa, faturas).filter((i) => meses.includes(i.mes) || mesesDaMedia.includes(i.mes));
  const ehReceita = (i: ItemDoRelatorio) => i.tipo === 'lancamento' && i.lancamento.natureza === 'receita';
  const receitas = bloco(itens.filter(ehReceita));
  const despesas = bloco(itens.filter((i) => !ehReceita(i)));
  const resultado = somados(itens, (i) => (ehReceita(i) ? i.valorCentavos : 0 - i.valorCentavos));
  return { mes, meses, mesesDaMedia, receitas, despesas, resultado, saldos: saldosDe(receitas, despesas, categorias) };
}

/**
 * O saldo de cada categoria que tem receita e despesa nos 12 meses até o à vista. A que só tem um dos lados já está
 * inteira no bloco dele.
 */
function saldosDe(receitas: Bloco, despesas: Bloco, categorias: ReadonlyMap<string, Categoria>): SaldoDaCategoria[] {
  const dosDois = receitas.grupos.flatMap((ganho) => {
    const gasto = despesas.grupos.find((g) => g.id === ganho.id);
    return ganho.tipo === 'categoria' && gasto !== undefined && temValor(ganho) && temValor(gasto) ? [{ ganho, gasto }] : [];
  });
  const saldos = dosDois.map(({ ganho, gasto }): SaldoDaCategoria => {
    const ids = new Set([...ganho.partes, ...gasto.partes].map((p) => p.categoria));
    const partes = [...ids].map((categoria): ParteDoSaldo => {
      const [entrou, saiu] = [ganho, gasto].map((g) => g.partes.find((p) => p.categoria === categoria));
      const itens = [
        ...(entrou?.itens ?? []).map((item) => ({ item, valorCentavos: item.valorCentavos })),
        ...(saiu?.itens ?? []).map((item) => ({ item, valorCentavos: 0 - item.valorCentavos })),
      ];
      return { categoria, itens: itens.sort((a, b) => porData(a.item, b.item)), ...saldoEntre(entrou, saiu) };
    });
    const comValor = partes.filter((p) => p.itens.length > 0 || p.porMes.some((valor) => valor !== 0));
    return { id: ganho.id, partes: doMaiorSaldo(comValor, (p) => p.categoria, categorias), ...saldoEntre(ganho, gasto) };
  });
  return doMaiorSaldo(saldos, (s) => s.id, categorias);
}

const temValor = ({ porMes }: Soma) => porMes.slice(0, MESES_DO_SALDO).some((valor) => valor !== 0);

/** O que [entrou] menos o que [saiu]. O lado que não existe é zero. */
function saldoEntre(entrou: Soma | undefined, saiu: Soma | undefined): Saldo {
  const porMes = Array.from({ length: MESES_DO_SALDO }, (_, i) => (entrou?.porMes[i] ?? 0) - (saiu?.porMes[i] ?? 0));
  return { valorCentavos: porMes[0], porMes, em12MesesCentavos: somar(porMes) };
}

const porData = (a: ItemDoRelatorio, b: ItemDoRelatorio) => (a.data === b.data ? 0 : a.data < b.data ? -1 : 1);

function agrupar<C>(itens: readonly ItemDoRelatorio[], chaveDe: (item: ItemDoRelatorio) => C): Map<C, ItemDoRelatorio[]> {
  const grupos = new Map<C, ItemDoRelatorio[]>();
  for (const item of itens) {
    const chave = chaveDe(item);
    const grupo = grupos.get(chave);
    if (grupo === undefined) grupos.set(chave, [item]);
    else grupo.push(item);
  }
  return grupos;
}

/** Tudo o que conta na [casa], em qualquer mês. A fatura que não é de um cartão dela, como a da planilha, vai inteira. */
function itensDe({ contas, lancamentos }: Casa, faturas: readonly Fatura[]): ItemDoRelatorio[] {
  const caixa = contasDoFluxo(contas);
  const gravadas = new Set(faturas.flatMap((f) => (f.gravada === null ? [] : [f.gravada.id])));
  const dosLancamentos = lancamentos
    .filter((l) => l.natureza !== 'transferencia' && !gravadas.has(l.id) && mexeNoFluxo(l, caixa))
    .map((l): ItemDoRelatorio => {
      const comuns = { ...quando(l), podeMudar: podeMudar(l, undefined) };
      if (l.natureza === 'receita') return { tipo: 'lancamento', ...comuns, valorCentavos: l.valorCentavos, lancamento: l };
      const valorCentavos = 0 - l.valorCentavos;
      if (l.natureza === 'despesa') return { tipo: 'lancamento', ...comuns, valorCentavos, lancamento: l };
      return { tipo: 'fatura', ...comuns, valorCentavos, fatura: l, comprasCentavos: 0 };
    });
  return [...dosLancamentos, ...faturas.filter((f) => mexeNoFluxo(f.noFluxo, caixa)).flatMap(itensDaFatura)];
}

/**
 * O que a [fatura] põe no mês em que é paga: as compras dela e o que passa delas. Juntos, somam o que ela tira da conta. As
 * previstas só entram na que é a soma das compras. Com o valor do banco, ela não as soma, e o que o banco ainda não cobrou
 * apareceria como gasto feito.
 */
function itensDaFatura(fatura: Fatura): ItemDoRelatorio[] {
  const { itens, gravada, noFluxo, somaCentavos } = fatura;
  const comuns = { ...quando(noFluxo), podeMudar: podeMudar(noFluxo, fatura) };
  const previstas = gravada === null ? fatura.previstas : [];
  const comprasCentavos = somaCentavos + (gravada === null ? fatura.previstasCentavos : 0);
  const semEstimativa = gravada?.valorCentavos ?? Math.min(comprasCentavos, 0);
  const semCompra = comprasCentavos - semEstimativa;
  const estimativa = semEstimativa - noFluxo.valorCentavos;
  return [
    ...[...itens, ...previstas]
      .filter((item) => item.situacao !== 'riscado')
      .map((item): ItemDoRelatorio => {
        return { tipo: 'compra', ...comuns, data: item.data, valorCentavos: 0 - item.valorCentavos, item, fatura };
      }),
    ...(semCompra === 0 ? [] : [{ tipo: 'fatura' as const, ...comuns, valorCentavos: semCompra, fatura: fatura.lancamento, comprasCentavos }]),
    ...(estimativa === 0 ? [] : [{ tipo: 'estimativa' as const, ...comuns, valorCentavos: estimativa, fatura }]),
  ];
}

const quando = ({ data, status }: Lancamento) => ({ mes: mesDe(data), data, previsto: status === 'previsto' });

/**
 * O primeiro mês com algo do push ou da planilha, que é desde quando o app vê a casa toda, ou `null` numa casa vazia. O
 * lançado à mão com data de antes não conta: sozinho, ele poria na média meses em que falta o resto. Sem nada do push
 * nem da planilha, vale o primeiro de todos.
 */
function primeiroMes(lancamentos: readonly Lancamento[], compras: readonly Compra[]): Mes | null {
  const todos = [...lancamentos, ...compras];
  const automaticos = todos.filter((i) => i.origem !== 'manual');
  const primeiro = (automaticos.length > 0 ? automaticos : todos).map((i) => i.data).sort()[0];
  return primeiro === undefined ? null : mesDe(primeiro);
}

/**
 * O grupo do [item] e a parte dentro dele. A categoria arquivada continua com o que já tem. A que não existe mais é
 * como não ter nenhuma, e a subcategoria cuja categoria não existe mais vira um grupo.
 */
function lugarDoItem(item: ItemDoRelatorio, categorias: ReadonlyMap<string, Categoria>): { grupo: string; parte: string | null } {
  if (item.tipo === 'fatura') return { grupo: 'semCompra', parte: null };
  if (item.tipo === 'estimativa') return { grupo: 'estimativa', parte: null };
  const { categoria: id } = item.tipo === 'compra' ? item.item.compra : item.lancamento;
  const categoria = categorias.get(id ?? '');
  if (categoria === undefined) return { grupo: 'semCategoria', parte: null };
  if (categoria.mae === null || !categorias.has(categoria.mae)) return { grupo: categoria.id, parte: null };
  return { grupo: categoria.mae, parte: categoria.id };
}

/**
 * As [linhas] do maior valor para o menor e, no mesmo valor, da maior média para a menor e pelo nome. A que não tem nada
 * no mês à vista, só nos outros, fica com zero.
 */
function naOrdem<T extends Soma>(
  linhas: readonly T[],
  idDe: (linha: T) => string | null,
  categorias: ReadonlyMap<string, Categoria>,
): T[] {
  return linhas.toSorted(
    (a, b) =>
      b.valorCentavos - a.valorCentavos || (b.mediaCentavos ?? 0) - (a.mediaCentavos ?? 0) || peloNome(idDe(a), idDe(b), categorias),
  );
}

/** As [linhas] do maior saldo do mês para o menor e, no mesmo saldo, do maior nos 12 meses para o menor e pelo nome. */
function doMaiorSaldo<T extends Saldo>(
  linhas: readonly T[],
  idDe: (linha: T) => string | null,
  categorias: ReadonlyMap<string, Categoria>,
): T[] {
  return linhas.toSorted(
    (a, b) =>
      b.valorCentavos - a.valorCentavos || b.em12MesesCentavos - a.em12MesesCentavos || peloNome(idDe(a), idDe(b), categorias),
  );
}

/** A ordem de duas categorias pelo nome. O que não é categoria vem depois. */
function peloNome(a: string | null, b: string | null, categorias: ReadonlyMap<string, Categoria>): number {
  const [deA, deB] = [a, b].map((id) => categorias.get(id ?? '')?.nome);
  if (deA === undefined || deB === undefined) return Number(deA === undefined) - Number(deB === undefined);
  return deA.localeCompare(deB, 'pt-BR');
}
