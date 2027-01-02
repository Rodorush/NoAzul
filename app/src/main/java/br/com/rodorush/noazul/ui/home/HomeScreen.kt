package br.com.rodorush.noazul.ui.home

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.BuildConfig
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.ui.coletor.ColetorSecao
import br.com.rodorush.noazul.ui.coletor.EstadoCasa
import br.com.rodorush.noazul.ui.coletor.EstadoColetor
import br.com.rodorush.noazul.ui.theme.NoAzulTheme

/**
 * Tela inicial depois do login: o estado do coletor e o caminho para o fluxo de caixa, os relatórios, o patrimônio e
 * os cadastros.
 *
 * @param coletor a seção do coletor de notificações, separada para o preview não depender do Koin.
 */
@Composable
fun HomeScreen(
    usuario: Usuario,
    onSair: () -> Unit,
    onCadastros: () -> Unit,
    onLancamentos: () -> Unit,
    onRelatorios: () -> Unit,
    onPatrimonio: () -> Unit,
    coletor: @Composable () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .safeDrawingPadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(24.dp))
        Text(
            text = usuario.nome?.let { stringResource(R.string.home_conectado_como, it) }
                ?: stringResource(R.string.home_conectado),
            style = MaterialTheme.typography.titleLarge,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(16.dp))
        FilledTonalButton(onClick = onLancamentos) { Text(stringResource(R.string.home_lancamentos)) }
        Spacer(Modifier.height(8.dp))
        FilledTonalButton(onClick = onRelatorios) { Text(stringResource(R.string.home_relatorios)) }
        Spacer(Modifier.height(8.dp))
        FilledTonalButton(onClick = onPatrimonio) { Text(stringResource(R.string.home_patrimonio)) }
        Spacer(Modifier.height(8.dp))
        FilledTonalButton(onClick = onCadastros) { Text(stringResource(R.string.home_cadastros)) }
        Spacer(Modifier.height(24.dp))
        coletor()
        Spacer(Modifier.height(32.dp))
        OutlinedButton(onClick = onSair) { Text(stringResource(R.string.home_sair)) }
        Spacer(Modifier.height(16.dp))
        Text(
            stringResource(R.string.home_versao, BuildConfig.VERSION_NAME),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Preview(showBackground = true)
@Composable
private fun HomeScreenPreview() {
    NoAzulTheme {
        HomeScreen(
            Usuario(uid = "uid", nome = "Fulano"),
            onSair = {},
            onCadastros = {},
            onLancamentos = {},
            onRelatorios = {},
            onPatrimonio = {},
        ) {
            ColetorSecao(
                estado = EstadoColetor(acessoNotificacoes = true, bateriaSemRestricao = false, casa = EstadoCasa.ENCONTRADA),
                onAbrirAcesso = {},
                onAbrirBateria = {},
                onAbrirInfoApp = {},
            )
        }
    }
}
