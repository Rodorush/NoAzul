package br.com.rodorush.noazul.captura

/** Pacotes cujas notificações viram captura. Todo o resto é descartado sem gravar. */
object Allowlist {

    /**
     * Apps de banco e a Carteira do Google, pelo pacote, com o nome que a caixa de entrada mostra. O
     * pacote se confirma pela primeira captura real do app, e os já confirmados estão no
     * `docs/estado.md`. O build debug loga o pacote de cada notificação descartada.
     */
    val nomes: Map<String, String> = mapOf(
        "com.nu.production" to "Nubank",
        "br.com.intermedium" to "Inter",
        "com.mercadopago.wallet" to "Mercado Pago",
        "com.google.android.apps.walletnfcrel" to "Carteira do Google",
        "br.com.bb.android" to "Banco do Brasil",
        "com.bradesco" to "Bradesco",
        "com.itau" to "Itaú",
        "com.itaucard.activity" to "Itaucard",
        "br.com.xp.carteira" to "XP",
        "br.gov.caixa.tem" to "Caixa Tem",
        "com.picpay" to "PicPay",
        "com.paypal.android.p2pmobile" to "PayPal",
    )

    /** Os pacotes de [nomes]: só as notificações deles viram captura. */
    val bancos: Set<String> = nomes.keys

    /** Pacote das notificações de `adb shell cmd notification post`, para o teste no aparelho. */
    const val SHELL = "com.android.shell"

    /** A allowlist do build: o debug soma o [SHELL], o release fica só com os [bancos]. */
    fun doBuild(debug: Boolean): Set<String> = if (debug) bancos + SHELL else bancos
}
