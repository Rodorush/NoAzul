package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.cadastro.Cadastros
import java.time.LocalDate

/** O que impede um lançamento de ser salvo. */
enum class ErroLancamento {
    DESCRICAO_VAZIA,
    DESCRICAO_LONGA,

    /** Valor zero, ou com o sinal contrário ao da natureza. A transferência aceita os dois sinais. */
    VALOR_INVALIDO,

    /** Realizado com data depois de hoje: o realizado é o que já está no banco. */
    REALIZADO_FUTURO,
    /** A conta não é do fluxo de caixa, ou falta na transferência, que sempre tem uma conta do fluxo. */
    CONTA_INVALIDA,

    /** Na transferência, a outra conta falta, não existe ou é a mesma da conta. */
    CONTRA_CONTA_INVALIDA,
    CATEGORIA_INVALIDA,

    /**
     * O app lança à mão receita, despesa e transferência, e só a transferência tem a contraConta. A
     * fatura, e só ela, tem o cartão: ela nasce das compras dele.
     */
    NATUREZA_INVALIDA,

    /** Na fatura, o cartão não é da casa, ou o id e a conta não são os da fatura dele. */
    CARTAO_INVALIDO,

    /** Só a data da fatura mudou, e falta dizer que a soma das compras é o valor do banco, que a grava. */
    FATURA_SEM_VALOR_DO_BANCO,

    /** No importado, o app muda só a categoria: o resto se corrige na planilha. */
    IMPORTADO_IMUTAVEL,

    /** No lançamento do push, só a categoria muda. */
    DO_PUSH_IMUTAVEL,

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
     * A transferência tem a conta, do lado do fluxo de caixa, e a contraConta, outra conta da casa,
     * de qualquer tipo, como [Transferencia] grava.
     *
     * A fatura gravada pelo app é a que o casal paga ou corrige com o valor do banco. Ela tem o cartão,
     * o id `fatura-{cartão}-AAAA-MM` do mês do vencimento e a conta de débito do cartão, ou a que ela já
     * tinha.
     *
     * @param original o lançamento como está gravado, ou `null` num lançamento novo.
     * @param hoje o dia de hoje: o realizado manual não tem data depois dele.
     */
    fun validar(lancamento: Lancamento, base: Cadastros, original: Lancamento?, hoje: LocalDate): ErroLancamento? {
        if (original?.origem == Origem.IMPORT || original?.origem == Origem.CAPTURA) {
            return when {
                lancamento.copy(categoria = original.categoria) != original ->
                    if (original.origem == Origem.IMPORT) ErroLancamento.IMPORTADO_IMUTAVEL else ErroLancamento.DO_PUSH_IMUTAVEL
                !categoriaExiste(lancamento.categoria, base) -> ErroLancamento.CATEGORIA_INVALIDA
                else -> null
            }
        }
        val transferencia = lancamento.natureza == Natureza.TRANSFERENCIA
        val fatura = lancamento.natureza == Natureza.FATURA
        val sinalCerto = when (lancamento.natureza) {
            Natureza.RECEITA -> lancamento.valorCentavos > 0
            Natureza.DESPESA, Natureza.FATURA -> lancamento.valorCentavos < 0
            Natureza.TRANSFERENCIA -> lancamento.valorCentavos != 0L
        }
        return when {
            lancamento.origem != Origem.MANUAL || fatura != (lancamento.cartao != null) ||
                (lancamento.contraConta != null && !transferencia) -> ErroLancamento.NATUREZA_INVALIDA
            lancamento.recorrencia != original?.recorrencia -> ErroLancamento.RECORRENCIA_IMUTAVEL
            fatura && !faturaDoCartao(lancamento, base, original) -> ErroLancamento.CARTAO_INVALIDO
            else -> descricao(lancamento.descricao)
                ?: when {
                    !sinalCerto -> ErroLancamento.VALOR_INVALIDO
                    lancamento.status == StatusLancamento.REALIZADO && lancamento.data.isAfter(hoje) ->
                        ErroLancamento.REALIZADO_FUTURO
                    transferencia && lancamento.conta == null -> ErroLancamento.CONTA_INVALIDA
                    lancamento.conta != null && lancamento.conta != original?.conta &&
                        base.contas.none { it.id == lancamento.conta && it.fluxoDeCaixa } ->
                        ErroLancamento.CONTA_INVALIDA
                    transferencia && !contraContaValida(lancamento, base) -> ErroLancamento.CONTRA_CONTA_INVALIDA
                    !categoriaExiste(lancamento.categoria, base) -> ErroLancamento.CATEGORIA_INVALIDA
                    else -> null
                }
        }
    }

    /**
     * O cartão da fatura é da casa, arquivado ou não, o id é o da fatura dele num mês e a conta é a de
     * débito do cartão, ou a que a fatura gravada já tinha.
     */
    private fun faturaDoCartao(l: Lancamento, base: Cadastros, original: Lancamento?): Boolean {
        val cartao = base.cartoes.firstOrNull { it.id == l.cartao } ?: return false
        val id = Regex("fatura-${Regex.escape(cartao.id)}-[0-9]{4}-(0[1-9]|1[0-2])")
        return l.id.matches(id) && (l.conta == cartao.contaDebito || (original != null && l.conta == original.conta))
    }

    /** A contraConta é outra conta da casa, de qualquer tipo, arquivada ou não. */
    private fun contraContaValida(l: Lancamento, base: Cadastros): Boolean {
        val contra = l.contraConta ?: return false
        return contra != l.conta && base.contas.any { it.id == contra }
    }

    private fun categoriaExiste(id: String?, base: Cadastros) = id == null || base.categorias.any { it.id == id }
}
