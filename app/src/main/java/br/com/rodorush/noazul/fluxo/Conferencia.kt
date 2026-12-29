package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate

/**
 * Uma conta do fluxo de caixa na conferência, com o campo dela no diálogo.
 *
 * @property ancora a âncora mais recente da conta, ou `null` antes da primeira conferência dela.
 * @property esperadoNoBanco o que o app espera no banco hoje nessa conta: a [ancora] mais os
 * realizados da conta com data depois dela, até hoje. `null` sem âncora.
 * @property movidoHoje o que os realizados com data de hoje movem na conta.
 */
data class ContaNaConferencia(
    val conta: Conta,
    val ancora: Ancora?,
    val esperadoNoBanco: Long?,
    internal val movidoHoje: Long,
) {

    /** O dia da última conferência da conta, o seguinte ao da [ancora]. `null` antes da primeira. */
    val conferidaEm: LocalDate? get() = ancora?.data?.plusDays(1)

    /**
     * Quanto se pode gastar hoje contando o cheque especial, negativo se a conta já passou dele. `null` sem âncora ou sem
     * cheque especial.
     */
    val disponivel: Long? get() = conta.chequeEspecialCentavos?.let { limite -> esperadoNoBanco?.plus(limite) }

    /** O saldo informado menos o que o app espera: o que falta lançar ou marcar com ✓. `null` sem âncora. */
    fun diferenca(saldoNoBanco: Long): Long? = esperadoNoBanco?.let { saldoNoBanco - it }
}

/**
 * A conferência do saldo no dia [hoje], conta a conta: o casal informa o saldo de cada conta ativa
 * do fluxo de caixa no banco, vê a diferença de cada uma para o que o app espera e grava as âncoras.
 * Ele confere todas as contas juntas ([novasAncoras]) ou uma só ([novaAncora]).
 *
 * A âncora vale no fim do dia dela, e o realizado com data até esse dia já está nela. Por isso a
 * conferência grava as âncoras no fim de ontem: o saldo informado menos o que os realizados de hoje
 * movem na conta. Assim o realizado de hoje entra no saldo, lançado antes ou depois da conferência.
 *
 * O lançamento sem conta segue a âncora do caixa todo, que guarda o que não tem âncora própria. A
 * conferência de todas grava também essa âncora, no fim de ontem, com o oposto do que os realizados de
 * hoje sem âncora própria movem: o de até ontem já está nos saldos informados, e o de hoje em diante
 * entra no [total]. A de uma conta só não mexe nela, porque não diz nada sobre as outras contas. Por
 * isso o realizado sem conta que saiu da conta conferida segue no [total], em dobro com o saldo
 * informado, até ganhar a conta: são os [realizadosSemConta].
 *
 * @property contas as contas ativas do fluxo de caixa, cada uma com um campo no diálogo.
 * @property total o que o app espera no banco hoje, em todas as contas do fluxo de caixa e no que não
 * tem conta: o saldo projetado de hoje sem os previstos. `null` sem nenhuma âncora vigente.
 * @property semConta a parte do [total] que não está nos campos: o que segue a âncora do caixa todo,
 * como o realizado sem conta desde a última conferência de todas. Fica fora a conta arquivada com âncora.
 * @property realizadosSemConta os realizados sem conta, até hoje, que a última conferência de todas não
 * cobriu, em ordem de data. Antes da primeira, só os de hoje: o de até ontem não entra em saldo nenhum. Os do
 * dia dela ficam de fora quando somam o que ela descontou: com a conta, eles deixariam resto no [total].
 * @property conferidaEm o dia da conferência mais antiga entre as últimas de cada conta. Sem conta
 * conferida, o da âncora do caixa todo. `null` antes da primeira.
 */
