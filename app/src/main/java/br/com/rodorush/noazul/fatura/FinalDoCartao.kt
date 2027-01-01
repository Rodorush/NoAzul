package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cartao

/** O final do cartão no formulário da compra. A fatura, o limite e a estimativa são do cartão, e não de cada final. */
object FinalDoCartao {

    /** A escolha de quem põe a compra fora dos finais, como o IOF e a anuidade. */
    const val SEM_FINAL = "semFinal"

    /** Os finais que a compra pode ter: os do [cartao] e o [atual] dela, se já saiu do cadastro. */
    fun possiveis(cartao: Cartao, atual: String?): List<String> = (cartao.finais + listOfNotNull(atual)).distinct()

    /**
     * O final que a compra grava: o [escolhido] ou, sem escolha no cartão que só tem um, esse. `null` com a compra sem
     * final, também a que foi gravada assim antes de o cartão ficar com um só, e enquanto falta escolher.
     *
     * @param escolhido o do campo: um final, [SEM_FINAL] ou vazio, sem escolha.
     */
    fun daCompra(cartao: Cartao, escolhido: String, atual: String?): String? {
        val finais = possiveis(cartao, atual)
        return when {
            escolhido == SEM_FINAL -> null
            finais.size <= 1 -> finais.firstOrNull()
            else -> escolhido.takeIf { it in finais }
        }
    }

    /** Se o [cartao] tem mais de um final e o casal ainda não disse de qual deles é a compra, nem que é de nenhum. */
    fun falta(cartao: Cartao, escolhido: String, atual: String?): Boolean {
        val finais = possiveis(cartao, atual)
        return finais.size > 1 && escolhido != SEM_FINAL && escolhido !in finais
    }
}
