package br.com.rodorush.noazul.cadastro

import br.com.rodorush.noazul.sugestao.NomesDosLugares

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
 * @property nomeCompleto o nome como os bancos escrevem nos avisos, ou `null` quando não foi dito. É por
 * ele que a Cloud Function reconhece o Pix entre contas da casa.
 */
data class Pessoa(
    override val id: String,
    override val nome: String,
    val uid: String? = null,
    override val arquivada: Boolean = false,
    val nomeCompleto: String? = null,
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
 * Banco de uma conta ou de um cartão, com o id gravado no Firestore. É por ele que a Cloud Function
 * acha a conta ou o cartão do aviso do push: os ids têm de bater com os de `functions/src/bancos.ts`.
 * Há um por banco da [br.com.rodorush.noazul.captura.Allowlist], e o Itaucard é o [ITAU].
 *
 * @property fechaEmDiaUtil se a fatura dos cartões dele só fecha em dia útil: o dia do fechamento que cai em fim de
 * semana ou feriado passa para o dia útil mais perto. Só para o banco em que isso foi visto nas faturas. Nos outros,
 * ela fecha no dia do cartão, seja qual for.
 */
enum class Banco(val valor: String, val nome: String, val fechaEmDiaUtil: Boolean = false) {
    NUBANK("nubank", "Nubank"),
    INTER("inter", "Inter", fechaEmDiaUtil = true),
    MERCADO_PAGO("mercadopago", "Mercado Pago"),
    BRADESCO("bradesco", "Bradesco"),
    BANCO_DO_BRASIL("bb", "Banco do Brasil"),
    ITAU("itau", "Itaú"),
    XP("xp", "XP"),
    CAIXA("caixa", "Caixa"),
    PICPAY("picpay", "PicPay"),
    PAYPAL("paypal", "PayPal"),
    ;

    companion object {
        fun de(valor: String?): Banco? = entries.firstOrNull { it.valor == valor }
    }
}

/**
 * Conta da casa. O tipo não muda depois de criado.
 *
 * @property titular id da [Pessoa] dona da conta.
 * @property fluxoDeCaixa se o saldo da conta entra no fluxo de caixa. Não depende do tipo: a conta
 * corrente nasce no fluxo, e o investimento, fora dele, e a marca muda quando o casal quiser.
 * @property banco onde a conta fica, ou `null` quando não foi dito. Sem ele, o aviso do push não acha
 * a conta. A conta corrente sem banco é a do dinheiro em espécie, e é nela que a Cloud Function põe o
 * saque.
 * @property mae id da conta corrente de que esta é subconta, como a caixinha dentro da conta do banco, ou `null`.
 * Só o investimento é subconta. O saldo e a marca do fluxo de caixa continuam os dela, à parte dos da mãe.
 * @property recebeCashback se é nesta subconta que cai o cashback que o banco da mãe avisa. No máximo uma por mãe. Sem
 * nenhuma, o cashback cai na conta corrente.
 * @property chequeEspecialCentavos até quanto o banco cobre a conta corrente negativa, maior que zero, ou `null` sem ele.
 * É crédito, e não dinheiro da casa: nunca entra no saldo.
 */
data class Conta(
    override val id: String,
    override val nome: String,
    val tipo: TipoConta,
    val titular: String,
    override val arquivada: Boolean = false,
    val fluxoDeCaixa: Boolean = tipo == TipoConta.CAIXA,
    val banco: Banco? = null,
    val mae: String? = null,
    val recebeCashback: Boolean = false,
    val chequeEspecialCentavos: Long? = null,
) : Cadastro

/**
 * Cartão de crédito. A fatura fecha em [diaFechamento] e é debitada em [contaDebito] no
 * [diaVencimento]. Os dois dias vão de 1 a 31. Fora de dia útil, o débito passa para o dia útil
 * seguinte, e o fechamento muda de dia só no banco com [Banco.fechaEmDiaUtil].
 *
 * @property titular id da [Pessoa] dona do cartão.
 * @property contaDebito id da [Conta] corrente, no fluxo de caixa, onde a fatura é debitada.
 * @property banco o emissor do cartão, ou `null` quando não foi dito.
 * @property finais os 4 últimos dígitos de cada cartão da mesma fatura, como o físico e o virtual. O
 * aviso do push que traz o final cai no cartão do mesmo banco que tem esse final.
 * @property limiteCentavos o limite de crédito dado pelo banco, maior que zero, ou `null` quando não foi dito.
 */
data class Cartao(
    override val id: String,
    override val nome: String,
    val titular: String,
    val contaDebito: String,
    val diaFechamento: Int,
    val diaVencimento: Int,
    override val arquivada: Boolean = false,
    val banco: Banco? = null,
    val finais: List<String> = emptyList(),
    val limiteCentavos: Long? = null,
) : Cadastro

/**
 * Categoria de lançamento, em dois níveis.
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

/**
 * Os cadastros da casa num mesmo instante, que é a base da validação.
 *
 * @property nomes os nomes que o casal deu aos lugares que vêm do push.
 */
data class Cadastros(
    val pessoas: List<Pessoa> = emptyList(),
    val contas: List<Conta> = emptyList(),
    val cartoes: List<Cartao> = emptyList(),
    val categorias: List<Categoria> = emptyList(),
    val nomes: NomesDosLugares = NomesDosLugares(),
)