data class Conferencia(
    val hoje: LocalDate,
    val contas: List<ContaNaConferencia>,
    val total: Long?,
    val semConta: Long,
    val realizadosSemConta: List<Lancamento>,
    val conferidaEm: LocalDate?,
    private val movidoHojeSemAncora: Long,
) {

    /** As contas ativas do fluxo de caixa que ainda não têm conferência. */
    val contasSemConferencia: Int get() = contas.count { it.ancora == null }

    /** A soma dos cheques especiais das [contas], ou 0 sem nenhum. */
    val chequeEspecial: Long get() = contas.sumOf { it.conta.chequeEspecialCentavos ?: 0 }

    /** Se as últimas conferências das contas são de dias diferentes. A conta sem conferência não conta. */
    val emDiasDiferentes: Boolean get() = contas.mapNotNull { it.conferidaEm }.distinct().size > 1

    /**
     * A soma dos [saldos] informados menos o [total]. `null` se falta o saldo de alguma conta, se
     * alguma conta ainda não tem âncora, porque o total não tem o saldo dela, ou sem [total].
     */
    fun diferencaTotal(saldos: Map<String, Long>): Long? {
        val t = total ?: return null
        if (contas.any { it.ancora == null || it.conta.id !in saldos }) return null
        return contas.sumOf { saldos.getValue(it.conta.id) } - t
    }

    /**
     * A âncora que a conferência só da [conta] grava, no fim de ontem, para o [saldo] informado hoje. As
     * das outras contas e a do caixa todo ficam como estão.
     *
     * @param conta o id de uma das [contas].
     * @param saldo o saldo no banco, em centavos, com sinal.
     */
    fun novaAncora(conta: String, saldo: Long): Ancora {
        val c = requireNotNull(contas.firstOrNull { it.conta.id == conta }) { "a conta não está na conferência" }
        return Ancora(conta, hoje.minusDays(1), saldo - c.movidoHoje)
    }

    /**
     * As âncoras que a conferência de todas as contas grava, no fim de ontem, para os [saldos]
     * informados hoje: uma por conta e a do caixa todo.
     *
     * @param saldos o saldo no banco de cada conta, pelo id, em centavos, com sinal. Tem de trazer
     * todas as [contas].
     */
    fun novasAncoras(saldos: Map<String, Long>): List<Ancora> {
        require(contas.all { it.conta.id in saldos }) { "falta o saldo de alguma conta" }
        return contas.map { novaAncora(it.conta.id, saldos.getValue(it.conta.id)) } +
            Ancora(null, hoje.minusDays(1), -movidoHojeSemAncora)
    }

    companion object {

        /**
         * A conferência de [hoje].
         *
         * @param ancoras as âncoras da casa, de qualquer data: valem as mais recentes.
         * @param lancamentos os lançamentos com data depois de [desde]: os outros não mudam a conta.
         * @param contas as contas da casa, arquivadas incluídas: é por elas que se sabe o que está no
         * fluxo de caixa.
         */
        fun de(ancoras: List<Ancora>, lancamentos: List<Lancamento>, contas: List<Conta>, hoje: LocalDate): Conferencia {
            val caixa = SaldoProjetado.contasDoFluxo(contas)
            val vigentes = SaldoProjetado.vigentes(ancoras, caixa)
            val realizados = lancamentos.filter { it.status == StatusLancamento.REALIZADO && !it.data.isAfter(hoje) }
            val efeitos = realizados.flatMap { l -> SaldoProjetado.efeitosNoCaixa(l, caixa).map { (c, v) -> Triple(c, l.data, v) } }
            fun movido(conta: String?, nosDias: (LocalDate) -> Boolean) =
                efeitos.filter { (c, data, _) -> c == conta && nosDias(data) }.sumOf { it.third }
            fun esperado(conta: String) = vigentes[conta]?.let { a -> a.valorCentavos + movido(conta) { it.isAfter(a.data) } }

            val ativas = contas.filter { it.fluxoDeCaixa && !it.arquivada }
            val total = SaldoProjetado.projetar(ancoras, realizados, contas, hoje, hoje)?.final?.saldoCentavos
            // Depois de gravar, terão âncora própria as contas ativas e as que já tinham.
            val comAncora = ativas.map { it.id }.toSet() + vigentes.keys.filterNotNull()
            val doCaixaTodo = vigentes[null]?.data
            val maisAntiga = ativas.mapNotNull { vigentes[it.id]?.data }.minOrNull() ?: doCaixaTodo
            // O dia da última conferência de todas, se os sem conta dele são os que ela já descontou.
            val diaDescontado = vigentes[null]?.takeIf { it.valorCentavos != 0L }?.let { a ->
                a.data.plusDays(1).takeIf { dia -> movido(null) { it == dia } == -a.valorCentavos }
            }
            return Conferencia(
                hoje = hoje,
                contas = ativas.map { c ->
                    ContaNaConferencia(c, vigentes[c.id], esperado(c.id), movido(c.id) { it == hoje })
                },
                total = total,
                semConta = total?.let { t -> t - vigentes.keys.filterNotNull().sumOf { esperado(it) ?: 0 } } ?: 0,
                realizadosSemConta = realizados
                    .filter { it.conta == null && it.data.isAfter(doCaixaTodo ?: hoje.minusDays(1)) && it.data != diaDescontado }
                    .sortedBy { it.data },
                conferidaEm = maisAntiga?.plusDays(1),
                movidoHojeSemAncora = efeitos
                    .filter { (c, data, _) -> data == hoje && c !in comAncora }
                    .sumOf { it.third },
            )
        }

        /**
         * A conferência só da [conta], esteja ou não no fluxo de caixa: para ela, é como se fosse a única da casa. É
         * assim que se confere a conta fora do fluxo, que não entra na de todas ([de]).
         *
         * @param lancamentos os da casa com data depois de [desdeForaDoFluxo].
         */
        fun daConta(conta: Conta, ancoras: List<Ancora>, lancamentos: List<Lancamento>, hoje: LocalDate): Conferencia = de(
            ancoras.filter { it.conta == conta.id },
            lancamentos.filter { it.conta == conta.id || it.contraConta == conta.id },
            listOf(conta.copy(fluxoDeCaixa = true, arquivada = false)),
            hoje,
        ).let { sozinha -> sozinha.copy(contas = sozinha.contas.map { it.copy(conta = conta) }) }

        /** Como [desde], para a conferência das [contas] que estão fora do fluxo de caixa, uma a uma ([daConta]). */
        fun desdeForaDoFluxo(ancoras: List<Ancora>, contas: List<Conta>, hoje: LocalDate): LocalDate = desde(
            ancoras.filter { it.conta != null },
            contas.filter { !it.fluxoDeCaixa }.map { it.copy(fluxoDeCaixa = true) },
            hoje,
        )

        /**
         * O dia depois do qual a conferência de [hoje] precisa dos lançamentos: o da âncora vigente
         * mais antiga, ou ontem, se for antes, para ler os realizados de hoje.
         */
        fun desde(ancoras: List<Ancora>, contas: List<Conta>, hoje: LocalDate): LocalDate {
            val ontem = hoje.minusDays(1)
            val maisAntiga = SaldoProjetado.vigentes(ancoras, SaldoProjetado.contasDoFluxo(contas)).values.minOfOrNull { it.data }
            return minOf(maisAntiga ?: ontem, ontem)
        }
    }
}
