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

/**
 * Se o previsto [l] se marca como realizado pela lista, com o ✓: o lançado à mão, o da recorrência ou a fatura. A
 * que os estornos zeraram não tem o que pagar, e a projetada ainda é estimativa.
 *
 * @param fatura como em [podeMudar].
 */
fun podeRealizar(l: Lancamento, fatura: Fatura?): Boolean =
    l.status == StatusLancamento.PREVISTO && l.origem == Origem.MANUAL && l.valorCentavos != 0L && fatura?.projecao == null

/**
 * Se o valor de [l] se confirma pela lista, no botão ao lado do ✓: o que tem o ✓ e ainda pode mudar.
 *
 * @param fatura como em [podeMudar].
 */
fun podeConfirmar(l: Lancamento, fatura: Fatura?): Boolean = podeRealizar(l, fatura) && podeMudar(l, fatura)

/**
 * O que confirmar o valor de [l] grava. A fatura vai como está, sem a marca: gravá-la já diz que a soma das compras é o
 * valor do banco.
 */
fun confirmado(l: Lancamento): Lancamento = if (l.natureza == Natureza.FATURA) l else l.copy(valorConfirmado = true)
