package br.com.rodorush.noazul.sugestao

import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fluxo.SaldoProjetado
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Transferencia
import java.time.LocalDate

/**
 * Um lugar que a casa já usou e a forma como o dinheiro andou nele. O valor fica de fora: ele muda de um
 * uso para o outro, e quem o digita é o casal.
 *
 * @property nome o que o casal deu ao lugar ou, sem ele, a descrição do uso mais recente, sem o que os bancos põem em
 * volta ([nomeDoLugar]).
 * @property natureza a do lançamento, ou `null` na compra no cartão, que não é uma natureza de lançamento.
 * @property conta id da conta ou, na transferência, da conta de onde o dinheiro sai. `null` na compra, no
 * lançamento sem conta e no da conta que não se escolhe mais.
 * @property para id da conta onde o dinheiro entra, só na transferência.
 * @property cartao id do cartão, só na compra. `null` se ele foi arquivado.
 * @property final o do [cartao], só quando ele tem mais de um: o único entra sozinho. `null` também no que saiu do
 * cadastro.
 * @property categoria id da categoria que o app sugere para o lugar ([SugestaoDeCategoria]), ou `null`.
 */
data class LugarConhecido(
    val nome: String,
    val natureza: Natureza?,
    val conta: String? = null,
    val para: String? = null,
    val cartao: String? = null,
    val categoria: String? = null,
    val final: String? = null,
)

/**
 * Os lugares que o casal já usou, para completar a descrição do lançamento novo. O mesmo lugar tem uma
 * entrada por forma: a padaria no débito de uma conta e no crédito de um cartão são duas, e a dos dois finais do mesmo
 * cartão, também.
 *
 * @property lugares as entradas, da usada há menos tempo para a usada há mais.
 */
data class LugaresConhecidos(private val lugares: List<LugarConhecido> = emptyList()) {

    /**
     * Até [MAXIMO] lugares cujo nome contém o [digitado], sem diferença de acento nem de maiúscula: primeiro
     * os que começam com ele e, entre eles, o mais recente. Vale o meio da palavra, porque os bancos colam os
     * nomes. Com menos de [MINIMO_DE_LETRAS], nenhum.
     */
    fun para(digitado: String): List<LugarConhecido> {
        val busca = comparavel(digitado)
        if (busca.length < MINIMO_DE_LETRAS) return emptyList()
        // A ordenação é estável: a ordem do mais recente continua valendo dentro de cada grupo.
        return lugares.filter { busca in comparavel(it.nome) }
            .sortedBy { !comparavel(it.nome).startsWith(busca) }
            .take(MAXIMO)
    }

    companion object {
        const val MINIMO_DE_LETRAS = 2
        const val MAXIMO = 4

        /** O lançamento sem categoria conta por estes dias. O com categoria e a compra contam de qualquer data. */
        const val JANELA_DIAS = 90L

        /**
         * Os lugares dos [lancamentos] e das [compras]. A fatura do cartão e o que nasceu de uma recorrência
         * ficam de fora, porque o app já os cria sozinho. A receita e a despesa de uma conta fora do fluxo de caixa
         * também: não se lança à mão nela.
         *
         * A forma sem conta nem cartão só aparece quando o lugar não tem outra com o mesmo tipo, e a sem final, quando
         * não tem outra com o mesmo cartão.
         *
         * @param contas as contas da casa. A arquivada não se escolhe mais, e o lugar aparece sem ela.
         * @param cartoes os cartões da casa. O arquivado sai do lugar do mesmo jeito.
         * @param sugestao de onde vem a categoria de cada lugar.
         * @param dados os nomes que o casal deu aos lugares.
         */
        fun de(
            lancamentos: List<Lancamento>,
            compras: List<Compra>,
            contas: List<Conta>,
            cartoes: List<Cartao>,
            sugestao: SugestaoDeCategoria,
            dados: NomesDosLugares,
        ): LugaresConhecidos {
            val nomeDe = { descricao: String -> dados.dado(descricao) ?: nomeDoLugar(descricao) }
            val ativas = contas.filter { !it.arquivada }.map { it.id }.toSet()
            val doFluxo = contas.filter { !it.arquivada && it.fluxoDeCaixa }.map { it.id }.toSet()
            val caixa = SaldoProjetado.contasDoFluxo(contas)
            val cartoesAtivos = cartoes.filter { !it.arquivada }.associateBy { it.id }

            val dosLancamentos = lancamentos
                .filter { it.natureza != Natureza.FATURA && it.recorrencia == null }
                .filter { it.natureza == Natureza.TRANSFERENCIA || SaldoProjetado.mexeNoFluxo(it, caixa) }
                .map { l ->
                    val lugar = if (l.natureza == Natureza.TRANSFERENCIA) {
                        val (de, para) = Transferencia.deEPara(l)
                        val vale = de in ativas && para in ativas && (de in doFluxo || para in doFluxo)
                        LugarConhecido(nomeDe(l.descricao), l.natureza, de.takeIf { vale }, para.takeIf { vale })
                    } else {
                        LugarConhecido(
                            nomeDe(l.descricao),
                            l.natureza,
                            l.conta.takeIf { it in doFluxo },
                            categoria = sugestao.paraLancamento(l.descricao, l.natureza),
                        )
                    }
                    Uso(dados.lugarNomeado(l.descricao), l.data, l.id, lugar)
                }
            val dasCompras = compras.map { c ->
                val finais = cartoesAtivos[c.cartao]?.finais.orEmpty()
                val lugar = LugarConhecido(
                    nomeDe(c.descricao),
                    natureza = null,
                    cartao = c.cartao.takeIf { it in cartoesAtivos },
                    categoria = sugestao.paraCompra(c.descricao),
                    final = c.final.takeIf { finais.size > 1 && it in finais },
                )
                Uso(dados.lugarNomeado(c.descricao), c.data, c.id, lugar)
            }
            // O id desempata os do mesmo dia, para a ordem não mudar de uma leitura para a outra.
            val recentesPrimeiro = (dosLancamentos + dasCompras).sortedWith(compareByDescending<Uso> { it.data }.thenBy { it.id })
            val nomes = recentesPrimeiro.groupBy { it.chave }.mapValues { (_, usos) -> usos.first().lugar.nome }
            val comForma = recentesPrimeiro.filter { it.lugar.temForma }.map { it.chave to it.lugar.natureza }.toSet()
            val comFinal = recentesPrimeiro.filter { it.lugar.final != null }.map { it.chave to it.lugar.cartao }.toSet()
            return LugaresConhecidos(
                recentesPrimeiro
                    .filter { it.lugar.temForma || (it.chave to it.lugar.natureza) !in comForma }
                    .filter { it.lugar.final != null || (it.chave to it.lugar.cartao) !in comFinal }
                    .map { it.lugar.copy(nome = nomes.getValue(it.chave)) }
                    .distinct(),
            )
        }

        private val LugarConhecido.temForma get() = conta != null || cartao != null
    }

    /** Um uso de um lugar, com a [chave] que junta os nomes que os bancos dão a ele. */
    private data class Uso(val chave: String, val data: LocalDate, val id: String, val lugar: LugarConhecido)
}
