package br.com.rodorush.noazul.cadastro

import br.com.rodorush.noazul.sugestao.comparavel

/** O que impede um cadastro de ser salvo. */
enum class ErroCadastro {
    NOME_VAZIO,
    NOME_LONGO,

    /** O nome completo da pessoa passa de [ValidacaoCadastro.NOME_COMPLETO_MAX]. */
    NOME_COMPLETO_LONGO,
    TITULAR_INVALIDO,
    CONTA_DEBITO_INVALIDA,

    /** A conta debita um cartão ativo e não pode sair do fluxo de caixa. */
    CONTA_DEBITA_CARTAO,
    DIA_INVALIDO,

    /** Um final sem 4 dígitos, ou mais de [ValidacaoCadastro.FINAIS_MAX] finais. */
    FINAIS_INVALIDOS,

    /** O final já é de outro cartão ativo do mesmo banco, e o aviso do push não saberia qual é. */
    FINAL_REPETIDO,
    MAE_INVALIDA,

    /**
     * A subconta não é um investimento, ou a mãe dela não é uma conta corrente. É também o erro de quem recebe o
     * cashback sem ser subconta.
     */
    SUBCONTA_INVALIDA,

    /** Outra subconta ativa da mesma mãe já recebe o cashback, e o aviso não saberia em qual cair. */
    CASHBACK_REPETIDO,

    /** O cheque especial não é maior que zero, ou a conta não é corrente. */
    CHEQUE_ESPECIAL_INVALIDO,

    /** O limite do cartão não é maior que zero. */
    LIMITE_INVALIDO,
    TIPO_IMUTAVEL,

    /** A categoria tem subcategorias, mesmo arquivadas, e dentro de outra viraria um terceiro nível. */
    TEM_SUBCATEGORIA,

    /**
     * Outra categoria ativa do mesmo nível já tem o nome, sem diferença de acento, maiúscula ou espaço, e o relatório
     * dividiria o gasto entre as duas.
     */
    NOME_REPETIDO,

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

    /** Tamanho máximo do nome completo da pessoa, em caracteres. */
    const val NOME_COMPLETO_MAX = 100

    const val DIA_MIN = 1
    const val DIA_MAX = 31

    /** Quantos finais um cartão tem no máximo, como na regra do Firestore. */
    const val FINAIS_MAX = 10

    private val FINAL = Regex("[0-9]{4}")

    /**
     * Os finais digitados, como `"0001, 5678"`, na ordem e sem repetir, ou `null` quando algum não
     * tem 4 dígitos. Vírgula, espaço e ponto e vírgula separam.
     */
    fun finais(texto: String): List<String>? {
        val partes = texto.split(',', ';', ' ').map(String::trim).filter(String::isNotEmpty).distinct()
        return partes.takeIf { lista -> lista.all { FINAL.matches(it) } }
    }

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
            is Pessoa -> ErroCadastro.NOME_COMPLETO_LONGO.takeIf { (cadastro.nomeCompleto?.length ?: 0) > NOME_COMPLETO_MAX }
            is Conta -> conta(cadastro, base)
            is Cartao -> cartao(cadastro, base)
            is Categoria -> categoria(cadastro, base)
        }

    private fun conta(conta: Conta, base: Cadastros): ErroCadastro? {
        val anterior = base.contas.firstOrNull { it.id == conta.id }
        return when {
            !titularExiste(conta.titular, base) -> ErroCadastro.TITULAR_INVALIDO
            anterior != null && anterior.tipo != conta.tipo -> ErroCadastro.TIPO_IMUTAVEL
            (conta.mae != null || conta.recebeCashback) && !subcontaValida(conta, base) -> ErroCadastro.SUBCONTA_INVALIDA
            conta.recebeCashback && !conta.arquivada && base.contas.any { outra ->
                outra.id != conta.id && !outra.arquivada && outra.recebeCashback && outra.mae == conta.mae
            } -> ErroCadastro.CASHBACK_REPETIDO
            conta.chequeEspecialCentavos != null && (conta.chequeEspecialCentavos <= 0 || conta.tipo != TipoConta.CAIXA) ->
                ErroCadastro.CHEQUE_ESPECIAL_INVALIDO
            !conta.fluxoDeCaixa && base.cartoes.any { !it.arquivada && it.contaDebito == conta.id } ->
                ErroCadastro.CONTA_DEBITA_CARTAO
            else -> null
        }
    }

    /** O tipo não muda, e assim a subconta nunca é mãe de outra. */
    private fun subcontaValida(conta: Conta, base: Cadastros) =
        conta.tipo == TipoConta.INVESTIMENTO && base.contas.any { it.id == conta.mae && it.tipo == TipoConta.CAIXA }

    private fun cartao(cartao: Cartao, base: Cadastros): ErroCadastro? = when {
        !titularExiste(cartao.titular, base) -> ErroCadastro.TITULAR_INVALIDO
        base.contas.none { it.id == cartao.contaDebito && it.tipo == TipoConta.CAIXA && it.fluxoDeCaixa } ->
            ErroCadastro.CONTA_DEBITO_INVALIDA
        cartao.diaFechamento !in DIA_MIN..DIA_MAX || cartao.diaVencimento !in DIA_MIN..DIA_MAX ->
            ErroCadastro.DIA_INVALIDO
        cartao.finais.size > FINAIS_MAX || cartao.finais.any { !FINAL.matches(it) } ||
            cartao.finais.distinct().size != cartao.finais.size -> ErroCadastro.FINAIS_INVALIDOS
        !cartao.arquivada && cartao.finais.isNotEmpty() && base.cartoes.any { outro ->
            outro.id != cartao.id && !outro.arquivada && outro.banco == cartao.banco && outro.finais.any { it in cartao.finais }
        } -> ErroCadastro.FINAL_REPETIDO
        cartao.limiteCentavos != null && cartao.limiteCentavos <= 0 -> ErroCadastro.LIMITE_INVALIDO
        else -> null
    }

    private fun categoria(categoria: Categoria, base: Cadastros): ErroCadastro? {
        val mae = base.categorias.firstOrNull { it.id == categoria.mae }
        return when {
            categoria.mae != null && (mae == null || mae.mae != null || mae.id == categoria.id) -> ErroCadastro.MAE_INVALIDA
            // Só o app e a página conferem estas duas: a regra do Firestore não consulta as outras categorias.
            categoria.mae != null && base.categorias.any { it.mae == categoria.id } -> ErroCadastro.TEM_SUBCATEGORIA
            !categoria.arquivada && nomeRepetido(categoria, base) -> ErroCadastro.NOME_REPETIDO
            else -> null
        }
    }

    private fun nomeRepetido(categoria: Categoria, base: Cadastros): Boolean {
        val nome = comparavel(categoria.nome)
        return base.categorias.any { outra ->
            outra.id != categoria.id && !outra.arquivada && outra.mae == categoria.mae && comparavel(outra.nome) == nome
        }
    }

    private fun titularExiste(titular: String, base: Cadastros) = base.pessoas.any { it.id == titular }
}
