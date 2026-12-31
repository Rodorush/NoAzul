package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import java.time.YearMonth
import kotlin.math.abs

/**
 * A coluna em que a linha cai: as quatro da planilha, pelo status e pelo sinal do valor, e a da transferência
 * entre contas do fluxo de caixa, que no total nem entra nem sai.
 */
enum class Coluna { A_RECEBER, RECEBIDO, A_PAGAR, PAGO, ENTRE_CONTAS }

/**
 * Uma linha do fluxo de caixa do mês: um lançamento ou o que uma conferência mudou no saldo.
 *
 * @property valor o que a linha mostra.
 * @property saldo o saldo projetado depois da linha, ou `null` sem âncora de onde partir.
 * @property temPrevisto se há algum previsto dentro do [saldo], mesmo o atrasado: ele ainda é uma projeção.
 */
sealed interface LinhaDoFluxo {
    val data: LocalDate
    val valor: Long
    val saldo: Long?
    val temPrevisto: Boolean

    /**
     * Um lançamento.
     *
     * @property valor no total, o que o lançamento põe no fluxo de caixa ou tira dele, e numa conta, o que ele move nela.
     * Na [entreContas], é o valor sem sinal.
     * @property entreContas se a linha é, no total, uma transferência entre duas contas do fluxo de caixa.
     */
    data class DoLancamento(
        val lancamento: Lancamento,
        override val valor: Long,
        override val saldo: Long?,
        val entreContas: Boolean = false,
        override val temPrevisto: Boolean = false,
    ) : LinhaDoFluxo {
        override val data: LocalDate get() = lancamento.data

        /** Só a fatura que os estornos zeraram tem valor zero, e ela continua entre as saídas. */
        val coluna: Coluna
            get() = when {
                entreContas -> Coluna.ENTRE_CONTAS
                lancamento.status == StatusLancamento.PREVISTO -> if (valor <= 0) Coluna.A_PAGAR else Coluna.A_RECEBER
                else -> if (valor <= 0) Coluna.PAGO else Coluna.RECEBIDO
            }
    }

    /**
     * O que a conferência do dia [data] mudou no saldo, depois dos lançamentos do dia.
     *
     * @property primeira se é o que as contas ainda sem conferência já tinham. Senão, é a diferença entre o
     * conferido e o que os lançamentos explicam, e lançar o que falta, com data de até esse dia, a diminui.
     */
    data class DaConferencia(
        override val data: LocalDate,
        override val valor: Long,
        override val saldo: Long,
        val primeira: Boolean,
        override val temPrevisto: Boolean = false,
    ) : LinhaDoFluxo
}

/**
 * O saldo no fim do dia [data].
 *
 * @property temPrevisto se há algum previsto dentro dele, mesmo o atrasado.
 */
data class SaldoNoFim(val data: LocalDate, val saldoCentavos: Long, val temPrevisto: Boolean) {

    /** Se ele é uma projeção: tem previsto dentro, ou é de um dia que ainda não acabou. */
    fun ehProjecao(hoje: LocalDate): Boolean = temPrevisto || data >= hoje

    /**
     * Se ele só repete o saldo de hoje no banco: é o mesmo valor, sem previsto dentro. Com previsto, o valor igual é de
     * entradas e saídas que se anulam, e o saldo ainda vai mudar.
     */
    fun repete(hojeNoBanco: Long): Boolean = !temPrevisto && saldoCentavos == hojeNoBanco
}

