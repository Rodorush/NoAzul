package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.fluxo.SaldoProjetado
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.recorrencia.DiasUteis
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeParseException

/** O que o item faz na fatura em que aparece. */
enum class SituacaoDoItem {
    COBRADO,

    /** A compra foi estornada antes de a fatura fechar: aparece riscada e não entra na soma. */
    RISCADO,

    /** O estorno do que as faturas já fechadas cobraram. Entra na soma com o sinal contrário ao da compra. */
    CREDITO,
}

/**
 * Uma parcela de [compra] dentro de uma fatura, ou o crédito do estorno dela.
 *
 * @property parcela qual das [Compra.parcelas] ela é, a partir de 1. No crédito, que junta as parcelas já
 * cobradas, é 0.
 * @property valorCentavos o valor da parcela, negativo como a compra, mesmo na riscada. O do crédito é
 * positivo.
 */
data class ItemDaFatura(
    val compra: Compra,
    val parcela: Int,
    val valorCentavos: Long,
    val situacao: SituacaoDoItem = SituacaoDoItem.COBRADO,
) {
    /** O dia que põe o item na ordem da fatura: o do estorno, no crédito, e o da compra, no resto. */
    val data: LocalDate get() = compra.estornadaEm?.takeIf { situacao == SituacaoDoItem.CREDITO } ?: compra.data
}

/**
 * A fatura do [cartao] que vence no [mes].
 *
 * @property fechamento o dia em que ela fecha: a compra desse dia em diante vai para a seguinte.
 * @property vencimento o dia em que ela sai da conta de débito: o dia do cartão, ou o dia útil seguinte.
 * @property itens o que o banco já cobrou: as parcelas das compras do ciclo e os créditos de estorno, em ordem de data.
 * @property previstas as parcelas das compras que ele ainda não cobrou, na mesma ordem. Só o [noFluxo] as soma.
 * @property gravada a fatura que o casal pagou ou corrigiu com o valor do banco, ou `null` enquanto ela
 * é a soma das compras.
 * @property projecao quanto ela deve somar no fechamento, só na que recebe compras hoje e nas próximas
 * ([ProjecaoDaFatura.projetar]), ou `null` quando vale o que ela já tem.
 */
data class Fatura(
    val cartao: Cartao,
    val mes: YearMonth,
    val fechamento: LocalDate,
    val vencimento: LocalDate,
    val itens: List<ItemDaFatura>,
    val previstas: List<ItemDaFatura>,
    val gravada: Lancamento?,
    val projecao: ProjecaoDaFatura? = null,
) {

    val id: String get() = Faturas.idDe(cartao.id, mes)

    /** O que as compras do ciclo somam, negativo, sem as riscadas. Fica positivo se os créditos passam das compras. */
    val somaCentavos: Long get() = somaDos(itens)

    /** O que as [previstas] somam, negativo, ou zero sem nenhuma. */
    val previstasCentavos: Long get() = somaDos(previstas)

    /**
     * As compras separadas pelo final do cartão, na ordem do cadastro dele. Depois vem o final que já saiu do cadastro e,
     * por último, as compras sem final. A parcela e o estorno ficam no final da compra deles.
     */
    val porFinal: List<GrupoDoFinal>
        get() {
            val grupos = itens.groupBy { it.compra.final }
            val foraDoCadastro = grupos.keys.filterNotNull().filter { it !in cartao.finais }.sorted()
            return (cartao.finais + foraDoCadastro + null).mapNotNull { final -> grupos[final]?.let { GrupoDoFinal(final, it) } }
        }

    /**
     * A fatura como ela é antes de ser gravada: prevista, no vencimento, na conta de débito do cartão,
     * com a soma das compras. O crédito que passa das compras não vira receita: a fatura fica em zero.
     */
    val derivada: Lancamento
        get() = Lancamento(
            id = id,
            data = vencimento,
            descricao = Faturas.descricao(cartao),
            valorCentavos = minOf(somaCentavos, 0),
            status = StatusLancamento.PREVISTO,
            natureza = Natureza.FATURA,
            origem = Origem.MANUAL,
            conta = cartao.contaDebito,
            cartao = cartao.id,
        )

    /** O que o formulário da fatura mostra e grava: a [gravada], quando há, ou a [derivada]. */
    val lancamento: Lancamento get() = gravada ?: derivada

    /** A linha do fluxo de caixa: o [lancamento] e, até ela ser gravada, com as [previstas] e a [projecao]. */
    val noFluxo: Lancamento
        get() = gravada ?: derivada.copy(valorCentavos = projecao?.valorCentavos ?: minOf(somaCentavos + previstasCentavos, 0))

    /** Se o valor do [noFluxo] passa do que já foi gasto, pela estimativa ou por compras previstas. */
    val projetada: Boolean get() = gravada == null && (projecao != null || previstas.isNotEmpty())

    /** Se a fatura ainda recebe compras no dia [hoje]. */
    fun aberta(hoje: LocalDate): Boolean = hoje.isBefore(fechamento)
}

