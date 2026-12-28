import { dividir, somar } from './centavos.ts';
import { type Dia, maisMeses, type Mes, mesDe } from './dias.ts';
import { faturasDe, valoresDasParcelas } from './faturas.ts';
import type { Casa, Categoria, Compra, Lancamento } from './modelos.ts';
import { podeMudar } from './previsto.ts';
import { contasDoFluxo, mexeNoFluxo } from './saldoProjetado.ts';

/** Quantos meses antes do que está à vista o relatório mostra, e no máximo quantos a média junta. */
const MESES_ANTES = 6;

/**
 * O que põe valor no relatório.
 *
 * @property valorCentavos o que ele soma no bloco dele: a receita e a despesa são positivas. Só a fatura pode ser
 * negativa, quando o banco cobrou menos que as compras lançadas.
 * @property previsto se ainda não aconteceu: o lançamento previsto, a compra com data futura e a parcela de um mês
 * que não chegou.
 * @property podeMudar se o valor ainda não é certo. O da compra e o da parcela já é, mesmo antes do dia.
 * @property parcela qual das parcelas da compra ela é, a partir de 1.
 * @property comprasCentavos o que as compras lançadas somam na [fatura], negativo como ela. É 0 na que não tem nenhuma,
 * como a da planilha.
 */
export type ItemDoRelatorio = { mes: Mes; data: Dia; valorCentavos: number; previsto: boolean; podeMudar: boolean } & (
  | { tipo: 'lancamento'; lancamento: Lancamento }
  | { tipo: 'compra'; compra: Compra; parcela: number }
  | { tipo: 'fatura'; fatura: Lancamento; comprasCentavos: number }
);

/**
 * Uma soma no mês à vista e nos outros.
 *
 * @property valorCentavos o valor projetado, com tudo o que é previsto.
 * @property podeMudarCentavos a parte de [valorCentavos] que ainda pode mudar. O resto dele é o valor real.
 * @property porMes a soma em cada um dos meses do relatório, na ordem deles.
 * @property mediaCentavos a média dos meses que contam nela, ou `null` quando nenhum conta.
 */
export type Soma = { valorCentavos: number; podeMudarCentavos: number; porMes: number[]; mediaCentavos: number | null };

/** Os [itens] do mês à vista numa subcategoria ou, com a [categoria] `null`, direto na categoria do grupo. */
export type Parte = Soma & { categoria: string | null; itens: ItemDoRelatorio[] };

/**
 * Uma linha do relatório, com o que há dentro dela.
 *
 * @property id o da categoria ou, nos outros dois tipos, o próprio [tipo].
 * @property tipo `semCategoria` junta o que não tem uma, e `semCompra`, o que as faturas cobraram além das compras
 * lançadas.
 */
export type Grupo = Soma & { id: string; tipo: 'categoria' | 'semCategoria' | 'semCompra'; partes: Parte[] };

/** As receitas ou as despesas, com os [grupos] do maior valor para o menor. */
export type Bloco = Soma & { grupos: Grupo[] };

/**
 * As receitas e as despesas de um mês, por categoria, ao lado dos meses anteriores.
 *
 * @property meses o [mes] e os 6 anteriores, do mais novo para o mais antigo.
 * @property mesesDaMedia os que entram na média: os já encerrados, menos o primeiro da casa, que começou no meio.
 * @property sobra as receitas menos as despesas.
 */
export type Relatorio = { mes: Mes; meses: Mes[]; mesesDaMedia: Mes[]; receitas: Bloco; despesas: Bloco; sobra: Soma };

/**
 * O relatório do [mes], com o previsto junto, e quanto dele ainda pode mudar. Cada coisa conta uma vez:
 *
 * - A receita e a despesa contam no mês da data.
 * - A compra no cartão conta no mês em que foi feita, e a parcelada, uma parcela por mês a partir dele. A estornada não
 *   conta em mês nenhum.
 * - A fatura não conta, porque as compras dela já contam. Da que tem o valor do banco, conta a diferença para elas, no
 *   mês em que é paga. A da planilha, que não tem compra nenhuma, conta inteira.
 * - A transferência não é gasto nem ganho.
 * - O que é de uma conta fora do fluxo de caixa não conta: só o saldo dela o mostra.
 *
 * O que a fatura aberta ainda deve receber de compras, que é só estimativa, fica de fora.
 */
