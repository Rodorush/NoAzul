package br.com.rodorush.noazul.cadastro

/** O que impede um cadastro de ser salvo. */
enum class ErroCadastro {
    NOME_VAZIO,
    NOME_LONGO,
    TITULAR_INVALIDO,
    CONTA_DEBITO_INVALIDA,

    /** A conta debita um cartão ativo e não pode sair do fluxo de caixa. */
    CONTA_DEBITA_CARTAO,
    DIA_INVALIDO,
    MAE_INVALIDA,
    TIPO_IMUTAVEL,
    NIVEL_IMUTAVEL,

    /** Os cadastros da casa ainda não foram lidos. */
    INDISPONIVEL,
}

/**
 * As mesmas regras de `firestore.rules` para os cadastros, para o erro aparecer no formulário em
 * vez de o servidor recusar a gravação depois.
 */
object ValidacaoCadastro {

    /** Tamanho máximo do nome, em caracteres. */
    const val NOME_MAX = 60

    const val DIA_MIN = 1
    const val DIA_MAX = 31

    /** Erro do nome, que já chega sem espaço nas pontas, ou `null` se ele vale. */
    fun nome(nome: String): ErroCadastro? = when {
        nome.isBlank() -> ErroCadastro.NOME_VAZIO
        nome.length > NOME_MAX -> ErroCadastro.NOME_LONGO
        else -> null
    }

    /**
     * Primeiro erro de [cadastro] diante dos outros cadastros da casa, ou `null` se ele pode ser
     * salvo. Um cadastro cujo id já está em [base] é uma alteração do que está lá.
     */
    fun validar(cadastro: Cadastro, base: Cadastros): ErroCadastro? =
        nome(cadastro.nome) ?: when (cadastro) {
            is Pessoa -> null
            is Conta -> conta(cadastro, base)
            is Cartao -> cartao(cadastro, base)
            is Categoria -> categoria(cadastro, base)
        }

    private fun conta(conta: Conta, base: Cadastros): ErroCadastro? {
        val anterior = base.contas.firstOrNull { it.id == conta.id }
        return when {
            !titularExiste(conta.titular, base) -> ErroCadastro.TITULAR_INVALIDO
            anterior != null && anterior.tipo != conta.tipo -> ErroCadastro.TIPO_IMUTAVEL
            !conta.fluxoDeCaixa && base.cartoes.any { !it.arquivada && it.contaDebito == conta.id } ->
                ErroCadastro.CONTA_DEBITA_CARTAO
            else -> null
        }
    }

    private fun cartao(cartao: Cartao, base: Cadastros): ErroCadastro? = when {
        !titularExiste(cartao.titular, base) -> ErroCadastro.TITULAR_INVALIDO
        base.contas.none { it.id == cartao.contaDebito && it.tipo == TipoConta.CAIXA && it.fluxoDeCaixa } ->
            ErroCadastro.CONTA_DEBITO_INVALIDA
        cartao.diaFechamento !in DIA_MIN..DIA_MAX || cartao.diaVencimento !in DIA_MIN..DIA_MAX ->
            ErroCadastro.DIA_INVALIDO
        else -> null
    }

    private fun categoria(categoria: Categoria, base: Cadastros): ErroCadastro? {
        val anterior = base.categorias.firstOrNull { it.id == categoria.id }
        val mae = categoria.mae?.let { id -> base.categorias.firstOrNull { it.id == id } }
        return when {
            anterior != null && (anterior.mae == null) != (categoria.mae == null) -> ErroCadastro.NIVEL_IMUTAVEL
            categoria.mae != null && (mae == null || mae.mae != null || mae.id == categoria.id) ->
                ErroCadastro.MAE_INVALIDA
            else -> null
        }
    }

    private fun titularExiste(titular: String, base: Cadastros) = base.pessoas.any { it.id == titular }
}
