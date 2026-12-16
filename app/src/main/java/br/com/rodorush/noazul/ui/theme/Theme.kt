package br.com.rodorush.noazul.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext

private val Azul = Color(0xFF1565C0)
private val AzulClaro = Color(0xFF9CC2FF)

private val Claro = lightColorScheme(primary = Azul)
private val Escuro = darkColorScheme(primary = AzulClaro)

/** Material 3 com as cores do sistema no Android 12 ou mais novo, e o azul do app antes disso. */
@Composable
fun NoAzulTheme(content: @Composable () -> Unit) {
    val escuro = isSystemInDarkTheme()
    val cores = when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            val context = LocalContext.current
            if (escuro) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        escuro -> Escuro
        else -> Claro
    }
    MaterialTheme(colorScheme = cores, content = content)
}

private val AmareloClaro = Color(0xFFFFF0B3)
private val AmareloEscuro = Color(0xFF4D3F00)

/** Fundo do lançamento previsto, o amarelo da célula prevista da planilha, nos dois temas. */
@Composable
fun corDoPrevisto(): Color = if (isSystemInDarkTheme()) AmareloEscuro else AmareloClaro