/**
 * O fluxo de caixa de um mês, linha a linha, como a aba da planilha: no total das contas do fluxo
 * de caixa ou numa conta só.
 *
 * O saldo parte do [saldoAnterior] e anda pelo que cada linha move. Da primeira conferência em diante, a última de
 * cada dia tem o saldo projetado do dia. Só não mudam o saldo a transferência entre contas do fluxo, no total, e o
 * realizado que não segue conferência nenhuma, como o sem conta quando não há a do caixa todo.
 *
 * A conferência de um mês seguinte não muda o saldo de um mês que já acabou, e o mês que acabou antes da primeira
 * fica sem saldo.
 *
 * @property conta a conta à vista, ou `null` para o total.
 * @property saldoAnterior o saldo final do mês anterior ou, no mês da primeira conferência, o que se calcula dela para
 * trás. `null` sem âncora até o fim do mês: no total, sem nenhuma, e numa conta, sem a dela.
 * @property calculado se o [saldoAnterior] é calculado: o que faltou lançar até a primeira conferência fica dentro dele.
 * @property linhas as que mexem no fluxo de caixa ou, numa conta, nela, em ordem de data. No mesmo dia, os créditos e
 * depois os débitos, para o saldo do meio do dia não ficar negativo à toa, cada grupo do menor valor para o maior. O
 * que vai de uma conta do fluxo para outra fica entre os dois, e a conferência, por último.
 * @property anteriorTemPrevisto se há um previsto de antes do mês dentro do [saldoAnterior].
 */
