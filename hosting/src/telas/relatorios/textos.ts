import { type Dia, mesDe } from '../../regras/dias.ts';
import type { Categoria } from '../../regras/modelos.ts';
import type { Grupo, ItemDoRelatorio, Relatorio, Soma } from '../../regras/relatorio.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { diaMesEAno, mesPorExtenso, reais } from '../formatos.ts';

/* Os textos dos relatórios. */

export type Lado = 'receitas' | 'despesas';

export const TITULO: Record<Lado | 'sobra', string> = { receitas: 'Receitas', despesas: 'Despesas', sobra: 'Sobra' };

export const SOBRE_O_SALDO =
  'O real tem o que já aconteceu e o previsto de valor confirmado. O projetado tem também o que ainda pode mudar, como a conta de luz e a fatura sem o valor do banco.';

export const SEM_SALDO = 'Sem conferência até o fim deste mês, não há saldo.';

export const SEM_NADA: Record<Lado, string> = {
  receitas: 'Nenhuma receita neste mês nem nos 6 anteriores.',
  despesas: 'Nenhuma despesa neste mês nem nos 6 anteriores.',
};

export const SOBRE_A_FATURA =
  'O que as faturas com o valor do banco cobraram além das compras lançadas: tarifa, juros ou compra que faltou lançar. Com o sinal de menos, o banco cobrou menos que as compras.';

const DOS_OUTROS: Record<Exclude<Grupo['tipo'], 'categoria'>, string> = {
  semCategoria: 'Sem categoria',
  semCompra: 'Fatura sem compra lançada',
};

/** O nome da linha do relatório com este [id], que é o de uma categoria ou um dos outros tipos dela. */
export function nomeDoGrupo(id: string, categorias: readonly Categoria[]): string {
  if (id === 'semCategoria' || id === 'semCompra') return DOS_OUTROS[id];
  return categorias.find((c) => c.id === id)?.nome ?? DOS_OUTROS.semCategoria;
}

/** O nome de uma parte da categoria: a subcategoria, ou o que foi posto direto na categoria. */
export function nomeDaParte(id: string | null, categorias: readonly Categoria[]): string {
  return categorias.find((c) => c.id === id)?.nome ?? 'Sem subcategoria';
}

/** De que meses a média é e, num mês que ainda não acabou, o que o relatório não conta. */
export function textoDaMedia({ mes, mesesDaMedia }: Relatorio, hoje: Dia): string {
  const [ultimo, primeiro] = [mesesDaMedia[0], mesesDaMedia[mesesDaMedia.length - 1]];
  const daMedia =
    ultimo === undefined
      ? 'Sem média ainda: ela precisa de um mês inteiro antes deste, e o primeiro mês da casa não conta.'
      : ultimo === primeiro
        ? `A média é de 1 mês: ${mesPorExtenso(ultimo)}.`
        : `A média é de ${mesesDaMedia.length} meses: de ${mesPorExtenso(primeiro)} a ${mesPorExtenso(ultimo)}.`;
  return mes < mesDe(hoje) ? daMedia : `${daMedia} O previsto está na soma, menos as compras no cartão que ainda vão ser feitas.`;
}

/** "média R$ 90,00", ou `null` quando nenhum mês conta nela. */
export function textoMedia(centavos: number | null): string | null {
  return centavos === null ? null : `média ${reais(centavos)}`;
}

/** "real R$ 90,00", sem o que ainda pode mudar, ou `null` quando ele é o próprio valor projetado. */
export function textoReal({ valorCentavos, podeMudarCentavos }: Soma): string | null {
  return podeMudarCentavos === 0 ? null : `real ${reais(valorCentavos - podeMudarCentavos)}`;
}

/**
 * Um item do relatório como a tela o mostra.
 *
 * @property id o do lançamento ou da compra, ou `null` na fatura, que se abre no fluxo de caixa.
 */
export type ItemNaTela = { chave: string; id: string | null; nome: string; detalhe: string; valorCentavos: number };

export function itemNaTela(item: ItemDoRelatorio, nomes: Nomes): ItemNaTela {
  const { data, valorCentavos, previsto } = item;
  const certeza = previsto && (item.podeMudar ? 'pode mudar' : 'confirmado');
  const juntas = (...partes: (string | false | null)[]) => partes.filter((parte) => parte).join(' · ');
  const dia = diaMesEAno(data);
  if (item.tipo === 'fatura') {
    const { id, descricao, origem, valorCentavos: cobrado } = item.fatura;
    const detalhe =
      item.comprasCentavos === 0
        ? 'nenhuma compra lançada'
        : `o banco cobrou ${reais(0 - cobrado)}, e as compras somam ${reais(0 - item.comprasCentavos)}`;
    return {
      chave: id,
      id: null,
      nome: descricao,
      detalhe: juntas(dia, previsto && 'prevista', certeza, origem === 'import' && 'planilha', detalhe),
      valorCentavos,
    };
  }
  if (item.tipo === 'compra') {
    const { compra, parcela } = item;
    return {
      chave: compra.id,
      id: compra.id,
      nome: compra.parcelas > 1 ? `${compra.descricao} ${parcela}/${compra.parcelas}` : compra.descricao,
      detalhe: juntas(dia, previsto && 'prevista', compra.origem === 'captura' && 'push', nomes.cartao(compra.cartao)),
      valorCentavos,
    };
  }
  const { lancamento: l } = item;
  return {
    chave: l.id,
    id: l.id,
    nome: l.descricao,
    detalhe: juntas(
      dia,
      previsto && 'previsto',
      certeza,
      l.origem === 'import' && 'planilha',
      l.origem === 'captura' && 'push',
      l.recorrencia !== null && 'recorrente',
      l.conta !== null && nomes.conta(l.conta),
    ),
    valorCentavos,
  };
}
