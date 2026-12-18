package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate

/**
 * A conferência do saldo do caixa todo no dia [hoje]: o casal informa a soma das contas do fluxo de
 * caixa no banco, vê a diferença para o que o app espera e grava a âncora.
 *
 * A âncora vale no fim do dia dela, e o realizado com data até esse dia já está nela. Por isso a
 * conferência grava a âncora no fim de ontem: o saldo informado menos o que os realizados de hoje
 * movem no caixa. Assim o realizado de hoje entra no saldo, lançado antes ou depois da conferência.
 *
 * @property ancora a âncora mais recente do caixa todo, ou `null` antes da primeira conferência.
 * @property esperadoNoBanco o que o app espera no banco hoje: a [ancora] mais os realizados com data
 * depois dela, até hoje. `null` sem âncora.
 * @property movidoHoje o que os realizados com data de hoje movem no caixa.
 */
data class Conferencia(
    val ancora: Ancora?,
    val esperadoNoBanco: Long?,
    val hoje: LocalDate,
    private val movidoHoje: Long,
) {

    /** O saldo informado menos o que o app espera: o que falta lançar ou marcar com ✓. `null` sem âncora. */
    fun diferenca(saldoNoBanco: Long): Long? = esperadoNoBanco?.let { saldoNoBanco - it }

    /** A âncora que a conferência grava, no fim de ontem, para o [saldoNoBanco] informado hoje. */
    fun novaAncora(saldoNoBanco: Long): Ancora = Ancora(null, hoje.minusDays(1), saldoNoBanco - movidoHoje)

    companion object {

        /**
         * A conferência de [hoje].
         *
         * @param lancamentos os lançamentos com data depois da [ancora], e os de hoje: os outros não
         * mudam a conta.
         * @param contas as contas da casa, arquivadas incluídas: é por elas que se sabe o que está no
         * fluxo de caixa.
         */
        fun de(ancora: Ancora?, lancamentos: List<Lancamento>, contas: List<Conta>, hoje: LocalDate): Conferencia {
            val caixa = SaldoProjetado.contasDoFluxo(contas)
            val realizados = lancamentos.filter { it.status == StatusLancamento.REALIZADO }
            fun movido(nosDias: (LocalDate) -> Boolean) = realizados
                .filter { nosDias(it.data) }
                .sumOf { l -> SaldoProjetado.efeitosNoCaixa(l, caixa).sumOf { it.second } }
            return Conferencia(
                ancora = ancora,
                esperadoNoBanco = ancora?.let { a ->
                    a.valorCentavos + movido { it.isAfter(a.data) && !it.isAfter(hoje) }
                },
                hoje = hoje,
                movidoHoje = movido { it == hoje },
            )
        }
    }
}
