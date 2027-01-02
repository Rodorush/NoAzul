package br.com.rodorush.noazul.ui.comum

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogProperties
import br.com.rodorush.noazul.R

/**
 * Escolha de um item por id, num menu que abre sob o botão.
 *
 * @param enabled `false` mostra o escolhido sem deixar trocar.
 * @param sugestao o que aparece entre o rótulo e o botão, como a categoria sugerida.
 */
@Composable
internal fun Seletor(
    rotulo: String,
    opcoes: List<Pair<String, String>>,
    escolhido: String?,
    enabled: Boolean = true,
    sugestao: @Composable () -> Unit = {},
    onEscolher: (String) -> Unit,
) {
    var aberto by remember { mutableStateOf(false) }
    Column {
        Rotulo(rotulo)
        sugestao()
        Box {
            OutlinedButton(onClick = { aberto = true }, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
                Text(opcoes.firstOrNull { it.first == escolhido }?.second ?: stringResource(R.string.comum_escolher))
            }
            DropdownMenu(expanded = aberto, onDismissRequest = { aberto = false }, modifier = Modifier.ignorarToqueNoQueMudou()) {
                opcoes.forEach { (id, nome) ->
                    DropdownMenuItem(text = { Text(nome) }, onClick = {
                        onEscolher(id)
                        aberto = false
                    })
                }
            }
        }
    }
}

/**
 * As propriedades do diálogo de formulário longo. Com o `Modifier.safeDrawingPadding()`, ele encolhe e fica acima do
 * teclado, que senão cobre a recusa, os botões e a lista de lugares.
 */
internal val AcimaDoTeclado = DialogProperties(decorFitsSystemWindows = false)

/**
 * O corpo do diálogo que grava: os [campos] rolam, e a [recusa] fica embaixo deles, logo acima dos botões e sempre à
 * vista, qualquer que seja a rolagem.
 *
 * @param recusa o que impediu a última gravação, ou `null`.
 * @param alturaToda ocupa a altura que houver, mesmo com poucos campos, para o diálogo não mudar de tamanho.
 * @param barra a dos avisos da tela, no diálogo que fica aberto depois do que eles contam: atrás dele, não se leem nem se
 * desfazem.
 */
@Composable
internal fun CorpoDoFormulario(
    recusa: String?,
    rolagem: ScrollState = rememberScrollState(),
    alturaToda: Boolean = false,
    barra: SnackbarHostState? = null,
    campos: @Composable ColumnScope.() -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(
            Modifier.weight(1f, fill = alturaToda).verticalScroll(rolagem),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            content = campos,
        )
        recusa?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        barra?.takeIf { it.currentSnackbarData != null }?.let { SnackbarHost(it) }
    }
}

@Composable
internal fun Rotulo(texto: String) {
    Text(texto, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

/** Mensagem no meio da tela, com o botão de tentar de novo. */
@Composable
internal fun Mensagem(texto: String, onTentarDeNovo: () -> Unit) {
    Column(
        Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(texto, textAlign = TextAlign.Center)
        Spacer(Modifier.height(16.dp))
        OutlinedButton(onClick = onTentarDeNovo) { Text(stringResource(R.string.comum_tentar_de_novo)) }
    }
}
