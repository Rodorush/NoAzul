package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cartao

/**
 * O final do cartão no formulário da compra. A fatura, o limite e a estimativa são do cartão, e não de cada final.
 *
 * O `atual` é o que a compra tem gravado no cartão escolhido: um final, [SEM_FINAL] ou `null`, na compra nova e na que
 * está trocando de cartão. O `escolhido` é o do campo: um final, [SEM_FINAL] ou vazio, sem escolha.
 */
object FinalDoCartao {

    /** A escolha de quem põe a compra fora dos finais, como o IOF e a anuidade. */
    const val SEM_FINAL = "semFinal"

    /** Os finais do [cartao] e o [atual], se já saiu do cadastro. */
    private fun possiveis(cartao: Cartao, atual: String?): List<String> =
        (cartao.finais + listOfNotNull(atual?.takeIf { it != SEM_FINAL })).distinct()

    /**
     * Os finais que o campo oferece. Vazio quando ele não aparece: no cartão sem final e, na compra nova, também no que só
     * tem um, que entra sozinho. A compra já gravada sempre escolhe de novo.
     */
    fun paraEscolher(cartao: Cartao, atual: String?): List<String> =
        possiveis(cartao, atual).takeIf { it.size > 1 || atual != null }.orEmpty()

    /** O final que a compra grava, ou `null` na que fica sem um e enquanto falta escolher. */
    fun daCompra(cartao: Cartao, escolhido: String, atual: String?): String? {
        val finais = possiveis(cartao, atual)
        if (escolhido.isEmpty() && paraEscolher(cartao, atual).isEmpty()) return finais.firstOrNull()
        return escolhido.takeIf { it in finais }
    }

    /** Se o campo aparece e o casal ainda não disse de qual final é a compra, nem que é de nenhum. */
    fun falta(cartao: Cartao, escolhido: String, atual: String?): Boolean {
        val finais = paraEscolher(cartao, atual)
        return finais.isNotEmpty() && escolhido != SEM_FINAL && escolhido !in finais
    }
}
