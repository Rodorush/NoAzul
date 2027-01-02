package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cartao
import java.time.LocalDate

/**
 * A fatura em que uma compra salva caiu, quando não é a que está aberta: a lista das abertas não a mostra.
 *
 * @property cartao o nome do cartão.
 * @property parcelada se a compra tem mais parcelas, e a fatura é a da primeira.
 */
data class OndeCaiu(val cartao: String, val vencimento: LocalDate, val parcelada: Boolean, val prevista: Boolean)

/**
 * Onde a [compra] salva caiu, na nova e na que trocou de fatura.
 *
 * @param original a compra como estava gravada, ou `null` na nova.
 * @return `null` se ela está na fatura aberta [hoje], se continua na de antes ou se o cartão não está em [cartoes].
 */
fun ondeCaiu(compra: Compra, original: Compra?, cartoes: List<Cartao>, hoje: LocalDate): OndeCaiu? {
    val agora = foraDaAberta(compra, cartoes, hoje)
    return if (original != null && foraDaAberta(original, cartoes, hoje) == agora) null else agora
}

private fun foraDaAberta(compra: Compra, cartoes: List<Cartao>, hoje: LocalDate): OndeCaiu? {
    val cartao = cartoes.firstOrNull { it.id == compra.cartao } ?: return null
    val mes = Faturas.mesDaCompra(cartao, Faturas.diaNaFatura(compra, hoje))
    if (mes == Faturas.mesDaCompra(cartao, hoje)) return null
    return OndeCaiu(cartao.nome, Faturas.vencimento(cartao, mes), compra.parcelas > 1, compra.prevista)
}
