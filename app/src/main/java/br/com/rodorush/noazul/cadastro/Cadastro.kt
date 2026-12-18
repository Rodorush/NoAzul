package br.com.rodorush.noazul.cadastro

/**
 * Item cadastrado na casa. Ninguém apaga um cadastro: ele é [arquivada], para o histórico não
 * perder a referência.
 *
 * @property id id do documento no Firestore. Vazio num cadastro novo, que ganha o id ao ser salvo.
 */
sealed interface Cadastro {
    val id: String
    val nome: String
    val arquivada: Boolean
}

/**
 * Pessoa da casa, titular de contas e cartões. Ela existe antes de ter conta no app.
 *
 * @property uid conta do app ligada à pessoa, ou `null` enquanto ela não entrou. Só o
 * `scripts/casa.mjs ligar` grava esse campo.
 */
data class Pessoa(
    override val id: String,
    override val nome: String,
    val uid: String? = null,
    override val arquivada: Boolean = false,
) : Cadastro

/** Tipo da conta, com o valor gravado no Firestore. Na tela, a conta caixa é "conta corrente". */
enum class TipoConta(val valor: String) {
    CAIXA("caixa"),
    INVESTIMENTO("investimento"),
    ;

    companion object {
        fun de(valor: String?): TipoConta? = entries.firstOrNull { it.valor == valor }
    }
}

/**
 * Conta da casa. O tipo não muda depois de criado.
 *
 * @property titular id da [Pessoa] dona da conta.
 * @property fluxoDeCaixa se o saldo da conta entra no fluxo de caixa. Não depende do tipo: a conta
 * corrente nasce no fluxo, e o investimento, fora dele, e a marca muda quando o casal quiser.
 */
data class Conta(
    override val id: String,
    override val nome: String,
    val tipo: TipoConta,
    val titular: String,
    override val arquivada: Boolean = false,
    val fluxoDeCaixa: Boolean = tipo == TipoConta.CAIXA,
) : Cadastro

/**
 * Cartão de crédito. A fatura fecha em [diaFechamento] e é debitada em [contaDebito] no
 * [diaVencimento]. Os dois dias vão de 1 a 31.
 *
 * @property titular id da [Pessoa] dona do cartão.
 * @property contaDebito id da [Conta] corrente, no fluxo de caixa, onde a fatura é debitada.
 */
data class Cartao(
    override val id: String,
    override val nome: String,
    val titular: String,
    val contaDebito: String,
    val diaFechamento: Int,
    val diaVencimento: Int,
    override val arquivada: Boolean = false,
) : Cadastro

/**
 * Categoria de lançamento, em dois níveis. O nível não muda depois de criado.
 *
 * @property mae id da categoria de primeiro nível, numa subcategoria. `null` numa categoria de
 * primeiro nível.
 */
data class Categoria(
    override val id: String,
    override val nome: String,
    val mae: String? = null,
    override val arquivada: Boolean = false,
) : Cadastro

/** Os cadastros da casa num mesmo instante, que é a base da validação. */
data class Cadastros(
    val pessoas: List<Pessoa> = emptyList(),
    val contas: List<Conta> = emptyList(),
    val cartoes: List<Cartao> = emptyList(),
    val categorias: List<Categoria> = emptyList(),
)
