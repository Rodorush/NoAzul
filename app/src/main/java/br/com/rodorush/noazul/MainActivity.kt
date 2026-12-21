package br.com.rodorush.noazul

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.ui.SessaoViewModel
import br.com.rodorush.noazul.ui.caixadeentrada.CaixaDeEntradaRota
import br.com.rodorush.noazul.ui.cadastros.CadastrosRota
import br.com.rodorush.noazul.ui.coletor.ColetorSecaoRota
import br.com.rodorush.noazul.ui.home.HomeScreen
import br.com.rodorush.noazul.ui.lancamentos.LancamentosRota
import br.com.rodorush.noazul.ui.login.LoginScreen
import br.com.rodorush.noazul.ui.recorrencias.RecorrenciasRota
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import org.koin.compose.viewmodel.koinViewModel

/** Telas do app depois do login. */
private enum class Tela { INICIO, CADASTROS, LANCAMENTOS, RECORRENCIAS, CAIXA_DE_ENTRADA }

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
                        // A troca de conta volta ao início.
                        var tela by rememberSaveable(atual.uid) { mutableStateOf(Tela.INICIO) }
                        when (tela) {
                            Tela.INICIO -> HomeScreen(
                                usuario = atual,
                                onSair = sessao::sair,
                                onCadastros = { tela = Tela.CADASTROS },
                                onLancamentos = { tela = Tela.LANCAMENTOS },
                            ) { ColetorSecaoRota() }
                            Tela.CADASTROS -> {
                                BackHandler { tela = Tela.INICIO }
                                CadastrosRota(onVoltar = { tela = Tela.INICIO })
                            }
                            Tela.LANCAMENTOS -> {
                                BackHandler { tela = Tela.INICIO }
                                LancamentosRota(
                                    onVoltar = { tela = Tela.INICIO },
                                    onRecorrencias = { tela = Tela.RECORRENCIAS },
                                    onCaixaDeEntrada = { tela = Tela.CAIXA_DE_ENTRADA },
                                )
                            }
                            // As recorrências se abrem pelo fluxo de caixa, e o voltar leva a ele.
                            Tela.RECORRENCIAS -> {
                                BackHandler { tela = Tela.LANCAMENTOS }
                                RecorrenciasRota(onVoltar = { tela = Tela.LANCAMENTOS })
                            }
                            // A caixa de entrada se abre pela faixa do fluxo de caixa, e o voltar leva a ele.
                            Tela.CAIXA_DE_ENTRADA -> {
                                BackHandler { tela = Tela.LANCAMENTOS }
                                CaixaDeEntradaRota(onVoltar = { tela = Tela.LANCAMENTOS })
                            }
                        }
                    }
                }
            }
        }
    }
}