/** O que os [itens] somam, sem os riscados. */
private fun somaDos(itens: List<ItemDaFatura>): Long = itens.filter { it.situacao != SituacaoDoItem.RISCADO }.sumOf { it.valorCentavos }

/**
 * As compras de uma fatura feitas com o mesmo final do cartão.
 *
 * @property final `null` nas que não têm um.
 */
data class GrupoDoFinal(val final: String?, val itens: List<ItemDaFatura>) {

    /** O que elas somam, sem as riscadas. Os grupos da fatura somam o que ela soma. */
    val somaCentavos: Long get() = somaDos(itens)
}

/** A fatura que vence antes e a que vence depois de uma, no mesmo cartão, ou `null` na ponta. */
data class FaturasVizinhas(val anterior: Fatura?, val seguinte: Fatura?)

/**
 * O limite de um cartão e quanto dele as faturas por pagar já usam.
 *
 * @property usadoCentavos positivo, ou zero sem nada por pagar.
 */
data class UsoDoLimite(val limiteCentavos: Long, val usadoCentavos: Long) {
    /** Quanto ainda se pode gastar no cartão, negativo quando o usado passa do limite. */
    val disponivelCentavos: Long get() = limiteCentavos - usadoCentavos
}

/**
 * As faturas dos cartões, que nascem das compras. A compra cai na fatura que fecha depois dela, e a do
 * dia do fechamento já vai para a seguinte. A fatura vence no dia do cartão, ou no dia útil seguinte, e
 * é identificada pelo mês do vencimento. A compra parcelada põe uma parcela em cada fatura seguida. A
 * compra estornada sai riscada da fatura ainda aberta e vira crédito quando a fatura dela já fechou. A prevista espera o
 * banco à parte, e a atrasada passa para a fatura aberta.
 */
object Faturas {

    /** A ordem das faturas nas listas: a do vencimento e, no mesmo dia, a do nome do cartão. */
    internal val ORDEM: Comparator<Fatura> = compareBy({ it.vencimento }, { it.cartao.nome })

    /** O id da fatura do [cartao] que vence no [mes], que é também o do documento quando ela é gravada. */
    fun idDe(cartao: String, mes: YearMonth): String = "fatura-$cartao-$mes"

    fun descricao(cartao: Cartao): String = "Fatura ${cartao.nome}"

    /** O mês da fatura em que cai a compra do dia [data]. */
    fun mesDaCompra(cartao: Cartao, data: LocalDate): YearMonth {
        // Começa no mês anterior: o fechamento do dia 31 pode passar para o começo do mês seguinte.
        val desde = YearMonth.from(data).minusMonths(1)
        return generateSequence(desde) { it.plusMonths(1) }.first { data.isBefore(fechamento(cartao, it)) }
    }

    /**
     * O dia que põe a [compra] numa fatura: o dela. A prevista que passou do dia sem o banco cobrar conta hoje, porque só
     * pode ser cobrada daqui em diante: ela acompanha a fatura aberta até ser confirmada ou apagada.
     */
    fun diaNaFatura(compra: Compra, hoje: LocalDate): LocalDate = diaNaFatura(compra.data, compra.prevista, hoje)

    /** O mesmo, para a compra que ainda está no formulário, pela [data] dela. */
    fun diaNaFatura(data: LocalDate, prevista: Boolean, hoje: LocalDate): LocalDate = if (prevista) maxOf(data, hoje) else data

