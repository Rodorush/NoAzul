package br.com.rodorush.noazul.captura

import android.app.Notification
import android.content.ComponentName
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import br.com.rodorush.customlogs.Log
import br.com.rodorush.noazul.BuildConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.koin.android.ext.android.inject

/**
 * Recebe as notificações do aparelho, com o acesso dado pelo usuário nas configurações, e as
 * entrega ao [Coletor]. Só extrai o texto: quem decide e grava é o [Coletor].
 */
class ColetorService : NotificationListenerService() {

    private val coletor: Coletor by inject()
    private val escopo = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val notificacao = sbn.paraBruta()
        escopo.launch {
            val resultado = try {
                coletor.receber(notificacao)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "receber: falhou (${e::class.java.simpleName})")
                return@launch
            }
            // Nunca o texto. O pacote só no debug: é por ele que os nomes da allowlist se confirmam.
            if (BuildConfig.DEBUG) {
                Log.d(TAG, "${notificacao.pacote}: $resultado")
            } else if (resultado != ResultadoColeta.FORA_DA_ALLOWLIST) {
                Log.i(TAG, "notificação: $resultado")
            }
        }
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        Log.w(TAG, "desconectado, pedindo para religar")
        requestRebind(ComponentName(this, ColetorService::class.java))
    }

    override fun onDestroy() {
        escopo.cancel()
        super.onDestroy()
    }

    private fun StatusBarNotification.paraBruta(): NotificacaoBruta {
        val extras = notification.extras
        val titulo = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        val textoLongo = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
        val texto = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        // Estilo caixa de entrada: o EXTRA_TEXT é o resumo, e as linhas trazem o conteúdo.
        val linhas = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
            ?.joinToString("\n")
        val corpo = textoLongo?.takeIf { it.isNotBlank() }
            ?: listOfNotNull(texto, linhas).filter { it.isNotBlank() }.joinToString("\n")
        return NotificacaoBruta(
            chave = key,
            pacote = packageName,
            titulo = titulo,
            texto = corpo,
            canal = notification.channelId,
            postedAtMillis = postTime,
            quandoMillis = notification.`when`,
            resumoDeGrupo = notification.flags and Notification.FLAG_GROUP_SUMMARY != 0,
        )
    }

    private companion object {
        const val TAG = "ColetorService"
    }
}
