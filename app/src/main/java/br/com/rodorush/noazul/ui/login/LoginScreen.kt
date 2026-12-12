package br.com.rodorush.noazul.ui.login

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.auth.CredencialGoogleAndroid
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import org.koin.compose.viewmodel.koinViewModel

@Composable
fun LoginScreen(viewModel: LoginViewModel = koinViewModel()) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val credencial = remember(context) { CredencialGoogleAndroid(context) }
    LoginConteudo(estado = estado, onEntrar = { viewModel.entrar(credencial) })
}

@Composable
private fun LoginConteudo(estado: EstadoLogin, onEntrar: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .safeDrawingPadding()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(stringResource(R.string.app_name), style = MaterialTheme.typography.displaySmall)
        Text(stringResource(R.string.login_subtitulo), style = MaterialTheme.typography.bodyLarge)
        Spacer(Modifier.height(48.dp))

        if (estado == EstadoLogin.Entrando) {
            CircularProgressIndicator(Modifier.size(40.dp))
        } else {
            Button(onClick = onEntrar) { Text(stringResource(R.string.login_entrar)) }
        }

        if (estado is EstadoLogin.Falhou) {
            Spacer(Modifier.height(16.dp))
            Text(
                text = stringResource(
                    when (estado.motivo) {
                        MotivoFalha.SEM_CONTA_GOOGLE -> R.string.login_erro_sem_conta
                        MotivoFalha.ERRO -> R.string.login_erro_generico
                    }
                ),
                color = MaterialTheme.colorScheme.error,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun LoginConteudoPreview() {
    NoAzulTheme { LoginConteudo(EstadoLogin.Falhou(MotivoFalha.ERRO), onEntrar = {}) }
}