export function relatorioDoMes(casa: Casa, mes: Mes, hoje: Dia): Relatorio {
  const meses = Array.from({ length: MESES_ANTES + 1 }, (_, i) => maisMeses(mes, -i));
  const inicio = primeiroMes(casa);
  const mesesDaMedia = meses.slice(1).filter((m) => inicio !== null && m > inicio && m < mesDe(hoje));
  const somaDe = (porMes: number[], podeMudarCentavos: number): Soma => {
    const naMedia = porMes.filter((_, i) => mesesDaMedia.includes(meses[i]));
    const mediaCentavos = naMedia.length === 0 ? null : dividir(somar(naMedia), naMedia.length);
    return { valorCentavos: porMes[0], podeMudarCentavos, porMes, mediaCentavos };
  };
  const somados = (itens: readonly ItemDoRelatorio[]) =>
    somaDe(
      meses.map((m) => somar(itens.filter((i) => i.mes === m).map((i) => i.valorCentavos))),
      somar(itens.filter((i) => i.mes === mes && i.podeMudar).map((i) => i.valorCentavos)),
    );

  const categorias = new Map(casa.categorias.map((c) => [c.id, c]));
  const bloco = (itens: readonly ItemDoRelatorio[]): Bloco => {
    const porGrupo = agrupar(itens, (i) => lugarDoItem(i, categorias).grupo);
    const grupos = [...porGrupo].map(([id, doGrupo]): Grupo => {
      const porParte = agrupar(doGrupo, (i) => lugarDoItem(i, categorias).parte);
      const partes = [...porParte].map(([categoria, daParte]): Parte => {
        const doMes = daParte.filter((i) => i.mes === mes).sort((a, b) => (a.data === b.data ? 0 : a.data < b.data ? -1 : 1));
        return { categoria, itens: doMes, ...somados(daParte) };
      });
      const tipo = id === 'semCategoria' || id === 'semCompra' ? id : 'categoria';
      return { id, tipo, partes: naOrdem(partes, (p) => p.categoria, categorias), ...somados(doGrupo) };
    });
    return { grupos: naOrdem(grupos, (g) => g.id, categorias), ...somados(itens) };
  };

  const itens = itensDe(casa, hoje).filter((i) => meses.includes(i.mes));
  const ehReceita = (i: ItemDoRelatorio) => i.tipo === 'lancamento' && i.lancamento.natureza === 'receita';
  const receitas = bloco(itens.filter(ehReceita));
  const despesas = bloco(itens.filter((i) => !ehReceita(i)));
  const sobra = somaDe(
    receitas.porMes.map((valor, i) => valor - despesas.porMes[i]),
    receitas.podeMudarCentavos - despesas.podeMudarCentavos,
  );
  return { mes, meses, mesesDaMedia, receitas, despesas, sobra };
}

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

/** Tudo o que conta na [casa], em qualquer mês. */
function itensDe({ contas, lancamentos, compras, cartoes }: Casa, hoje: Dia): ItemDoRelatorio[] {
  const caixa = contasDoFluxo(contas);
  const gravadas = new Map(
    faturasDe(compras, cartoes, lancamentos)
      .filter((f) => f.gravada !== null)
      .map((f) => [f.id, f]),
  );
  const doLancamento = (l: Lancamento) => ({
    mes: mesDe(l.data),
    data: l.data,
    previsto: l.status === 'previsto',
    podeMudar: podeMudar(l, gravadas.get(l.id)),
  });
  return [
    ...lancamentos.filter((l) => mexeNoFluxo(l, caixa)).flatMap((l): ItemDoRelatorio[] => {
      switch (l.natureza) {
        case 'receita':
          return [{ tipo: 'lancamento', ...doLancamento(l), valorCentavos: l.valorCentavos, lancamento: l }];
        case 'despesa':
          return [{ tipo: 'lancamento', ...doLancamento(l), valorCentavos: 0 - l.valorCentavos, lancamento: l }];
        case 'fatura': {
          const comprasCentavos = gravadas.get(l.id)?.somaCentavos ?? 0;
          const valorCentavos = comprasCentavos - l.valorCentavos;
          return valorCentavos === 0 ? [] : [{ tipo: 'fatura', ...doLancamento(l), valorCentavos, fatura: l, comprasCentavos }];
        }
        case 'transferencia':
          return [];
      }
    }),
    ...compras
      .filter((c) => c.estornadaEm === null)
      .flatMap((compra) =>
        valoresDasParcelas(compra).map((valor, i): ItemDoRelatorio => {
          const mes = maisMeses(mesDe(compra.data), i);
          const previsto = compra.data > hoje || mes > mesDe(hoje);
          return { tipo: 'compra', mes, data: compra.data, valorCentavos: 0 - valor, previsto, podeMudar: false, compra, parcela: i + 1 };
        }),
      ),
  ];
}

/**
 * O primeiro mês com algo do push ou da planilha, que é desde quando o app vê a casa toda, ou `null` numa casa vazia. O
 * lançado à mão com data de antes não conta: sozinho, ele poria na média meses em que falta o resto. Sem nada do push
 * nem da planilha, vale o primeiro de todos.
 */
function primeiroMes({ lancamentos, compras }: Casa): Mes | null {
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
  const { categoria: id } = item.tipo === 'compra' ? item.compra : item.lancamento;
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
  const nome = (l: T) => categorias.get(idDe(l) ?? '')?.nome ?? null;
  return linhas.toSorted((a, b) => {
    if (a.valorCentavos !== b.valorCentavos) return b.valorCentavos - a.valorCentavos;
    const daMedia = (b.mediaCentavos ?? 0) - (a.mediaCentavos ?? 0);
    if (daMedia !== 0) return daMedia;
    const [deA, deB] = [nome(a), nome(b)];
    // O que não é categoria vem depois.
    if (deA === null || deB === null) return Number(deA === null) - Number(deB === null);
    return deA.localeCompare(deB, 'pt-BR');
  });
}