    /**
     * O dia em que fecha a fatura do [cartao] que vence no [mes]: o dia do cartão ou, no banco que só fecha em
     * dia útil, o dia útil mais perto dele.
     */
    fun fechamento(cartao: Cartao, mes: YearMonth): LocalDate {
        val dia = diaNoMes(if (venceNoMesDoFechamento(cartao)) mes else mes.minusMonths(1), cartao.diaFechamento)
        return if (cartao.banco?.fechaEmDiaUtil == true) DiasUteis.utilMaisProximo(dia) else dia
    }

    /** O dia em que vence a fatura do [cartao] do [mes]: o dia do cartão, ou o dia útil seguinte. */
    fun vencimento(cartao: Cartao, mes: YearMonth): LocalDate = DiasUteis.proximoUtil(diaNoMes(mes, cartao.diaVencimento))

    /**
     * As parcelas da [compra], cada uma com o mês da fatura dela. O valor de cada uma é a compra dividida
     * pelas parcelas, e o resto dos centavos vai na primeira.
     *
     * @param dia o que põe a primeira numa fatura ([diaNaFatura]).
     */
    fun parcelas(compra: Compra, cartao: Cartao, dia: LocalDate = compra.data): List<Pair<YearMonth, ItemDaFatura>> {
        val primeira = mesDaCompra(cartao, dia)
        return valoresDasParcelas(compra).mapIndexed { i, valor ->
            primeira.plusMonths(i.toLong()) to ItemDaFatura(compra, i + 1, valor)
        }
    }

    /** O valor de cada parcela da [compra], com o resto dos centavos na primeira. */
    fun valoresDasParcelas(compra: Compra): List<Long> {
        val n = compra.parcelas.coerceAtLeast(1)
        val base = compra.valorCentavos / n
        return List(n) { i -> if (i == 0) compra.valorCentavos - base * (n - 1) else base }
    }

    /**
     * O que a [compra] põe em cada fatura: as [parcelas], quando ela vale. Na estornada, a parcela da
     * fatura que ainda não tinha fechado no dia do estorno fica riscada. A da fatura já fechada continua
     * cobrada, e a soma delas volta num crédito só, na fatura aberta nesse dia.
     */
    fun itens(compra: Compra, cartao: Cartao): List<Pair<YearMonth, ItemDaFatura>> {
        val parcelas = parcelas(compra, cartao)
        val dia = compra.estornadaEm ?: return parcelas
        val (abertas, fechadas) = parcelas.partition { (mes, _) -> dia.isBefore(fechamento(cartao, mes)) }
        val riscadas = abertas.map { (mes, item) -> mes to item.copy(situacao = SituacaoDoItem.RISCADO) }
        if (fechadas.isEmpty()) return riscadas
        val credito = ItemDaFatura(compra, 0, -fechadas.sumOf { it.second.valorCentavos }, SituacaoDoItem.CREDITO)
        return fechadas + riscadas + (mesDaCompra(cartao, dia) to credito)
    }

    /**
     * As faturas dos [cartoes] com compra ou com fatura gravada, em ordem de vencimento. A compra e a
     * fatura gravada de cartão que não está em [cartoes] ficam de fora.
     *
     * @param cartoes os cartões da casa, arquivados incluídos: o cartão arquivado continua com as
     * faturas das compras dele.
     * @param gravadas os lançamentos de fatura da casa. Valem os que têm cartão e o id da fatura.
     */
    fun de(compras: List<Compra>, cartoes: List<Cartao>, gravadas: List<Lancamento>, hoje: LocalDate): List<Fatura> {
        val porId = cartoes.associateBy { it.id }
        fun porFatura(compras: List<Compra>, itensDe: (Compra, Cartao) -> List<Pair<YearMonth, ItemDaFatura>>) = compras
            .flatMap { c -> porId[c.cartao]?.let { itensDe(c, it) }.orEmpty().map { (mes, item) -> (c.cartao to mes) to item } }
            .groupBy({ it.first }, { it.second })
        val (esperadas, feitas) = compras.partition { it.prevista }
        val itens = porFatura(feitas, ::itens)
        val previstas = porFatura(esperadas) { c, cartao -> parcelas(c, cartao, diaNaFatura(c, hoje)) }
        val dasGravadas = gravadas.mapNotNull { l -> chaveDaGravada(l)?.let { it to l } }.toMap()
        return (itens.keys + previstas.keys + dasGravadas.keys)
            .mapNotNull { chave ->
                val (id, mes) = chave
                val cartao = porId[id] ?: return@mapNotNull null
                fatura(cartao, mes, itens[chave].orEmpty(), previstas[chave].orEmpty(), dasGravadas[chave])
            }
            .sortedWith(ORDEM)
    }

