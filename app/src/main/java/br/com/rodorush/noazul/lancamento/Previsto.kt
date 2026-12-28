package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import java.time.YearMonth

/**
 * Se o valor do lançamento [l] ainda pode mudar: o previsto que o casal não confirmou. A fatura do cartão se
 * confirma com o valor do banco, que a grava. Até lá, a compra nova e o estorno a mudam.
 *
 * @param fatura a do cartão que tem o id de [l], ou `null` no que não é uma.
 */
fun podeMudar(l: Lancamento, fatura: Fatura?): Boolean = when {
    l.status == StatusLancamento.REALIZADO -> false
    l.natureza == Natureza.FATURA -> fatura?.gravada == null
    else -> !l.valorConfirmado
}

/**
 * O saldo das contas do fluxo de caixa no fim de um mês.
 *
 * @property realCentavos só com o que já aconteceu e o previsto de valor confirmado.
 * @property projetadoCentavos também com o que ainda pode mudar, como a conta de luz e a fatura aberta.
 */
data class SaldoDoMes(val realCentavos: Long, val projetadoCentavos: Long) {

    companion object {

        /**
         * O saldo no fim do [mes], ou `null` sem nenhuma conferência até lá.
         *
         * @param lancamentos os que [FluxoDoMes.de] pede, com as [faturas] ainda não gravadas.
         */
        fun de(
            ancoras: List<Ancora>,
            lancamentos: List<Lancamento>,
            contas: List<Conta>,
            faturas: List<Fatura>,
            mes: YearMonth,
        ): SaldoDoMes? {
            val porId = faturas.associateBy { it.id }
            val real = FluxoDoMes.de(ancoras, lancamentos.filter { !podeMudar(it, porId[it.id]) }, contas, mes).saldoFinal
            val projetado = FluxoDoMes.de(ancoras, lancamentos, contas, mes).saldoFinal
            return if (real == null || projetado == null) null else SaldoDoMes(real, projetado)
        }
    }
}
