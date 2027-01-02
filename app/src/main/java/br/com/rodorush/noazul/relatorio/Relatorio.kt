package br.com.rodorush.noazul.relatorio

import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fatura.ItemDaFatura
import br.com.rodorush.noazul.fatura.SituacaoDoItem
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
    /** O mês em que ele conta: o da data ou, na compra, o em que a fatura dela sai da conta. */
    val mes: YearMonth

    /** O dia dele: na compra, o em que ela foi feita, e no crédito, o do estorno. */
    val data: LocalDate

    /**
     * O que ele soma no bloco dele: a receita e a despesa são positivas. O crédito do estorno é negativo, e a fatura
     * também, quando o banco cobrou menos que as compras lançadas.
     */
    val valorCentavos: Long

    /** Se ainda não aconteceu. A compra é prevista até a fatura dela ser paga. */
    val previsto: Boolean

    /** Se o valor ainda não é certo. O da compra se acerta com o valor do banco na fatura dela. */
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

    /** O [item] da [fatura]: a compra, feita ou prevista, uma parcela dela ou o crédito do estorno. */
    data class DaCompra(val item: ItemDaFatura, val fatura: Fatura) : ItemDoRelatorio {
        override val mes: YearMonth get() = YearMonth.from(fatura.noFluxo.data)
        override val data: LocalDate get() = item.data
        override val valorCentavos: Long get() = -item.valorCentavos
        override val previsto: Boolean get() = fatura.noFluxo.status == StatusLancamento.PREVISTO
        override val podeMudar: Boolean get() = podeMudar(fatura.noFluxo, fatura)
    }

    /**
     * O que a [fatura] cobrou além das compras lançadas.
     *
     * @property comprasCentavos o que as compras lançadas somam nela, com as previstas, negativo como ela, ou positivo se
     * os créditos passam delas. É 0 na que não tem nenhuma, como a da planilha.
     * @property valorCentavos o que ela cobrou a mais que elas, ou negativo se cobrou menos.
     */
    data class DaFatura(
        val fatura: Lancamento,
        val comprasCentavos: Long,
        override val valorCentavos: Long,
        override val podeMudar: Boolean,
    ) : ItemDoRelatorio {
        override val data: LocalDate get() = fatura.data
        override val mes: YearMonth get() = YearMonth.from(data)
        override val previsto: Boolean get() = fatura.status == StatusLancamento.PREVISTO
    }

    /** O que a [fatura] ainda deve receber de compras até fechar, pela projeção dela. */
    data class DaEstimativa(val fatura: Fatura, override val valorCentavos: Long) : ItemDoRelatorio {
        override val data: LocalDate get() = fatura.noFluxo.data
        override val mes: YearMonth get() = YearMonth.from(data)
        override val previsto: Boolean get() = true
        override val podeMudar: Boolean get() = true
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

    /** O que já aconteceu e o previsto de valor confirmado. */
    val confirmadoCentavos: Long get() = valorCentavos - podeMudarCentavos
}

/** Os [itens] do mês à vista numa subcategoria ou, com a [categoria] `null`, direto na categoria do grupo. */
data class Parte(val categoria: String?, val itens: List<ItemDoRelatorio>, val soma: Soma)

/**
 * Uma linha do relatório, com o que há dentro dela.
 *
 * @property id o da categoria, [SEM_CATEGORIA], com o que não tem uma, [SEM_COMPRA], com o que as faturas cobraram além
 * das compras lançadas, ou [ESTIMATIVA], com o que as faturas abertas e as próximas ainda devem receber de compras.
 */
data class Grupo(val id: String, val partes: List<Parte>, val soma: Soma) {
    companion object {
        const val SEM_CATEGORIA = "semCategoria"
        const val SEM_COMPRA = "semCompra"
        const val ESTIMATIVA = "estimativa"
    }
}

/** As receitas ou as despesas, com os [grupos] do maior valor para o menor. */
data class Bloco(val grupos: List<Grupo>, val soma: Soma)

