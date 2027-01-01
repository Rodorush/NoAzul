package br.com.rodorush.noazul.sugestao

import br.com.rodorush.noazul.lancamento.Natureza

/** Os campos do lançamento novo que o toque num lugar preenche, pelo id. Vazio é o campo sem escolha. */
data class CamposDoLugar(
    val conta: String = "",
    val de: String = "",
    val para: String = "",
    val cartao: String = "",
    val categoria: String = "",
    val final: String = "",
) {

    /**
     * Os campos depois do toque no [lugar]. O que a linha dele mostra entra. No que ela não mostra, a escolha
     * do casal fica, e só o que veio do [anterior] volta a como o formulário abriu, para a categoria de um
     * lugar não sobrar em outro. O final é do cartão escolhido, e sai quando ele troca.
     *
     * @param anterior o que a linha do último lugar tocado mostrava ([de]), ou tudo vazio antes do primeiro.
     * @param contaInicial a conta do formulário ao abrir, ou vazio para sem conta. Os outros abrem vazios.
     */
    fun com(lugar: LugarConhecido, anterior: CamposDoLugar, contaInicial: String): CamposDoLugar {
        val linha = de(lugar)
        fun campo(aoAbrir: String = "", valor: (CamposDoLugar) -> String): String {
            val atual = valor(this)
            return valor(linha).ifEmpty { if (atual.isNotEmpty() && atual == valor(anterior)) aoAbrir else atual }
        }
        val conta = campo(contaInicial) { it.conta }
        val origem = campo { it.de }
        val doCartao = campo { it.cartao }
        return CamposDoLugar(
            conta = conta,
            // Como na escolha do tipo à mão: a transferência sem origem parte da conta do formulário.
            de = if (lugar.natureza == Natureza.TRANSFERENCIA) origem.ifEmpty { conta } else origem,
            para = campo { it.para },
            cartao = doCartao,
            categoria = campo { it.categoria },
            final = linha.final.ifEmpty { if (doCartao == cartao) campo { it.final } else "" },
        )
    }

    companion object {

        /** Os campos que a linha do [lugar] mostra. */
        fun de(lugar: LugarConhecido): CamposDoLugar {
            val transferencia = lugar.natureza == Natureza.TRANSFERENCIA
            return CamposDoLugar(
                conta = lugar.conta.takeUnless { transferencia }.orEmpty(),
                de = lugar.conta.takeIf { transferencia }.orEmpty(),
                para = lugar.para.orEmpty(),
                cartao = lugar.cartao.orEmpty(),
                categoria = lugar.categoria.orEmpty(),
                final = lugar.final.orEmpty(),
            )
        }
    }
}
