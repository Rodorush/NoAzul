package br.com.rodorush.noazul.captura

/** Pacotes cujas notificações viram captura. Todo o resto é descartado sem gravar. */
object Allowlist {

    /**
     * Apps de banco e a Carteira do Google. Os nomes não foram conferidos na fonte: o build debug
     * loga o pacote de cada notificação descartada, e é por esse log que eles se confirmam.
     */
    val bancos: Set<String> = setOf(
        "com.nu.production",
        "br.com.intermedium",
        "com.mercadopago.wallet",
        "com.google.android.apps.walletnfcrel",
    )

    /** Pacote das notificações de `adb shell cmd notification post`, para o teste no aparelho. */
    const val SHELL = "com.android.shell"

    /** A allowlist do build: o debug soma o [SHELL], o release fica só com os [bancos]. */
    fun doBuild(debug: Boolean): Set<String> = if (debug) bancos + SHELL else bancos
}