/**
 * O que entrou menos o que saiu: positivo no lucro, negativo no prejuízo.
 *
 * @property porMes o saldo projetado, com tudo o que é previsto, em cada um dos 12 meses até o à vista, do mais novo para
 * o mais antigo.
 */
data class Saldo(val porMes: List<Long>) {

    /** O do mês à vista. */
    val valorCentavos: Long get() = porMes.first()

    val em12MesesCentavos: Long get() = porMes.sum()
}

/** Um [item] do mês à vista com o que ele faz no saldo: a despesa diminui. */
data class ItemDoSaldo(val item: ItemDoRelatorio, val valorCentavos: Long)

/** O saldo de uma subcategoria ou, com a [categoria] `null`, do que foi posto direto na categoria. */
data class ParteDoSaldo(val categoria: String?, val itens: List<ItemDoSaldo>, val saldo: Saldo)

/** O saldo da categoria [id], que tem receita e despesa nos 12 meses. As [partes] somam o que ela soma. */
data class SaldoDaCategoria(val id: String, val partes: List<ParteDoSaldo>, val saldo: Saldo)

/**
 * As receitas e as despesas de um mês, por categoria, ao lado dos meses anteriores.
 *
 * @property meses o [mes] e os 12 anteriores, do mais novo para o mais antigo.
 * @property mesesDaMedia os que entram na média: os 12 últimos já encerrados, menos o primeiro da casa, que começou no
 * meio. No mês à frente, são os mesmos do mês de hoje, e podem não estar em [meses].
 * @property resultado as receitas menos as despesas.
 * @property saldos o saldo de cada categoria que tem os dois lados, do maior para o menor.
 */
