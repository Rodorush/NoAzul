package br.com.rodorush.noazul.relatorio

import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fluxo.SaldoProjetado
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.podeMudar
import java.text.Collator
import java.time.LocalDate
import java.time.YearMonth
import java.util.Locale

/** O que põe valor no relatório. */
sealed interface ItemDoRelatorio {
    val mes: YearMonth
    val data: LocalDate

    /**
     * O que ele soma no bloco dele: a receita e a despesa são positivas. Só a fatura pode ser negativa, quando o
     * banco cobrou menos que as compras lançadas.
     */
    val valorCentavos: Long

    /**
     * Se ainda não aconteceu: o lançamento previsto, a compra com data futura e a parcela de um mês que não
     * chegou.
     */
    val previsto: Boolean

    /** Se o valor ainda não é certo. O da compra e o da parcela já é, mesmo antes do dia. */
    val podeMudar: Boolean

    data class DoLancamento(
        val lancamento: Lancamento,
        override val valorCentavos: Long,
        override val podeMudar: Boolean,
    ) : ItemDoRelatorio {
        override val data: LocalDate get() = lancamento.data
        override val mes: YearMonth get() = YearMonth.from(data)
        override val previsto: Boolean get() = lancamento.status == StatusLancamento.PREVISTO
    }

    /** @property parcela qual das parcelas da [compra] ela é, a partir de 1. */
    data class DaCompra(
        val compra: Compra,
        val parcela: Int,
        override val mes: YearMonth,
        override val valorCentavos: Long,
        override val previsto: Boolean,
    ) : ItemDoRelatorio {
        override val data: LocalDate get() = compra.data
        override val podeMudar: Boolean get() = false
    }

    /**
     * O que a [fatura] cobrou além das compras lançadas.
     *
     * @property comprasCentavos o que as compras lançadas somam nela, negativo como ela. É 0 na que não tem
     * nenhuma, como a da planilha.
     */
    data class DaFatura(
        val fatura: Lancamento,
        val comprasCentavos: Long,
        override val podeMudar: Boolean,
    ) : ItemDoRelatorio {
        override val valorCentavos: Long get() = comprasCentavos - fatura.valorCentavos
        override val data: LocalDate get() = fatura.data
        override val mes: YearMonth get() = YearMonth.from(data)
        override val previsto: Boolean get() = fatura.status == StatusLancamento.PREVISTO
    }
}

/**
 * Uma soma no mês à vista e nos outros.
 *
 * @property valorCentavos o valor projetado, com tudo o que é previsto.
 * @property podeMudarCentavos a parte de [valorCentavos] que ainda pode mudar.
 * @property porMes a soma em cada um dos meses do relatório, na ordem deles.
 * @property mediaCentavos a média dos meses que contam nela, ou `null` quando nenhum conta.
 */
data class Soma(val valorCentavos: Long, val podeMudarCentavos: Long, val porMes: List<Long>, val mediaCentavos: Long?) {

    /** O que já aconteceu e o previsto de valor certo. */
    val realCentavos: Long get() = valorCentavos - podeMudarCentavos
}

/** Os [itens] do mês à vista numa subcategoria ou, com a [categoria] `null`, direto na categoria do grupo. */
data class Parte(val categoria: String?, val itens: List<ItemDoRelatorio>, val soma: Soma)

/**
 * Uma linha do relatório, com o que há dentro dela.
 *
 * @property id o da categoria, [SEM_CATEGORIA], com o que não tem uma, ou [SEM_COMPRA], com o que as faturas
 * cobraram além das compras lançadas.
 */
data class Grupo(val id: String, val partes: List<Parte>, val soma: Soma) {
    companion object {
        const val SEM_CATEGORIA = "semCategoria"
        const val SEM_COMPRA = "semCompra"
    }
}

/** As receitas ou as despesas, com os [grupos] do maior valor para o menor. */
data class Bloco(val grupos: List<Grupo>, val soma: Soma)

/**
 * As receitas e as despesas de um mês, por categoria, ao lado dos meses anteriores.
 *
 * @property meses o [mes] e os 6 anteriores, do mais novo para o mais antigo.
 * @property mesesDaMedia os que entram na média: os já encerrados, menos o primeiro da casa, que começou no meio.
 * @property sobra as receitas menos as despesas.
 */
