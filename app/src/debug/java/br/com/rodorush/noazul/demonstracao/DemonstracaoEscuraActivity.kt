package br.com.rodorush.noazul.demonstracao

import android.content.Context
import android.content.res.Configuration

/** A [DemonstracaoActivity] no tema escuro, para o aparelho que não deixa o adb trocar o tema do sistema. */
class DemonstracaoEscuraActivity : DemonstracaoActivity() {

    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(newBase)
        // Só o tema muda: o resto da configuração continua a do sistema.
        applyOverrideConfiguration(Configuration().apply { uiMode = Configuration.UI_MODE_NIGHT_YES })
    }
}
