package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.fatura.Fatura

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