data class Relatorio(
    val mes: YearMonth,
    val meses: List<YearMonth>,
    val mesesDaMedia: List<YearMonth>,
    val receitas: Bloco,
    val despesas: Bloco,
    val resultado: Soma,
    val saldos: List<SaldoDaCategoria>,
) {
    companion object {

        /** Quantos meses antes do que está à vista o relatório mostra, e no máximo quantos a média junta. */
        private const val MESES_ANTES = 12L

        /**
         * O relatório do [mes], com o previsto junto, e quanto dele ainda pode mudar. Cada coisa conta uma vez:
         *
         * - A receita e a despesa contam no mês da data.
         * - A compra no cartão conta na categoria dela, no mês em que a fatura é paga, e a parcelada, uma parcela em
         *   cada fatura. O crédito do estorno abate na fatura em que cai, e a compra riscada não conta.
         * - Da fatura conta só o que passa das compras: a diferença para o valor do banco e, na que ainda recebe
         *   compras, a estimativa do que falta. A da planilha, que não tem compra nenhuma, conta inteira.
         * - A transferência não é gasto nem ganho.
         * - O que é de uma conta fora do fluxo de caixa não conta: só o saldo dela o mostra.
         *
         * Assim o resultado é igual às entradas menos as saídas do fluxo de caixa do mês, sem as transferências.
         *
         * @param lancamentos os da casa, de qualquer data, só com as faturas gravadas.
         * @param faturas as da casa, de qualquer mês, com a projeção, como o fluxo de caixa as usa.
         * @param categorias as da casa, arquivadas incluídas.
         * @param contas as da casa, arquivadas incluídas: é por elas que se sabe o que está no fluxo de caixa.
         */
        fun de(
            lancamentos: List<Lancamento>,
            faturas: List<Fatura>,
            categorias: List<Categoria>,
            contas: List<Conta>,
            mes: YearMonth,
            hoje: LocalDate,
        ): Relatorio {
            val meses = (0..MESES_ANTES).map(mes::minusMonths)
            val inicio = primeiroMes(lancamentos, faturas.flatMap { it.itens }.map { it.compra })
            val fimDaMedia = minOf(mes, YearMonth.from(hoje))
            val mesesDaMedia = (1..MESES_ANTES).map(fimDaMedia::minusMonths).filter { inicio != null && it > inicio }
            val somas = Contas(meses, mesesDaMedia, categorias.associateBy { it.id })

            val itens = itensDe(lancamentos, faturas, SaldoProjetado.contasDoFluxo(contas)).filter { it.mes in meses || it.mes in mesesDaMedia }
            val ehReceita = { it: ItemDoRelatorio -> it is ItemDoRelatorio.DoLancamento && it.lancamento.natureza == Natureza.RECEITA }
            val (deReceita, deDespesa) = itens.partition(ehReceita)
            val receitas = somas.bloco(deReceita)
            val despesas = somas.bloco(deDespesa)
            val resultado = somas.somados(itens) { if (ehReceita(it)) it.valorCentavos else -it.valorCentavos }
            return Relatorio(mes, meses, mesesDaMedia, receitas, despesas, resultado, somas.saldos(receitas, despesas))
        }

        /**
         * Tudo o que conta na casa, em qualquer mês, das contas de [caixa]. A fatura que não é de um cartão dela, como a
         * da planilha, vai inteira.
         */
        private fun itensDe(lancamentos: List<Lancamento>, faturas: List<Fatura>, caixa: Set<String>): List<ItemDoRelatorio> {
            val gravadas = faturas.mapNotNull { it.gravada?.id }.toSet()
            val dosLancamentos = lancamentos.filter { it.id !in gravadas && SaldoProjetado.mexeNoFluxo(it, caixa) }.mapNotNull { l ->
                val incerto = podeMudar(l, null)
                when (l.natureza) {
                    Natureza.RECEITA -> ItemDoRelatorio.DoLancamento(l, l.valorCentavos, incerto)
                    Natureza.DESPESA -> ItemDoRelatorio.DoLancamento(l, -l.valorCentavos, incerto)
                    Natureza.FATURA -> ItemDoRelatorio.DaFatura(l, comprasCentavos = 0, valorCentavos = -l.valorCentavos, podeMudar = incerto)
                    Natureza.TRANSFERENCIA -> null
                }
            }
            return dosLancamentos + faturas.filter { SaldoProjetado.mexeNoFluxo(it.noFluxo, caixa) }.flatMap(::itensDaFatura)
        }

        /**
         * O que a [fatura] põe no mês em que é paga: as compras dela e o que passa delas. Juntos, somam o que ela tira da
         * conta. As previstas só entram na que é a soma das compras. Com o valor do banco, ela não as soma, e o que o
         * banco ainda não cobrou apareceria como gasto feito.
         */
        private fun itensDaFatura(fatura: Fatura): List<ItemDoRelatorio> {
            val semValorDoBanco = fatura.gravada == null
            val compras = (fatura.itens + fatura.previstas.takeIf { semValorDoBanco }.orEmpty())
                .filter { it.situacao != SituacaoDoItem.RISCADO }
                .map { ItemDoRelatorio.DaCompra(it, fatura) }
            val comprasCentavos = fatura.somaCentavos + if (semValorDoBanco) fatura.previstasCentavos else 0
            val semEstimativa = fatura.gravada?.valorCentavos ?: minOf(comprasCentavos, 0)
            val doBanco = ItemDoRelatorio.DaFatura(
                fatura = fatura.lancamento,
                comprasCentavos = comprasCentavos,
                valorCentavos = comprasCentavos - semEstimativa,
                podeMudar = podeMudar(fatura.lancamento, fatura),
            )
            val estimativa = ItemDoRelatorio.DaEstimativa(fatura, semEstimativa - fatura.noFluxo.valorCentavos)
            return compras + listOf(doBanco, estimativa).filter { it.valorCentavos != 0L }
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

/** As contas de um relatório: as somas nos [meses], o primeiro deles à vista, a média e as linhas por categoria. */
private class Contas(
    private val meses: List<YearMonth>,
    private val mesesDaMedia: List<YearMonth>,
    private val categorias: Map<String, Categoria>,
) {
    private val nomes: Collator = Collator.getInstance(Locale.forLanguageTag("pt-BR"))

    /** @param valorDe o que cada item soma: no resultado, a despesa diminui. */
    fun somados(itens: List<ItemDoRelatorio>, valorDe: (ItemDoRelatorio) -> Long = { it.valorCentavos }): Soma {
        val doMes = itens.groupBy { it.mes }
        val somaDe = { m: YearMonth -> doMes[m].orEmpty().sumOf(valorDe) }
        val porMes = meses.map(somaDe)
        return Soma(
            valorCentavos = porMes.first(),
            podeMudarCentavos = doMes[meses.first()].orEmpty().filter { it.podeMudar }.sumOf(valorDe),
            porMes = porMes,
            mediaCentavos = if (mesesDaMedia.isEmpty()) null else mesesDaMedia.sumOf(somaDe) / mesesDaMedia.size,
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
     * O saldo de cada categoria que tem receita e despesa nos 12 meses até o à vista. A que só tem um dos lados já está
     * inteira no bloco dele.
     */
    fun saldos(receitas: Bloco, despesas: Bloco): List<SaldoDaCategoria> {
        val gastos = despesas.grupos.associateBy { it.id }
        val saldos = receitas.grupos.mapNotNull { ganho ->
            val gasto = gastos[ganho.id]
            if (ganho.id !in categorias || gasto == null || !temValor(ganho.soma) || !temValor(gasto.soma)) return@mapNotNull null
            val partes = (ganho.partes + gasto.partes).map { it.categoria }.distinct().map { categoria ->
                val entrou = ganho.partes.find { it.categoria == categoria }
                val saiu = gasto.partes.find { it.categoria == categoria }
                val itens = entrou?.itens.orEmpty().map { ItemDoSaldo(it, it.valorCentavos) } +
                    saiu?.itens.orEmpty().map { ItemDoSaldo(it, -it.valorCentavos) }
                ParteDoSaldo(categoria, itens.sortedBy { it.item.data }, saldoEntre(entrou?.soma, saiu?.soma))
            }
            val comValor = partes.filter { p -> p.itens.isNotEmpty() || p.saldo.porMes.any { it != 0L } }
            SaldoDaCategoria(ganho.id, comValor.sortedWith(ordemDoSaldo({ it.saldo }, { it.categoria })), saldoEntre(ganho.soma, gasto.soma))
        }
        return saldos.sortedWith(ordemDoSaldo({ it.saldo }, { it.id }))
    }

    private fun temValor(soma: Soma) = soma.porMes.take(MESES_DO_SALDO).any { it != 0L }

    /** O que [entrou] menos o que [saiu]. O lado que não existe é zero. */
    private fun saldoEntre(entrou: Soma?, saiu: Soma?) =
        Saldo(List(MESES_DO_SALDO) { (entrou?.porMes?.get(it) ?: 0) - (saiu?.porMes?.get(it) ?: 0) })

    /**
     * O grupo do [item] e a parte dentro dele. A categoria arquivada continua com o que já tem. A que não existe
     * mais é como não ter nenhuma, e a subcategoria cuja categoria não existe mais vira um grupo.
     */
    private fun lugarDo(item: ItemDoRelatorio): Pair<String, String?> {
        val id = when (item) {
            is ItemDoRelatorio.DaFatura -> return Grupo.SEM_COMPRA to null
            is ItemDoRelatorio.DaEstimativa -> return Grupo.ESTIMATIVA to null
            is ItemDoRelatorio.DaCompra -> item.item.compra.categoria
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

    /** Do maior saldo do mês para o menor e, no mesmo saldo, do maior nos 12 meses para o menor e pelo nome. */
    private fun <T> ordemDoSaldo(saldoDe: (T) -> Saldo, idDe: (T) -> String?): Comparator<T> =
        compareByDescending<T> { saldoDe(it).valorCentavos }
            .thenByDescending { saldoDe(it).em12MesesCentavos }
            .thenBy(nullsLast(nomes::compare)) { categorias[idDe(it)]?.nome }

    private companion object {

        /** Quantos meses o saldo por categoria junta, com o que está à vista. */
        const val MESES_DO_SALDO = 12
    }
}
