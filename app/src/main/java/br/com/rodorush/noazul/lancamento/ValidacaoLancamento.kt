package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.cadastro.Cadastros
import java.time.LocalDate

/** O que impede um lançamento de ser salvo. */
enum class ErroLancamento {
    DESCRICAO_VAZIA,
    DESCRICAO_LONGA,

    /** Valor zero, ou com o sinal contrário ao da natureza. */
    VALOR_INVALIDO,

    /** Realizado com data depois de hoje: o realizado é o que já está no banco. */
    REALIZADO_FUTURO,
    CONTA_INVALIDA,
    CATEGORIA_INVALIDA,

    /** O app lança à mão só receita e despesa. Fatura e transferência têm cartões próprios. */
    NATUREZA_INVALIDA,

    /** No importado, o app muda só a categoria: o resto se corrige na planilha. */
    IMPORTADO_IMUTAVEL,

    /** O vínculo com a recorrência nasce com o lançamento e não muda. */
    RECORRENCIA_IMUTAVEL,

    /** Os lançamentos ou os cadastros da casa ainda não foram lidos. */
    INDISPONIVEL,
}

/**
 * As mesmas regras de `firestore.rules` para os lançamentos, para o erro aparecer no formulário em
 * vez de o servidor recusar a gravação depois.
 */
object ValidacaoLancamento {

    /** Tamanho máximo da descrição, em caracteres. */
    const val DESCRICAO_MAX = 200

    /** Erro da descrição, que já chega sem espaço nas pontas, ou `null` se ela vale. */
    fun descricao(descricao: String): ErroLancamento? = when {
        descricao.isBlank() -> ErroLancamento.DESCRICAO_VAZIA
        descricao.length > DESCRICAO_MAX -> ErroLancamento.DESCRICAO_LONGA
        else -> null
    }

    /**
     * Primeiro erro de [lancamento] diante dos cadastros da casa, ou `null` se ele pode ser salvo.
     * A conta é do fluxo de caixa, de qualquer tipo. A conta e a categoria arquivadas continuam
     * valendo, para o lançamento antigo que aponta para elas poder ser salvo de novo, e pelo mesmo
     * motivo vale a conta que saiu do fluxo de caixa, se o lançamento já estava nela.
     *
     * @param original o lançamento como está gravado, ou `null` num lançamento novo.
     * @param hoje o dia de hoje: o realizado manual não tem data depois dele.
     */
    fun validar(lancamento: Lancamento, base: Cadastros, original: Lancamento?, hoje: LocalDate): ErroLancamento? {
        if (original?.origem == Origem.IMPORT) {
            return when {
                lancamento.copy(categoria = original.categoria) != original -> ErroLancamento.IMPORTADO_IMUTAVEL
                !categoriaExiste(lancamento.categoria, base) -> ErroLancamento.CATEGORIA_INVALIDA
                else -> null
            }
        }
        val sinalCerto = when (lancamento.natureza) {
            Natureza.RECEITA -> lancamento.valorCentavos > 0
            Natureza.DESPESA -> lancamento.valorCentavos < 0
            else -> false
        }
        return when {
            lancamento.origem != Origem.MANUAL || lancamento.contraConta != null ||
                lancamento.natureza !in setOf(Natureza.RECEITA, Natureza.DESPESA) -> ErroLancamento.NATUREZA_INVALIDA
            lancamento.recorrencia != original?.recorrencia -> ErroLancamento.RECORRENCIA_IMUTAVEL
            else -> descricao(lancamento.descricao)
                ?: when {
                    !sinalCerto -> ErroLancamento.VALOR_INVALIDO
                    lancamento.status == StatusLancamento.REALIZADO && lancamento.data.isAfter(hoje) ->
                        ErroLancamento.REALIZADO_FUTURO
                    lancamento.conta != null && lancamento.conta != original?.conta &&
                        base.contas.none { it.id == lancamento.conta && it.fluxoDeCaixa } ->
                        ErroLancamento.CONTA_INVALIDA
                    !categoriaExiste(lancamento.categoria, base) -> ErroLancamento.CATEGORIA_INVALIDA
                    else -> null
                }
        }
    }

    private fun categoriaExiste(id: String?, base: Cadastros) = id == null || base.categorias.any { it.id == id }
}
