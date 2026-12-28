package br.com.rodorush.noazul.demonstracao

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import br.com.rodorush.noazul.NoAzulNavegacao
import br.com.rodorush.noazul.di.appModule
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import java.time.LocalDate
import org.koin.compose.KoinIsolatedContext
import org.koin.dsl.koinApplication

/**
 * O app inteiro sobre a [CasaDeDemonstracao], para mostrar as telas sem o dado real do casal: as
 * capturas de tela do README saem daqui. Existe só no build debug, e só o adb a abre.
 *
 * As telas usam um Koin à parte, com os repositórios trocados pelos de demonstração. O Koin do app
 * não muda, e o coletor, no mesmo processo, continua gravando as capturas na casa real.
 */
open class DemonstracaoActivity : ComponentActivity() {

    private val koin by lazy {
        koinApplication { modules(appModule, moduloDeDemonstracao(CasaDeDemonstracao(LocalDate.now()))) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            KoinIsolatedContext(koin) {
                NoAzulTheme {
                    Surface(Modifier.fillMaxSize()) { NoAzulNavegacao() }
                }
            }
        }
    }
}
