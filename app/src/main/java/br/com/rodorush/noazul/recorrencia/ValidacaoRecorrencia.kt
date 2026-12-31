package br.com.rodorush.noazul.recorrencia

import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento

/** O que impede uma recorrência de ser salva. */
enum class ErroRecorrencia {
    DESCRICAO_VAZIA,
    DESCRICAO_LONGA,

    /** Valor zero, ou com o sinal contrário ao da natureza. */
    VALOR_INVALIDO,

    /** A fatura não se repete, e só a transferência tem a outra conta. */
    NATUREZA_INVALIDA,

    /** O dia fora do intervalo da regra. */
    DIA_INVALIDO,

    /** A de semanas sem o começo, ou outra com ele. */
    INICIO_INVALIDO,

    /** A conta não é do fluxo de caixa, ou falta na transferência. */
    CONTA_INVALIDA,

    /** A outra conta da transferência falta, é a mesma ou não é da casa. */
    CONTRA_CONTA_INVALIDA,
    CATEGORIA_INVALIDA,

    /** As recorrências ou os cadastros da casa ainda não foram lidos. */
    INDISPONIVEL,
}

/**
 * As mesmas regras de `firestore.rules` para as recorrências, para o erro aparecer no formulário em
 * vez de o servidor recusar a gravação depois.
 */
object ValidacaoRecorrencia {

    /**
     * Primeiro erro de [recorrencia] diante dos cadastros da casa, ou `null` se ela pode ser salva. A
     * conta é do fluxo de caixa, de qualquer tipo, e a que já estava gravada continua valendo, como
     * no lançamento. A categoria arquivada continua valendo.
     *
     * @param original a recorrência como está gravada, ou `null` numa nova.
     */
    fun validar(recorrencia: Recorrencia, base: Cadastros, original: Recorrencia?): ErroRecorrencia? {
        val sinalCerto = when (recorrencia.natureza) {
            Natureza.RECEITA -> recorrencia.valorCentavos > 0
            Natureza.DESPESA -> recorrencia.valorCentavos < 0
            Natureza.TRANSFERENCIA -> recorrencia.valorCentavos != 0L
            Natureza.FATURA -> false
        }
        val daTransferencia = recorrencia.natureza == Natureza.TRANSFERENCIA
        return when {
            recorrencia.natureza == Natureza.FATURA -> ErroRecorrencia.NATUREZA_INVALIDA
            recorrencia.contraConta != null && !daTransferencia -> ErroRecorrencia.NATUREZA_INVALIDA
            else -> descricao(recorrencia.descricao)
                ?: when {
                    !sinalCerto -> ErroRecorrencia.VALOR_INVALIDO
                    recorrencia.dia !in 1..recorrencia.regra.diaMax -> ErroRecorrencia.DIA_INVALIDO
                    (recorrencia.regra == RegraDoDia.SEMANAS) != (recorrencia.inicio != null) -> ErroRecorrencia.INICIO_INVALIDO
                    daTransferencia && recorrencia.conta == null -> ErroRecorrencia.CONTA_INVALIDA
                    recorrencia.conta != null && recorrencia.conta != original?.conta &&
                        base.contas.none { it.id == recorrencia.conta && it.fluxoDeCaixa } -> ErroRecorrencia.CONTA_INVALIDA
                    daTransferencia && (recorrencia.contraConta == recorrencia.conta || base.contas.none { it.id == recorrencia.contraConta }) ->
                        ErroRecorrencia.CONTRA_CONTA_INVALIDA
                    recorrencia.categoria != null && base.categorias.none { it.id == recorrencia.categoria } ->
                        ErroRecorrencia.CATEGORIA_INVALIDA
                    else -> null
                }
        }
    }

    /** Erro da descrição, que já chega sem espaço nas pontas, ou `null` se ela vale: a mesma do lançamento. */
    private fun descricao(descricao: String): ErroRecorrencia? = when (ValidacaoLancamento.descricao(descricao)) {
        ErroLancamento.DESCRICAO_VAZIA -> ErroRecorrencia.DESCRICAO_VAZIA
        ErroLancamento.DESCRICAO_LONGA -> ErroRecorrencia.DESCRICAO_LONGA
        else -> null
    }
}
