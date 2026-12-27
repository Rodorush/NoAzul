package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.recorrencia.Recorrencias
import java.time.LocalDate

/**
 * O menor saldo projetado de uma conta no período dos [MenoresSaldos].
 *
 * @property conta a conta, ou `null` para o total das contas do fluxo de caixa.
 * @property menor o menor saldo e o dia dele. No empate, vale o primeiro dia.
 * @property primeiroNegativo o primeiro dia em que o saldo fecha abaixo de zero, ou `null` se ele não
 * fica negativo. Vem antes do dia do [menor] quando a conta entra no vermelho e ainda piora.
 */
data class MenorSaldo(val conta: Conta?, val menor: SaldoDoDia, val primeiroNegativo: LocalDate?) {

    /**
     * O que o aviso diz da conta que fica no vermelho. O saldo de [hoje] já desconta o previsto do dia e o
     * atrasado, que o banco ainda não cobrou: a conta só "já está" no vermelho quando o banco mostra isso.
     *
     * @param noBanco o que o app espera no banco hoje ([Conferencia.noBanco]), ou `null` se ele não sabe.
     */
    fun aviso(hoje: LocalDate, noBanco: Long?): AvisoNoVermelho = when {
        noBanco != null && noBanco < 0 && primeiroNegativo == hoje ->
            if (menor.saldoCentavos < noBanco) AvisoNoVermelho.JA_ESTA_E_PIORA else AvisoNoVermelho.JA_ESTA
        menor.data == hoje -> AvisoNoVermelho.FICA_HOJE
        primeiroNegativo == null || primeiroNegativo == menor.data -> AvisoNoVermelho.FICA
        else -> AvisoNoVermelho.ENTRA_E_PIORA
    }
}

/** As formas do aviso da conta que fica no vermelho ([MenorSaldo.aviso]). */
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

/**
 * O menor saldo de cada conta, de hoje até o fim do mês seguinte, que é até onde o previsto nasce.
 *
 * @property ate o último dia do período.
 * @property contas o de cada conta ativa do fluxo de caixa que já tem conferência. Sem ela, falta o saldo
 * de onde partir.
 * @property total o de todas as contas do fluxo de caixa, com o que não tem conta, ou `null` sem nenhuma
 * conferência.
 */
data class MenoresSaldos(val ate: LocalDate, val contas: List<MenorSaldo>, val total: MenorSaldo?) {

    /**
     * O que avisar: as contas que ficam no vermelho, a que entra primeiro antes. O total só avisa quando
     * nenhuma conta avisa, como no caso do lançamento sem conta, que não aparece em nenhuma delas.
     */
    val noVermelho: List<MenorSaldo>
        get() = contas.filter { it.primeiroNegativo != null }
            .sortedBy { it.primeiroNegativo }
            .ifEmpty { listOfNotNull(total?.takeIf { it.primeiroNegativo != null }) }

    companion object {

        /**
         * Os menores saldos a partir de [hoje]. O previsto atrasado já entra no saldo de hoje, porque ainda
         * vai sair da conta.
         *
         * @param lancamentos os realizados com data depois das âncoras e os previstos de qualquer data, com
         * as faturas. Sem id repetido.
         * @param contas as contas da casa, arquivadas incluídas.
         */
        fun de(ancoras: List<Ancora>, lancamentos: List<Lancamento>, contas: List<Conta>, hoje: LocalDate): MenoresSaldos {
            val ate = Recorrencias.horizonte(hoje).atEndOfMonth()
            fun menor(conta: Conta?): MenorSaldo? =
                SaldoProjetado.projetar(ancoras, lancamentos, contas, hoje, ate, conta?.id)?.let { p ->
                    MenorSaldo(conta, p.menor, p.dias.firstOrNull { it.saldoCentavos < 0 }?.data)
                }
            return MenoresSaldos(
                ate = ate,
                contas = contas.filter { it.fluxoDeCaixa && !it.arquivada }.mapNotNull { menor(it) },
                total = menor(null),
            )
        }
    }
}
