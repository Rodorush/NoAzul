package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.recorrencia.Recorrencias
import java.time.LocalDate

/**
 * O menor saldo projetado do total das contas do fluxo de caixa, de hoje até o fim do mês seguinte, que é até
 * onde o previsto nasce. É do total, e não de cada conta, porque o dinheiro circula entre elas: a que fica
 * negativa num dia se cobre com o saldo de outra.
 *
 * @property ate o último dia do período.
 * @property menor o menor saldo e o dia dele. No empate, vale o primeiro dia.
 * @property primeiroNegativo o primeiro dia em que o saldo fecha abaixo de zero, ou `null` se ele não
 * fica negativo. Vem antes do dia do [menor] quando o saldo entra no vermelho e ainda piora.
 */
data class MenorSaldo(val ate: LocalDate, val menor: SaldoDoDia, val primeiroNegativo: LocalDate?) {

    /**
     * O que o aviso diz do saldo que fica no vermelho, ou `null` se ele não fica. O saldo de [hoje] já
     * desconta o previsto do dia e o atrasado, que o banco ainda não cobrou: o saldo só "já está" no vermelho
     * quando o banco mostra isso.
     *
     * @param noBanco o que o app espera no banco hoje ([Conferencia.total]), ou `null` se ele não sabe.
     */
    fun aviso(hoje: LocalDate, noBanco: Long?): AvisoNoVermelho? = when {
        primeiroNegativo == null -> null
        noBanco != null && noBanco < 0 && primeiroNegativo == hoje ->
            if (menor.saldoCentavos < noBanco) AvisoNoVermelho.JA_ESTA_E_PIORA else AvisoNoVermelho.JA_ESTA
        menor.data == hoje -> AvisoNoVermelho.FICA_HOJE
        primeiroNegativo == menor.data -> AvisoNoVermelho.FICA
        else -> AvisoNoVermelho.ENTRA_E_PIORA
    }

    /**
     * Quanto o saldo do [aviso] passa do cheque especial, ou 0 quando cabe nele. `null` quando o saldo não fica no
     * vermelho ou não há cheque especial.
     *
     * @param chequeEspecial a soma dos das contas ([Conferencia.chequeEspecial]), porque o dinheiro circula entre elas.
     */
    fun foraDoChequeEspecial(hoje: LocalDate, noBanco: Long?, chequeEspecial: Long): Long? {
        val pior = when (aviso(hoje, noBanco)) {
            null -> return null
            AvisoNoVermelho.JA_ESTA -> noBanco ?: menor.saldoCentavos
            else -> menor.saldoCentavos
        }
        return if (chequeEspecial > 0) maxOf(-pior - chequeEspecial, 0L) else null
    }

    companion object {

        /**
         * O menor saldo a partir de [hoje], ou `null` sem nenhuma conferência, porque falta o saldo de onde
         * partir. O previsto atrasado já entra no saldo de hoje, porque ainda vai sair da conta.
         *
         * @param lancamentos os realizados com data depois das âncoras e os previstos de qualquer data, com
         * as faturas. Sem id repetido.
         * @param contas as contas da casa, arquivadas incluídas.
         */
        fun de(ancoras: List<Ancora>, lancamentos: List<Lancamento>, contas: List<Conta>, hoje: LocalDate): MenorSaldo? {
            val ate = Recorrencias.horizonte(hoje).atEndOfMonth()
            return SaldoProjetado.projetar(ancoras, lancamentos, contas, hoje, ate)?.let { p ->
                MenorSaldo(ate, p.menor, p.dias.firstOrNull { it.saldoCentavos < 0 }?.data)
            }
        }
    }
}

/** As formas do aviso do saldo que fica no vermelho ([MenorSaldo.aviso]). */
enum class AvisoNoVermelho {
    /** O banco já mostra saldo negativo, e ele não piora: o pior é o do banco. */
    JA_ESTA,

    /** O banco já mostra saldo negativo, e ele ainda piora. */
    JA_ESTA_E_PIORA,

    /** O banco mostra saldo, e o que falta pagar até hoje o deixa negativo. */
    FICA_HOJE,

    /** O primeiro dia no vermelho é o do menor saldo. */
    FICA,

    /** Entra no vermelho num dia e piora depois. */
    ENTRA_E_PIORA,
}