data class Relatorio(
    val mes: YearMonth,
    val meses: List<YearMonth>,
    val mesesDaMedia: List<YearMonth>,
    val receitas: Bloco,
    val despesas: Bloco,
    val sobra: Soma,
) {
    companion object {

        /** Quantos meses antes do que está à vista o relatório mostra, e no máximo quantos a média junta. */
        private const val MESES_ANTES = 6L

        /**
         * O relatório do [mes], com o previsto junto, e quanto dele ainda pode mudar. Cada coisa conta uma vez:
         *
         * - A receita e a despesa contam no mês da data.
         * - A compra no cartão conta no mês em que foi feita, e a parcelada, uma parcela por mês a partir dele. A
         *   estornada não conta em mês nenhum.
         * - A fatura não conta, porque as compras dela já contam. Da que tem o valor do banco, conta a diferença
         *   para elas, no mês em que é paga. A da planilha, que não tem compra nenhuma, conta inteira.
         * - A transferência não é gasto nem ganho.
         * - O que é de uma conta fora do fluxo de caixa não conta: só o saldo dela o mostra.
         *
         * O que a fatura aberta ainda deve receber de compras, que é só estimativa, fica de fora.
         *
         * @param lancamentos os da casa, de qualquer data, só com as faturas gravadas.
         * @param compras as da casa, de qualquer data.
         * @param cartoes os da casa, arquivados incluídos.
         * @param categorias as da casa, arquivadas incluídas.
         * @param contas as da casa, arquivadas incluídas: é por elas que se sabe o que está no fluxo de caixa.
         */
        fun de(
            lancamentos: List<Lancamento>,
            compras: List<Compra>,
            cartoes: List<Cartao>,
            categorias: List<Categoria>,
            contas: List<Conta>,
            mes: YearMonth,
            hoje: LocalDate,
        ): Relatorio {
            val meses = (0..MESES_ANTES).map(mes::minusMonths)
            val inicio = primeiroMes(lancamentos, compras)
            val mesesDaMedia = meses.drop(1).filter { inicio != null && it > inicio && it < YearMonth.from(hoje) }
            val somas = Contas(meses, mesesDaMedia, categorias.associateBy { it.id })

            val caixa = SaldoProjetado.contasDoFluxo(contas)
            val doFluxo = lancamentos.filter { SaldoProjetado.mexeNoFluxo(it, caixa) }
            val itens = itensDe(doFluxo, compras, cartoes, hoje).filter { it.mes in meses }
            val (deReceita, deDespesa) = itens.partition {
                it is ItemDoRelatorio.DoLancamento && it.lancamento.natureza == Natureza.RECEITA
            }
            val receitas = somas.bloco(deReceita)
            val despesas = somas.bloco(deDespesa)
            val sobra = somas.soma(
                receitas.soma.porMes.zip(despesas.soma.porMes, Long::minus),
                receitas.soma.podeMudarCentavos - despesas.soma.podeMudarCentavos,
            )
            return Relatorio(mes, meses, mesesDaMedia, receitas, despesas, sobra)
        }

        /** Tudo o que conta na casa, em qualquer mês. */
        private fun itensDe(
            lancamentos: List<Lancamento>,
            compras: List<Compra>,
            cartoes: List<Cartao>,
            hoje: LocalDate,
        ): List<ItemDoRelatorio> {
            val gravadas = Faturas.de(compras, cartoes, lancamentos).filter { it.gravada != null }.associateBy { it.id }
            val dosLancamentos = lancamentos.mapNotNull { l ->
                val incerto = podeMudar(l, gravadas[l.id])
                when (l.natureza) {
                    Natureza.RECEITA -> ItemDoRelatorio.DoLancamento(l, l.valorCentavos, incerto)
                    Natureza.DESPESA -> ItemDoRelatorio.DoLancamento(l, -l.valorCentavos, incerto)
                    Natureza.FATURA ->
                        ItemDoRelatorio.DaFatura(l, gravadas[l.id]?.somaCentavos ?: 0, incerto).takeIf { it.valorCentavos != 0L }
                    Natureza.TRANSFERENCIA -> null
                }
            }
            val mesDeHoje = YearMonth.from(hoje)
            val dasCompras = compras.filter { it.estornadaEm == null }.flatMap { c ->
                Faturas.valoresDasParcelas(c).mapIndexed { i, valor ->
                    val mes = YearMonth.from(c.data).plusMonths(i.toLong())
                    ItemDoRelatorio.DaCompra(c, i + 1, mes, -valor, previsto = c.data > hoje || mes > mesDeHoje)
                }
            }
            return dosLancamentos + dasCompras
        }

        /**
         * O primeiro mês com algo do push ou da planilha, que é desde quando o app vê a casa toda, ou `null` numa
         * casa vazia. O lançado à mão com data de antes não conta: sozinho, ele poria na média meses em que falta o
         * resto. Sem nada do push nem da planilha, vale o primeiro de todos.
         */
        private fun primeiroMes(lancamentos: List<Lancamento>, compras: List<Compra>): YearMonth? {
            val todos = lancamentos.map { it.origem to it.data } + compras.map { it.origem to it.data }
            val automaticos = todos.filter { (origem, _) -> origem != Origem.MANUAL }
            return automaticos.ifEmpty { todos }.minOfOrNull { (_, data) -> data }?.let(YearMonth::from)
        }
    }
}

