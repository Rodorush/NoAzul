package br.com.rodorush.noazul.lancamento

import java.time.LocalDate

/** Status do lançamento, com o valor gravado no Firestore. */
enum class StatusLancamento(val valor: String) {
    /** Ainda vai acontecer: na planilha, a célula amarela. */
    PREVISTO("previsto"),

    /** Já está no saldo do banco. */
    REALIZADO("realizado"),
    ;

    companion object {
        fun de(valor: String?): StatusLancamento? = entries.firstOrNull { it.valor == valor }
    }
}

/**
 * Natureza do lançamento, com o valor gravado no Firestore. O sinal do valor segue a natureza:
 * receita é positiva, e despesa e fatura são negativas.
 */
enum class Natureza(val valor: String) {
    RECEITA("receita"),
    DESPESA("despesa"),

    /** A fatura do cartão, que é a linha do fluxo de caixa. As compras não entram uma a uma. */
    FATURA("fatura"),

    /** Dinheiro entre contas próprias, como o aporte e o resgate. Não é receita nem despesa. */
    TRANSFERENCIA("transferencia"),
    ;

    companion object {
        fun de(valor: String?): Natureza? = entries.firstOrNull { it.valor == valor }
    }
}

/** De onde o lançamento veio, com o valor gravado no Firestore. */
enum class Origem(val valor: String) {
    /** Lançado no app, à mão ou pela recorrência. */
    MANUAL("manual"),

    /**
     * Veio da planilha de referência pelo `scripts/planilha.mjs`. Espelha a planilha: o app muda
     * nele só a categoria.
     */
    IMPORT("import"),

    /**
     * Veio do aviso do banco: a Cloud Function o grava a partir da captura. Valor, data e descrição
     * vêm do banco: o app muda nele só a categoria, e o apaga.
     */
    CAPTURA("captura"),
    ;

    companion object {
        fun de(valor: String?): Origem? = entries.firstOrNull { it.valor == valor }
    }
}

/**
 * Linha do fluxo de caixa da casa.
 *
 * @property id id do documento no Firestore. Vazio num lançamento novo, que ganha o id ao ser salvo.
 * @property data dia em que o dinheiro entra ou sai, sem hora.
 * @property valorCentavos valor com o sinal do lado do caixa: positivo entra, negativo sai.
 * @property conta id da conta caixa, ou `null` quando o lançamento conta no caixa como um todo, como
 * na planilha.
 * @property categoria id da categoria ou da subcategoria, ou `null` para "sem categoria".
 * @property contraConta id da outra conta própria, só na [Natureza.TRANSFERENCIA].
 * @property recorrencia id da recorrência que gerou o lançamento, ou `null` no que não veio de uma. O
 * vínculo nasce com o lançamento e não muda, nem quando ele é editado ou realizado.
 * @property cartao id do cartão, só na [Natureza.FATURA] que nasce das compras dele. A fatura importada
 * vem sem cartão.
 * @property captura id da captura de onde o lançamento veio, só na [Origem.CAPTURA]. O id do documento
 * é `cap-{captura}`, o mesmo do lançamento manual que resolve a captura na caixa de entrada.
 * @property valorConfirmado se o casal disse que o valor do previsto não muda mais. No realizado e na
 * [Natureza.FATURA] é sempre `false` ([podeMudar]).
 */
data class Lancamento(
    val id: String,
    val data: LocalDate,
    val descricao: String,
    val valorCentavos: Long,
    val status: StatusLancamento,
    val natureza: Natureza,
    val origem: Origem = Origem.MANUAL,
    val conta: String? = null,
    val categoria: String? = null,
    val contraConta: String? = null,
    val recorrencia: String? = null,
    val cartao: String? = null,
    val captura: String? = null,
    val valorConfirmado: Boolean = false,
)
