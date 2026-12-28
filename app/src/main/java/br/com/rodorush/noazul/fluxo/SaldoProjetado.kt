package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate

/**
 * Saldo conferido no banco ao fim do dia [data]. Todo realizado com data até [data] já está em
 * [valorCentavos].
 *
 * @property conta id da conta do fluxo de caixa, ou `null` para o caixa como um todo, como a âncora da
 * planilha.
 */
data class Ancora(val conta: String?, val data: LocalDate, val valorCentavos: Long)

/** O saldo projetado ao fim do dia [data]. */
data class SaldoDoDia(val data: LocalDate, val saldoCentavos: Long)

/** O saldo projetado de cada dia de um período, em ordem de data. */
data class Projecao(val dias: List<SaldoDoDia>) {

    /** O saldo do último dia do período. */
    val final: SaldoDoDia get() = dias.last()

    /** O menor saldo do período. No empate, vale o primeiro dia: é quando o dinheiro aperta. */
    val menor: SaldoDoDia get() = dias.minBy { it.saldoCentavos }
}

/**
 * O saldo projetado das contas do fluxo de caixa, dia a dia. O saldo do dia D soma as âncoras, os realizados
 * com data depois da âncora deles e os previstos até D. A conta fora do fluxo de caixa nunca entra.
 */
object SaldoProjetado {

    /**
     * Projeta o saldo do fim de cada dia, de [inicio] a [fim]. O que tem data antes de [inicio] já
     * entra no saldo do primeiro dia.
     *
     * Vale a âncora mais recente de cada conta do fluxo e a mais recente do caixa todo. O lançamento
     * segue a âncora da conta dele. Sem conta, ou numa conta sem âncora própria, ele segue a do
     * caixa todo.
     * - O previsto entra na data dele, mesmo o atrasado, de antes da âncora.
     * - O realizado entra só com data depois da âncora que ele segue, porque até ela ele já está
     *   no saldo conferido. Sem âncora a seguir, fica de fora.
     * - A transferência move o valor na conta dela e o contrário na [Lancamento.contraConta],
     *   quando esta é do fluxo. O aporte é saída, o resgate é entrada, e entre contas do fluxo a
     *   soma é zero.
     *
     * Com uma [conta], o saldo é só o dela: vale a âncora dela e o que cada lançamento move nela. A
     * âncora do caixa todo e o lançamento sem conta ficam de fora.
     *
     * @param contas as contas da casa, arquivadas incluídas: é por elas que se sabe o que está no
     * fluxo de caixa.
     * @param conta o id de uma conta do fluxo de caixa, ou `null` para o total delas.
     * @return `null` sem âncora de onde partir: no total, sem âncora de conta do fluxo nem do caixa
     * todo, e numa conta, sem a âncora dela ou com ela fora do fluxo de caixa.
     */
    fun projetar(
        ancoras: List<Ancora>,
        lancamentos: List<Lancamento>,
        contas: List<Conta>,
        inicio: LocalDate,
        fim: LocalDate,
        conta: String? = null,
    ): Projecao? {
        require(!fim.isBefore(inicio)) { "o fim vem antes do início" }
        val caixa = contasDoFluxo(contas)
        val vigentes = vigentes(ancoras, caixa, conta)
        if (vigentes.isEmpty()) return null

        val movimentos = mutableMapOf<LocalDate, Long>()
        for (l in lancamentos) {
            val m = movimento(l, vigentes, caixa, conta)
            if (m != 0L) movimentos.merge(l.data, m, Long::plus)
        }

        var saldo = vigentes.values.sumOf { it.valorCentavos } +
            movimentos.filterKeys { it.isBefore(inicio) }.values.sum()
        return Projecao(
            generateSequence(inicio) { it.plusDays(1) }
                .takeWhile { !it.isAfter(fim) }
                .map { dia ->
                    saldo += movimentos[dia] ?: 0
                    SaldoDoDia(dia, saldo)
                }
                .toList(),
        )
    }

    /**
     * A âncora mais recente de cada conta de [caixa] e a do caixa todo, na chave `null`. A âncora de
     * conta fora de [caixa] não vale.
     *
     * @param conta o id de uma conta, para ficar só com a âncora dela, ou `null` para todas.
     */
    internal fun vigentes(ancoras: List<Ancora>, caixa: Set<String>, conta: String? = null): Map<String?, Ancora> = ancoras
        .filter { if (conta == null) it.conta == null || it.conta in caixa else it.conta == conta && conta in caixa }
        .groupBy { it.conta }
        .mapValues { (_, daConta) -> daConta.maxBy { it.data } }

    /** Os ids das contas marcadas com "Fluxo de caixa", de qualquer tipo: só elas entram no saldo. */
    internal fun contasDoFluxo(contas: List<Conta>): Set<String> =
        contas.filter { it.fluxoDeCaixa }.map { it.id }.toSet()

    /**
     * Quanto [l] move em cada conta do fluxo de caixa: o valor na conta dele e, na transferência, o contrário na
     * [Lancamento.contraConta]. A conta `null` é o caixa todo. A conta fora de [caixa] não entra.
     */
    internal fun efeitosNoCaixa(l: Lancamento, caixa: Set<String>): List<Pair<String?, Long>> = buildList {
        if (l.conta == null || l.conta in caixa) add(l.conta to l.valorCentavos)
        val contra = l.contraConta
        if (l.natureza == Natureza.TRANSFERENCIA && contra != null && contra in caixa) add(contra to -l.valorCentavos)
    }

    /** Se [l] mexe em alguma conta do fluxo de caixa. A receita e a despesa de uma conta de fora só mexem no saldo dela. */
    internal fun mexeNoFluxo(l: Lancamento, caixa: Set<String>): Boolean = efeitosNoCaixa(l, caixa).isNotEmpty()

    /**
     * Quanto [l] move no saldo projetado: no total, ou só na [conta], quando ela vem. O realizado
     * só move depois da âncora que ele segue, a da conta dele ou, sem ela, a do caixa todo, porque
     * até ela ele já está no saldo conferido.
     *
     * @param vigentes as âncoras que [vigentes] devolve para a mesma [conta].
     */
    internal fun movimento(l: Lancamento, vigentes: Map<String?, Ancora>, caixa: Set<String>, conta: String?): Long =
        efeitosNoCaixa(l, caixa)
            .filter { (c, _) -> conta == null || c == conta }
            .sumOf { (c, valor) ->
                if (l.status == StatusLancamento.REALIZADO) {
                    val ancora = vigentes[c] ?: vigentes[null]
                    if (ancora == null || !l.data.isAfter(ancora.data)) return@sumOf 0L
                }
                valor
            }
}
