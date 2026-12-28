package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.fatura.Fatura
import java.time.LocalDate

/**
 * O que o ✓ grava para marcar o previsto como realizado. O de data futura foi pago adiantado e passa para
 * hoje, porque o realizado é o que já está no banco. O atrasado mantém a data: o caso comum é marcar depois
 * o que foi pago no dia. A fatura projetada é paga pela soma das compras, porque a estimativa nunca é
 * gravada. O valor confirmado é só do previsto, e sai.
 *
 * @param faturas as faturas da casa, com a projeção.
 */
fun realizado(lancamento: Lancamento, faturas: List<Fatura>, hoje: LocalDate): Lancamento {
    val projetada = faturas.firstOrNull { it.id == lancamento.id && it.projecao != null }
    val aPagar = projetada?.derivada ?: lancamento
    return aPagar.copy(status = StatusLancamento.REALIZADO, data = minOf(aPagar.data, hoje), valorConfirmado = false)
}
