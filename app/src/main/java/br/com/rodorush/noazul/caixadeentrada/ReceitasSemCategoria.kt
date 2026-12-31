package br.com.rodorush.noazul.caixadeentrada

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.fluxo.SaldoProjetado
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento

/**
 * As receitas que esperam uma categoria na caixa de entrada, de qualquer data e origem, a mais nova primeiro. Elas já
 * estão no saldo: o que falta é só dizer de onde o dinheiro veio.
 *
 * Só entra a que aconteceu e que o relatório soma: a prevista ainda se muda na recorrência, e a de uma conta fora do
 * fluxo de caixa, como o cashback numa subconta, não aparece em relatório nenhum.
 */
fun receitasSemCategoria(lancamentos: List<Lancamento>, contas: List<Conta>): List<Lancamento> {
    val caixa = SaldoProjetado.contasDoFluxo(contas)
    return lancamentos
        .filter {
            it.natureza == Natureza.RECEITA && it.status == StatusLancamento.REALIZADO && it.categoria == null &&
                SaldoProjetado.mexeNoFluxo(it, caixa)
        }
        // O id desempata as do mesmo dia, para a ordem não mudar de uma leitura para a outra.
        .sortedWith(compareByDescending<Lancamento> { it.data }.thenBy { it.id })
}
