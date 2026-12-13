package br.com.rodorush.noazul.captura

/** Pacotes cujas notificações viram captura. Todo o resto é descartado sem gravar. */
object Allowlist {

    /**
     * Apps de banco e a Carteira do Google. Os nomes não foram conferidos na fonte: o build debug
     * loga o pacote de cada notificação descartada, e é por esse log que eles se confirmam.
     */
    val bancos: Set<String> = setOf(
        "com.nu.production", // Nubank
        "br.com.intermedium", // Inter
        "com.mercadopago.wallet", // Mercado Pago
        "com.google.android.apps.walletnfcrel", // Carteira do Google
        "br.com.bb.android", // Banco do Brasil
        "com.bradesco", // Bradesco
        "com.itau", // Itaú
        "com.itaucard.activity", // Itaucard
        "br.com.xp.carteira", // XP
        "br.gov.caixa.tem", // Caixa Tem
        "com.picpay", // PicPay
        "com.paypal.android.p2pmobile", // PayPal
    )

    /** Pacote das notificações de `adb shell cmd notification post`, para o teste no aparelho. */
    const val SHELL = "com.android.shell"

    /** A allowlist do build: o debug soma o [SHELL], o release fica só com os [bancos]. */
    fun doBuild(debug: Boolean): Set<String> = if (debug) bancos + SHELL else bancos
}