/** As contas de um relatório: as somas nos [meses], o primeiro deles à vista, e as linhas por categoria. */
private class Contas(
    private val meses: List<YearMonth>,
    private val mesesDaMedia: List<YearMonth>,
    private val categorias: Map<String, Categoria>,
) {
    private val nomes: Collator = Collator.getInstance(Locale.forLanguageTag("pt-BR"))

    fun soma(porMes: List<Long>, podeMudar: Long): Soma {
        val naMedia = porMes.filterIndexed { i, _ -> meses[i] in mesesDaMedia }
        return Soma(porMes.first(), podeMudar, porMes, if (naMedia.isEmpty()) null else naMedia.sum() / naMedia.size)
    }

    private fun somados(itens: List<ItemDoRelatorio>): Soma {
        val porMes = itens.groupBy { it.mes }
        return soma(
            meses.map { m -> porMes[m].orEmpty().sumOf { it.valorCentavos } },
            porMes[meses.first()].orEmpty().filter { it.podeMudar }.sumOf { it.valorCentavos },
        )
    }

    fun bloco(itens: List<ItemDoRelatorio>): Bloco {
        val grupos = itens.groupBy { lugarDo(it).first }.map { (id, doGrupo) ->
            val partes = doGrupo.groupBy { lugarDo(it).second }.map { (categoria, daParte) ->
                Parte(categoria, daParte.filter { it.mes == meses.first() }.sortedBy { it.data }, somados(daParte))
            }
            Grupo(id, partes.sortedWith(ordem({ it.soma }, { it.categoria })), somados(doGrupo))
        }
        return Bloco(grupos.sortedWith(ordem({ it.soma }, { it.id })), somados(itens))
    }

    /**
     * O grupo do [item] e a parte dentro dele. A categoria arquivada continua com o que já tem. A que não existe
     * mais é como não ter nenhuma, e a subcategoria cuja categoria não existe mais vira um grupo.
     */
    private fun lugarDo(item: ItemDoRelatorio): Pair<String, String?> {
        val id = when (item) {
            is ItemDoRelatorio.DaFatura -> return Grupo.SEM_COMPRA to null
            is ItemDoRelatorio.DaCompra -> item.compra.categoria
            is ItemDoRelatorio.DoLancamento -> item.lancamento.categoria
        }
        val categoria = categorias[id] ?: return Grupo.SEM_CATEGORIA to null
        val mae = categoria.mae?.takeIf { it in categorias } ?: return categoria.id to null
        return mae to categoria.id
    }

    /**
     * Do maior valor para o menor e, no mesmo valor, da maior média para a menor e pelo nome. A linha que não tem
     * nada no mês à vista, só nos outros, fica com zero, e a que não é categoria vem depois.
     */
    private fun <T> ordem(somaDe: (T) -> Soma, idDe: (T) -> String?): Comparator<T> =
        compareByDescending<T> { somaDe(it).valorCentavos }
            .thenByDescending { somaDe(it).mediaCentavos ?: 0 }
            .thenBy(nullsLast(nomes::compare)) { categorias[idDe(it)]?.nome }
}
