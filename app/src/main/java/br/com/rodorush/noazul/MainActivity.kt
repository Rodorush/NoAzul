package br.com.rodorush.noazul

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.ui.SessaoViewModel
import br.com.rodorush.noazul.ui.cadastros.CadastrosRota
import br.com.rodorush.noazul.ui.caixadeentrada.CaixaDeEntradaRota
import br.com.rodorush.noazul.ui.coletor.ColetorSecaoRota
import br.com.rodorush.noazul.ui.comum.LocalToqueDuplo
import br.com.rodorush.noazul.ui.comum.ignorarToqueNoQueMudou
import br.com.rodorush.noazul.ui.home.HomeScreen
import br.com.rodorush.noazul.ui.lancamentos.LancamentosRota
import br.com.rodorush.noazul.ui.login.LoginScreen
import br.com.rodorush.noazul.ui.patrimonio.PatrimonioRota
import br.com.rodorush.noazul.ui.recorrencias.RecorrenciasRota
import br.com.rodorush.noazul.ui.relatorios.RelatoriosRota
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import org.koin.compose.viewmodel.koinViewModel

/** Telas do app depois do login. */
private enum class Tela { INICIO, CADASTROS, LANCAMENTOS, RECORRENCIAS, CAIXA_DE_ENTRADA, RELATORIOS, PATRIMONIO }

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            NoAzulTheme {
                Surface(Modifier.fillMaxSize()) { NoAzulNavegacao() }
            }
        }
    }
}

/**
 * O app inteiro: o login sem sessão e, com ela, as telas e a navegação entre elas. Fica fora da
 * Activity para a demonstração do build debug mostrar as mesmas telas com outros dados.
 */
@Composable
internal fun NoAzulNavegacao() {
    val sessao: SessaoViewModel = koinViewModel()
    val usuario by sessao.usuario.collectAsStateWithLifecycle()
    val atual = usuario
    if (atual == null) {
        LoginScreen()
    } else {
        // A troca de conta volta ao início.
        var tela by rememberSaveable(atual.uid) { mutableStateOf(Tela.INICIO) }
        // Os relatórios se abrem pelo início e pelo fluxo de caixa, e o voltar leva a quem os abriu.
        var antesDosRelatorios by rememberSaveable(atual.uid) { mutableStateOf(Tela.INICIO) }
        val toque = LocalToqueDuplo.current
        // A tela nova já está debaixo do dedo no segundo toque de um duplo.
        val ir = { nova: Tela ->
            toque.mudou()
            tela = nova
        }
        val abrirRelatorios = {
            antesDosRelatorios = tela
            ir(Tela.RELATORIOS)
        }
        Box(Modifier.fillMaxSize().ignorarToqueNoQueMudou()) {
            when (tela) {
                Tela.INICIO -> HomeScreen(
                    usuario = atual,
                    onSair = sessao::sair,
                    onCadastros = { ir(Tela.CADASTROS) },
                    onLancamentos = { ir(Tela.LANCAMENTOS) },
                    onRelatorios = abrirRelatorios,
                    onPatrimonio = { ir(Tela.PATRIMONIO) },
                ) { ColetorSecaoRota() }
                Tela.CADASTROS -> {
                    BackHandler { ir(Tela.INICIO) }
                    CadastrosRota(onVoltar = { ir(Tela.INICIO) })
                }
                Tela.LANCAMENTOS -> {
                    BackHandler { ir(Tela.INICIO) }
                    LancamentosRota(
                        onVoltar = { ir(Tela.INICIO) },
                        onRecorrencias = { ir(Tela.RECORRENCIAS) },
                        onRelatorios = abrirRelatorios,
                        onCaixaDeEntrada = { ir(Tela.CAIXA_DE_ENTRADA) },
                    )
                }
                Tela.RELATORIOS -> {
                    BackHandler { ir(antesDosRelatorios) }
                    RelatoriosRota(onVoltar = { ir(antesDosRelatorios) })
                }
                Tela.PATRIMONIO -> {
                    BackHandler { ir(Tela.INICIO) }
                    PatrimonioRota(onVoltar = { ir(Tela.INICIO) })
                }
                // As recorrências se abrem pelo fluxo de caixa, e o voltar leva a ele.
                Tela.RECORRENCIAS -> {
                    BackHandler { ir(Tela.LANCAMENTOS) }
                    RecorrenciasRota(onVoltar = { ir(Tela.LANCAMENTOS) })
                }
                // A caixa de entrada se abre pela faixa do fluxo de caixa, e o voltar leva a ele.
                Tela.CAIXA_DE_ENTRADA -> {
                    BackHandler { ir(Tela.LANCAMENTOS) }
                    CaixaDeEntradaRota(onVoltar = { ir(Tela.LANCAMENTOS) })
                }
            }
        }
    }
}
