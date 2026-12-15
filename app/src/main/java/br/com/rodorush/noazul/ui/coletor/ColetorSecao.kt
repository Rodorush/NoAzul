package br.com.rodorush.noazul.ui.coletor

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.customlogs.Log
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.captura.ColetorService
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import org.koin.compose.viewmodel.koinViewModel

/** A seção do coletor ligada ao [ColetorViewModel], relida a cada volta à tela. */
@Composable
fun ColetorSecaoRota(viewModel: ColetorViewModel = koinViewModel()) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val context = LocalContext.current
    LifecycleResumeEffect(viewModel) {
        viewModel.atualizar()
        onPauseOrDispose { }
    }
    ColetorSecao(
        estado = estado,
        onAbrirAcesso = { abrirAjuste(context, AjustesColetor.acessoNotificacoes(context)) },
        onAbrirBateria = { abrirAjuste(context, AjustesColetor.bateria(context)) },
        onAbrirInfoApp = { abrirAjuste(context, AjustesColetor.infoApp(context)) },
    )
}

/**
 * O que falta liberar para o coletor gravar, com o atalho para cada ajuste do sistema.
 *
 * @param temConfiguracoesRestritas se o Android trava o acesso a notificações de app instalado fora
 * da loja, o que vale a partir do Android 13. Só então aparece a dica de liberar essa trava.
 */
@Composable
fun ColetorSecao(
    estado: EstadoColetor,
    onAbrirAcesso: () -> Unit,
    onAbrirBateria: () -> Unit,
    onAbrirInfoApp: () -> Unit,
    temConfiguracoesRestritas: Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU,
) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.coletor_titulo), style = MaterialTheme.typography.titleMedium)
            LinhaPermissao(
                rotulo = stringResource(R.string.coletor_acesso),
                liberado = estado.acessoNotificacoes,
                acao = stringResource(R.string.coletor_ativar),
                onClick = onAbrirAcesso,
            )
            if (!estado.acessoNotificacoes && temConfiguracoesRestritas) {
                Text(
                    text = stringResource(R.string.coletor_dica_restritas),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                TextButton(onClick = onAbrirInfoApp) { Text(stringResource(R.string.coletor_info_app)) }
            }
            LinhaPermissao(
                rotulo = stringResource(R.string.coletor_bateria),
                liberado = estado.bateriaSemRestricao,
                acao = stringResource(R.string.coletor_liberar),
                onClick = onAbrirBateria,
            )
            LinhaEstado(
                rotulo = stringResource(R.string.coletor_casa),
                estado = when (estado.casa) {
                    EstadoCasa.VERIFICANDO -> stringResource(R.string.coletor_casa_verificando)
                    EstadoCasa.ENCONTRADA -> stringResource(R.string.coletor_casa_encontrada)
                    EstadoCasa.NAO_ENCONTRADA -> stringResource(R.string.coletor_casa_nao_encontrada)
                },
                cor = when (estado.casa) {
                    EstadoCasa.VERIFICANDO -> MaterialTheme.colorScheme.onSurfaceVariant
                    EstadoCasa.ENCONTRADA -> MaterialTheme.colorScheme.primary
                    EstadoCasa.NAO_ENCONTRADA -> MaterialTheme.colorScheme.error
                },
            )
        }
    }
}

@Composable
private fun LinhaPermissao(rotulo: String, liberado: Boolean, acao: String, onClick: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        LinhaEstado(
            rotulo = rotulo,
            estado = stringResource(if (liberado) R.string.coletor_liberado else R.string.coletor_pendente),
            cor = if (liberado) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
            modifier = Modifier.weight(1f),
        )
        if (!liberado) FilledTonalButton(onClick = onClick) { Text(acao) }
    }
}

@Composable
private fun LinhaEstado(rotulo: String, estado: String, cor: Color, modifier: Modifier = Modifier) {
    Column(modifier) {
        Text(rotulo, style = MaterialTheme.typography.bodyLarge)
        Text(estado, style = MaterialTheme.typography.bodySmall, color = cor)
    }
}

/** Telas do sistema onde o usuário libera o coletor, da mais direta à mais genérica. */
private object AjustesColetor {

    fun acessoNotificacoes(context: Context): List<Intent> = buildList {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val componente = ComponentName(context, ColetorService::class.java).flattenToString()
            add(
                Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                    .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, componente),
            )
        }
        add(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }

    // O pedido direto exige a permissão que a Play restringe; o app é instalado por APK.
    @SuppressLint("BatteryLife")
    fun bateria(context: Context): List<Intent> = listOf(
        Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pacote(context)),
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
    )

    fun infoApp(context: Context): List<Intent> =
        listOf(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pacote(context)))

    private fun pacote(context: Context): Uri = Uri.fromParts("package", context.packageName, null)
}

/** Abre a primeira das [opcoes] que o aparelho tem. */
private fun abrirAjuste(context: Context, opcoes: List<Intent>) {
    for (intent in opcoes) {
        try {
            context.startActivity(intent)
            return
        } catch (_: ActivityNotFoundException) {
            // O fabricante pode não ter a tela; tenta a próxima.
        }
    }
    Log.w(TAG, "abrirAjuste: nenhuma tela abriu (${opcoes.firstOrNull()?.action})")
}

private const val TAG = "ColetorSecao"

@Preview(showBackground = true)
@Composable
private fun ColetorSecaoPreview() {
    NoAzulTheme {
        ColetorSecao(
            estado = EstadoColetor(acessoNotificacoes = false, bateriaSemRestricao = true, casa = EstadoCasa.NAO_ENCONTRADA),
            onAbrirAcesso = {},
            onAbrirBateria = {},
            onAbrirInfoApp = {},
        )
    }
}