data class FluxoDoMes(
    val mes: YearMonth,
    val conta: String?,
    val saldoAnterior: Long?,
    val calculado: Boolean,
    val linhas: List<LinhaDoFluxo>,
    val anteriorTemPrevisto: Boolean = false,
) {

    /** Os lançamentos do mês, sem o que as conferências mudaram. */
    val lancamentos: List<LinhaDoFluxo.DoLancamento> get() = linhas.filterIsInstance<LinhaDoFluxo.DoLancamento>()

    /** O saldo projetado no fim do mês, ou `null` sem âncora. */
    val saldoFinal: Long? get() = if (linhas.isEmpty()) saldoAnterior else linhas.last().saldo

    /** O [saldoAnterior], com o dia dele, ou `null` sem âncora. */
    val anterior: SaldoNoFim? get() = saldoAnterior?.let { SaldoNoFim(mes.atDay(1).minusDays(1), it, anteriorTemPrevisto) }

    companion object {

        /**
         * O fluxo de caixa do [mes].
         *
         * @param ancoras as âncoras da casa, de qualquer data.
         * @param lancamentos os lançamentos do [mes] e todos os que movem o saldo antes dele: os
         * realizados com data depois de [desde] e os previstos de qualquer data. Sem id repetido.
         * @param contas as contas da casa, arquivadas incluídas: é por elas que se sabe o que está no
         * fluxo de caixa.
         * @param conta o id de uma conta do fluxo de caixa, ou `null` para o total delas.
         */
        fun de(
            ancoras: List<Ancora>,
            lancamentos: List<Lancamento>,
            contas: List<Conta>,
            mes: YearMonth,
            conta: String? = null,
        ): FluxoDoMes {
            val caixa = SaldoProjetado.contasDoFluxo(contas)
            val doMes = linhasDoMes(lancamentos, mes, caixa, conta)
            val vigentesAte = { dia: LocalDate -> SaldoProjetado.vigentes(ancoras.ate(dia), caixa, conta) }
            val saldoEm = { dia: LocalDate ->
                SaldoProjetado.projetar(ancoras.ate(dia), lancamentos, contas, dia, dia, conta)?.final?.saldoCentavos ?: 0
            }

            val conferidas = ancoras.ate(mes.atEndOfMonth()).filter { SaldoProjetado.vigentes(listOf(it), caixa, conta).isNotEmpty() }
            val dias = conferidas.map { it.data }.distinct().sorted()
            val primeira = dias.firstOrNull() ?: return FluxoDoMes(mes, conta, saldoAnterior = null, calculado = false, doMes)
            val daPrimeira = vigentesAte(primeira)
            // Quanto o lançamento muda o saldo de antes dele. O de até a primeira conferência já está no saldo dela.
            val move = { l: Lancamento ->
                if (l.data > primeira) {
                    SaldoProjetado.movimento(l, vigentesAte(l.data.minusDays(1)), caixa, conta)
                } else {
                    jaConferido(l, daPrimeira, caixa, conta)
                }
            }

            val vespera = mes.atDay(1).minusDays(1)
            val calculado = primeira > vespera
            val anterior =
                if (calculado) saldoEm(primeira) - doMes.filter { it.data <= primeira }.sumOf { move(it.lancamento) } else saldoEm(vespera)

            val anteriorTemPrevisto = temPrevistoAte(vespera, lancamentos, caixa, conta)

            var saldo = anterior
            var temPrevisto = anteriorTemPrevisto
            val linhas = mutableListOf<LinhaDoFluxo>()
            val acertar = { data: LocalDate, valor: Long, ehPrimeira: Boolean ->
                if (valor != 0L) {
                    saldo += valor
                    linhas += LinhaDoFluxo.DaConferencia(data, valor, saldo, ehPrimeira, temPrevisto)
                }
            }
            val aConferir = dias.filter { it > vespera && it > primeira }
            for (dia in (doMes.map { it.data } + aConferir).distinct().sorted()) {
                for (linha in doMes.filter { it.data == dia }) {
                    val movido = move(linha.lancamento)
                    saldo += movido
                    temPrevisto = temPrevisto || linha.lancamento.status == StatusLancamento.PREVISTO && movido != 0L
                    linhas += linha.copy(saldo = saldo, temPrevisto = temPrevisto)
                }
                if (dia in aConferir) {
                    val antes = vigentesAte(dia.minusDays(1))
                    val novas = conferidas.filter { it.data == dia && ehPrimeira(it, antes, conferidas) }
                    acertar(dia, novas.sumOf { trazido(it, jaMovido(lancamentos, it, antes, caixa)) }, true)
                    acertar(dia, saldoEm(dia) - saldo, false)
                }
            }
            return FluxoDoMes(mes, conta, anterior, calculado, linhas, anteriorTemPrevisto)
        }

        /**
         * O saldo no fim do [mes], sem as linhas: o mesmo [saldoFinal] do fluxo que [de] monta, com os mesmos
         * parâmetros. `null` sem âncora até lá.
         */
        fun saldoNoFim(
            ancoras: List<Ancora>,
            lancamentos: List<Lancamento>,
            contas: List<Conta>,
            mes: YearMonth,
            conta: String? = null,
        ): SaldoNoFim? {
            val fim = mes.atEndOfMonth()
            val final = SaldoProjetado.projetar(ancoras.ate(fim), lancamentos, contas, fim, fim, conta)?.final ?: return null
            return SaldoNoFim(fim, final.saldoCentavos, temPrevistoAte(fim, lancamentos, SaldoProjetado.contasDoFluxo(contas), conta))
        }

        /** Se algum previsto com data de até [dia] move o saldo, no total ou na [conta]. */
        private fun temPrevistoAte(dia: LocalDate, lancamentos: List<Lancamento>, caixa: Set<String>, conta: String?): Boolean =
            // O previsto move o saldo com qualquer data, e por isso não precisa das âncoras.
            lancamentos.any {
                it.status == StatusLancamento.PREVISTO && it.data <= dia && SaldoProjetado.movimento(it, emptyMap(), caixa, conta) != 0L
            }

        /**
         * Se [ancora] é a primeira de uma conta. Não é quando a do caixa todo veio de uma conferência de campo único, sem
         * a de conta nenhuma no mesmo dia: o saldo das contas já estava nela.
         */
        private fun ehPrimeira(ancora: Ancora, antes: Map<String?, Ancora>, conferidas: List<Ancora>): Boolean {
            if (ancora.conta == null || ancora.conta in antes) return false
            val doCaixaTodo = antes[null] ?: return true
            return conferidas.any { it.conta != null && it.data == doCaixaTodo.data }
        }

        /**
         * O que a conta já tinha antes da primeira conferência dela, fora o [movido] pelos lançamentos. A que tem menos
         * do que eles puseram nela não trouxe nada: o resto é o que falta lançar.
         */
        private fun trazido(ancora: Ancora, movido: Long): Long =
            if (movido == 0L) ancora.valorCentavos else (ancora.valorCentavos - movido).coerceAtLeast(0)

        /** O que os realizados já moveram na conta de [ancora] até o dia dela, seguindo a do caixa todo. */
        private fun jaMovido(lancamentos: List<Lancamento>, ancora: Ancora, antes: Map<String?, Ancora>, caixa: Set<String>): Long {
            val doCaixaTodo = antes[null] ?: return 0
            return lancamentos
                .filter { it.status == StatusLancamento.REALIZADO && it.data > doCaixaTodo.data && it.data <= ancora.data }
                .flatMap { SaldoProjetado.efeitosNoCaixa(it, caixa) }
                .filter { (conta, _) -> conta == ancora.conta }
                .sumOf { (_, valor) -> valor }
        }

        /**
         * O dia depois do qual o fluxo do [mes] precisa dos realizados, além dos do mês: o da âncora mais antiga entre
         * as que o saldo do fim do mês anterior usa ou, sem nenhuma, entre as do [mes]. `null` sem âncora até o fim dele.
         */
        fun desde(ancoras: List<Ancora>, contas: List<Conta>, mes: YearMonth): LocalDate? {
            val caixa = SaldoProjetado.contasDoFluxo(contas)
            val maisAntiga = { fim: LocalDate -> SaldoProjetado.vigentes(ancoras.ate(fim), caixa).values.minOfOrNull { it.data } }
            return maisAntiga(mes.atDay(1).minusDays(1)) ?: maisAntiga(mes.atEndOfMonth())
        }

        private fun List<Ancora>.ate(dia: LocalDate): List<Ancora> = filter { it.data <= dia }

        /** Os lançamentos do [mes] que mexem no fluxo de caixa ou na [conta], na ordem das linhas e ainda sem o saldo. */
        private fun linhasDoMes(lancamentos: List<Lancamento>, mes: YearMonth, caixa: Set<String>, conta: String?) = lancamentos
            .filter { YearMonth.from(it.data) == mes }
            .mapNotNull { l -> (if (conta == null) noTotal(l, caixa) else naConta(l, conta)) }
            .sortedWith(compareBy({ it.data }, ::grupoNoDia, { abs(it.valor) }))

        /** O lugar da [linha] entre as do mesmo dia: o crédito, o que vai de uma conta do fluxo para outra e o débito. */
        private fun grupoNoDia(linha: LinhaDoFluxo.DoLancamento): Int = when {
            linha.entreContas -> 1
            linha.valor > 0 -> 0
            else -> 2
        }

        /**
         * Quanto [l], com data de até a primeira conferência, pesa no saldo dela. A do que não tem conta não se sabe, e
         * ele conta: o dinheiro saiu de alguma das conferidas.
         */
        private fun jaConferido(l: Lancamento, vigentes: Map<String?, Ancora>, caixa: Set<String>, conta: String?): Long =
            SaldoProjetado.efeitosNoCaixa(l, caixa)
                .filter { (c, _) -> conta == null || c == conta }
                .filter { (c, _) -> l.status == StatusLancamento.PREVISTO || c == null || c in vigentes || null in vigentes }
                .sumOf { (_, valor) -> valor }

        /**
         * A linha de [l] no total, ainda sem o saldo, ou `null` se ele não mexe em conta do fluxo. As duas pontas no
         * fluxo se anulam, e o valor vai sem sinal.
         */
        private fun noTotal(l: Lancamento, caixa: Set<String>): LinhaDoFluxo.DoLancamento? {
            val efeitos = SaldoProjetado.efeitosNoCaixa(l, caixa)
            if (efeitos.size == 2) return LinhaDoFluxo.DoLancamento(l, abs(l.valorCentavos), saldo = null, entreContas = true)
            return efeitos.singleOrNull()?.let { (_, valor) -> LinhaDoFluxo.DoLancamento(l, valor, saldo = null) }
        }

        /** A linha de [l] na [conta], com o que ele move nela e ainda sem o saldo, ou `null` se não mexe nela. */
        private fun naConta(l: Lancamento, conta: String): LinhaDoFluxo.DoLancamento? {
            val sai = l.conta == conta
            val chega = l.natureza == Natureza.TRANSFERENCIA && l.contraConta == conta
            if (!sai && !chega) return null
            return LinhaDoFluxo.DoLancamento(l, (if (sai) l.valorCentavos else 0) - (if (chega) l.valorCentavos else 0), saldo = null)
        }
    }
}