    /**
     * As [faturas] que ainda não foram pagas e têm compra, na ordem delas: a que recebe as compras de [hoje], em cada
     * cartão, e as que já fecharam. Ficam de fora a que ainda não abriu, a que fechou em zero, que não se paga, e a que
     * não debita numa das [contas] do fluxo de caixa.
     */
    fun porPagar(faturas: List<Fatura>, contas: List<Conta>, hoje: LocalDate): List<Fatura> {
        val caixa = SaldoProjetado.contasDoFluxo(contas)
        return faturas.filter {
            val temCompra = (it.itens + it.previstas).isNotEmpty() && (it.lancamento.valorCentavos != 0L || it.aberta(hoje))
            it.lancamento.status == StatusLancamento.PREVISTO && temCompra &&
                it.mes <= mesDaCompra(it.cartao, hoje) && SaldoProjetado.mexeNoFluxo(it.lancamento, caixa)
        }
    }

    /** As vizinhas da [fatura] entre as [faturas] do cartão dela. O mês sem fatura se pula. */
    fun vizinhas(faturas: List<Fatura>, fatura: Fatura): FaturasVizinhas {
        val doCartao = faturas.filter { it.cartao.id == fatura.cartao.id }
        return FaturasVizinhas(
            anterior = doCartao.filter { it.mes < fatura.mes }.maxByOrNull { it.mes },
            seguinte = doCartao.filter { it.mes > fatura.mes }.minByOrNull { it.mes },
        )
    }

    /**
     * Quanto do limite do [cartao] já está usado, ou `null` se ele não tem limite. Conta o valor de toda fatura dele
     * que ainda não foi paga, com as parcelas dos meses seguintes. A estimativa da projeção e a compra prevista ficam de
     * fora, porque ainda não foram gastas. O crédito de estorno que passa das compras da fatura abate as outras enquanto ela não fecha.
     */
    fun usoDoLimite(cartao: Cartao, faturas: List<Fatura>, hoje: LocalDate): UsoDoLimite? {
        val limite = cartao.limiteCentavos ?: return null
        val porPagar = faturas.filter { it.cartao.id == cartao.id && it.lancamento.status == StatusLancamento.PREVISTO }
        val soma = porPagar.sumOf { if (it.gravada == null && it.aberta(hoje)) it.somaCentavos else it.lancamento.valorCentavos }
        return UsoDoLimite(limite, maxOf(-soma, 0L))
    }

    /** A fatura do [cartao] que vence no [mes], com os [itens] e as [previstas] em ordem de data. */
    internal fun fatura(
        cartao: Cartao,
        mes: YearMonth,
        itens: List<ItemDaFatura> = emptyList(),
        previstas: List<ItemDaFatura> = emptyList(),
        gravada: Lancamento? = null,
    ) = Fatura(
        cartao = cartao,
        mes = mes,
        fechamento = fechamento(cartao, mes),
        vencimento = vencimento(cartao, mes),
        itens = itens.sortedBy { it.data },
        previstas = previstas.sortedBy { it.data },
        gravada = gravada,
    )

    /** O cartão e o mês da fatura gravada [l], tirados do id, ou `null` se ele não é o de uma fatura. */
    private fun chaveDaGravada(l: Lancamento): Pair<String, YearMonth>? {
        val cartao = l.cartao ?: return null
        if (l.natureza != Natureza.FATURA) return null
        val mes = try {
            YearMonth.parse(l.id.removePrefix("fatura-$cartao-"))
        } catch (_: DateTimeParseException) {
            return null
        }
        return (cartao to mes).takeIf { l.id == idDe(cartao, mes) }
    }

    /** Se a fatura vence no mesmo mês em que fecha. Senão, ela vence no mês seguinte. */
    private fun venceNoMesDoFechamento(cartao: Cartao) = cartao.diaVencimento > cartao.diaFechamento

    /** O [dia] no [mes], ou o último dia do mês, se ele for mais curto. */
    private fun diaNoMes(mes: YearMonth, dia: Int): LocalDate = mes.atDay(minOf(dia, mes.lengthOfMonth()))
}
