package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import java.time.LocalDate

/** O que impede uma compra de ser salva. */
enum class ErroCompra {
    DESCRICAO_VAZIA,
    DESCRICAO_LONGA,

    /** Valor zero ou positivo: a compra é negativa, como a despesa. */
    VALOR_INVALIDO,

    /** Parcelas fora de 1 a [ValidacaoCompra.PARCELAS_MAX], ou mais parcelas que centavos. */
    PARCELAS_INVALIDAS,

    /** O cartão não é da casa, ou o cartão novo está arquivado. */
    CARTAO_INVALIDO,

    /** O final não é um dos do cartão, nem o que a compra já tinha nele. */
    FINAL_INVALIDO,
    CATEGORIA_INVALIDA,

    /**
     * O app cria só a compra lançada à mão. A do push chega pela Cloud Function, e nela o app muda só
     * a categoria, o estorno e a marca da média.
     */
    ORIGEM_INVALIDA,

    /** A compra feita é a que o banco já cobrou. A de data futura é prevista. */
    REALIZADA_FUTURA,

    /** O que o banco não cobrou, a loja não devolve. */
    PREVISTA_ESTORNADA,

    /** O estorno é de antes da compra. */
    ESTORNO_ANTES_DA_COMPRA,

    /** As compras ou os cadastros da casa ainda não foram lidos. */
    INDISPONIVEL,
}

/**
 * As mesmas regras de `firestore.rules` para as compras, para o erro aparecer no formulário em vez de
 * o servidor recusar a gravação depois.
 */
object ValidacaoCompra {

    /** Em quantas faturas, no máximo, uma compra se divide. */
    const val PARCELAS_MAX = 48

    /**
     * Primeiro erro de [compra] diante dos cadastros da casa, ou `null` se ela pode ser salva. O cartão e
     * a categoria arquivados continuam valendo na compra que já apontava para eles, e o final que saiu do cadastro, na
     * que já o tinha. A data futura também, na feita que já a tinha: o aparelho de outro fuso ainda não chegou ao dia dela.
     *
     * @param original a compra como está gravada, ou `null` numa compra nova.
     */
    fun validar(compra: Compra, base: Cadastros, original: Compra?, hoje: LocalDate): ErroCompra? {
        val estornoInvalido = compra.estornadaEm?.isBefore(compra.data) == true
        if (original?.origem == Origem.CAPTURA) {
            return when {
                compra.copy(
                    categoria = original.categoria,
                    estornadaEm = original.estornadaEm,
                    foraDaMedia = original.foraDaMedia,
                ) != original -> ErroCompra.ORIGEM_INVALIDA
                estornoInvalido -> ErroCompra.ESTORNO_ANTES_DA_COMPRA
                compra.categoria != null && base.categorias.none { it.id == compra.categoria } -> ErroCompra.CATEGORIA_INVALIDA
                else -> null
            }
        }
        val descricao = ValidacaoLancamento.descricao(compra.descricao)
        val cartao = base.cartoes.find { it.id == compra.cartao && (!it.arquivada || it.id == original?.cartao) }
        val jaTinhaADataFeita = original != null && !original.prevista && compra.data == original.data
        val jaTinhaOFinal = compra.cartao == original?.cartao && compra.final == original.final
        return when {
            compra.origem != Origem.MANUAL || (original != null && original.origem != Origem.MANUAL) -> ErroCompra.ORIGEM_INVALIDA
            descricao != null -> if (compra.descricao.isBlank()) ErroCompra.DESCRICAO_VAZIA else ErroCompra.DESCRICAO_LONGA
            compra.valorCentavos >= 0 -> ErroCompra.VALOR_INVALIDO
            !compra.prevista && compra.data.isAfter(hoje) && !jaTinhaADataFeita -> ErroCompra.REALIZADA_FUTURA
            compra.parcelas !in 1..PARCELAS_MAX || compra.parcelas > -compra.valorCentavos -> ErroCompra.PARCELAS_INVALIDAS
            cartao == null -> ErroCompra.CARTAO_INVALIDO
            compra.final != null && compra.final !in cartao.finais && !jaTinhaOFinal -> ErroCompra.FINAL_INVALIDO
            compra.prevista && compra.estornadaEm != null -> ErroCompra.PREVISTA_ESTORNADA
            estornoInvalido -> ErroCompra.ESTORNO_ANTES_DA_COMPRA
            compra.categoria != null && base.categorias.none { it.id == compra.categoria } -> ErroCompra.CATEGORIA_INVALIDA
            else -> null
        }
    }
}
