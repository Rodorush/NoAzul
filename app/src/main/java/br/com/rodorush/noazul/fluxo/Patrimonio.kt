package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Lancamento
import java.time.LocalDate

/**
 * O patrimônio da casa num dia: o saldo de todas as contas, dentro e fora do fluxo de caixa, só com o que já foi
 * realizado. A fatura do cartão e o cheque especial não entram.
 *
 * O saldo de cada conta é o da [Conferencia] dela. A conta que ainda não tem conferência não tem saldo, e o [total] não a
 * conta: o [semConferencia] diz quantas são.
 *
 * @property contas as ativas, com ou sem saldo, e a arquivada que ainda tem algum, na ordem em que vieram.
 * @property semConta a parte do [noFluxo] que não está em conta nenhuma ([Conferencia.semConta]).
 * @property noFluxo o saldo das contas do fluxo de caixa, com o [semConta]. `null` sem nenhuma conferência dele.
 */
data class Patrimonio(val contas: List<ContaNaConferencia>, val semConta: Long, val noFluxo: Long?) {

    /** O saldo das contas fora do fluxo de caixa. `null` sem nenhuma conferida. */
    val foraDoFluxo: Long? get() = somaDe(contas.filter { !it.conta.fluxoDeCaixa })

    /** A soma das [contas] com o [semConta]. `null` sem nenhuma conferência. */
    val total: Long? get() = listOfNotNull(noFluxo, foraDoFluxo).takeIf { it.isNotEmpty() }?.sum()

    /** Quantas das [contas] ainda não têm conferência. */
    val semConferencia: Int get() = contas.count { it.ancora == null }

    companion object {

        /**
         * O patrimônio de [hoje].
         *
         * @param lancamentos os da casa com data depois de [desde].
         * @param contas as da casa, arquivadas incluídas.
         */
        fun de(ancoras: List<Ancora>, lancamentos: List<Lancamento>, contas: List<Conta>, hoje: LocalDate): Patrimonio {
            val doFluxo = Conferencia.de(ancoras, lancamentos, contas, hoje)
            val comSaldo = contas.map { Conferencia.daConta(it, ancoras, lancamentos, hoje).contas.single() }
            return Patrimonio(
                contas = comSaldo.filter { !it.conta.arquivada || (it.esperadoNoBanco ?: 0L) != 0L },
                semConta = doFluxo.semConta,
                noFluxo = doFluxo.total,
            )
        }

        /** O dia depois do qual o patrimônio de [hoje] precisa dos lançamentos. */
        fun desde(ancoras: List<Ancora>, contas: List<Conta>, hoje: LocalDate): LocalDate =
            minOf(Conferencia.desde(ancoras, contas, hoje), Conferencia.desdeForaDoFluxo(ancoras, contas, hoje))

        /** A soma dos saldos das [contas], ou `null` se nenhuma tem um. */
        fun somaDe(contas: List<ContaNaConferencia>): Long? =
            contas.mapNotNull { it.esperadoNoBanco }.takeIf { it.isNotEmpty() }?.sum()
    }
}
