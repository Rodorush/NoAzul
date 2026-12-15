package br.com.rodorush.noazul.captura

import android.content.Context
import android.os.PowerManager
import androidx.core.app.NotificationManagerCompat

/** O que o coletor precisa que o usuário libere no aparelho. */
interface PermissoesColetor {

    /** O acesso a notificações está dado ao [ColetorService]. */
    fun acessoNotificacoes(): Boolean

    /** O app está fora da otimização de bateria, para o sistema não atrasar o envio. */
    fun bateriaSemRestricao(): Boolean
}

class PermissoesColetorAndroid(private val context: Context) : PermissoesColetor {

    override fun acessoNotificacoes(): Boolean =
        context.packageName in NotificationManagerCompat.getEnabledListenerPackages(context)

    override fun bateriaSemRestricao(): Boolean =
        context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName)
}
