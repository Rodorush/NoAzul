package br.com.rodorush.noazul

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.ui.SessaoViewModel
import br.com.rodorush.noazul.ui.coletor.ColetorSecaoRota
import br.com.rodorush.noazul.ui.home.HomeScreen
import br.com.rodorush.noazul.ui.login.LoginScreen
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import org.koin.compose.viewmodel.koinViewModel

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            NoAzulTheme {
                Surface(Modifier.fillMaxSize()) {
                    val sessao: SessaoViewModel = koinViewModel()
                    val usuario by sessao.usuario.collectAsStateWithLifecycle()
                    val atual = usuario
                    if (atual == null) {
                        LoginScreen()
                    } else {
                        HomeScreen(usuario = atual, onSair = sessao::sair) { ColetorSecaoRota() }
                    }
                }
            }
        }
    }
}
