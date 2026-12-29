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

private val Azul = Color(0xFF1560B8)
private val AzulClaro = Color(0xFF9CC2FF)
private val Verde = Color(0xFF1B6E20)
private val VerdeClaro = Color(0xFF81C784)
private val Vermelho = Color(0xFFBA1A1A)
private val VermelhoClaro = Color(0xFFFFB4AB)
private val Laranja = Color(0xFFA84300)
private val LaranjaClaro = Color(0xFFFFB74D)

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
private val ConfirmadoClaro = Color(0xFFD9E8FF)
private val ConfirmadoEscuro = Color(0xFF163661)

/**
 * O fundo do lançamento previsto: o amarelo da célula prevista da planilha no que ainda [podeMudar], e o azul no
 * confirmado. O realizado não tem fundo.
 */
@Composable
fun corDoPrevisto(podeMudar: Boolean): Color = when {
    podeMudar -> if (isSystemInDarkTheme()) AmareloEscuro else AmareloClaro
    else -> if (isSystemInDarkTheme()) ConfirmadoEscuro else ConfirmadoClaro
}

/**
 * A cor do valor de um lançamento: verde no que entra e vermelho no que sai. As cores do dinheiro são fixas,
 * porque as do Material seguem o papel de parede no Android 12 ou mais novo. Todas têm contraste de pelo menos
 * 4,5:1 na tela, no cartão, também no escolhido, no quadro do relatório e nos dois fundos do previsto ([corDoPrevisto]).
 */
@Composable
fun corDoValor(centavos: Long): Color = when {
    centavos > 0 -> if (isSystemInDarkTheme()) VerdeClaro else Verde
    centavos < 0 -> if (isSystemInDarkTheme()) VermelhoClaro else Vermelho
    // O zero fica na cor do texto em volta.
    else -> Color.Unspecified
}

/** A cor de um saldo: a do [corDoValor] no real, e azul no positivo e laranja no negativo da [projecao], fixas também. */
@Composable
fun corDoSaldo(centavos: Long, projecao: Boolean): Color = when {
    !projecao || centavos == 0L -> corDoValor(centavos)
    centavos > 0 -> if (isSystemInDarkTheme()) AzulClaro else Azul
    else -> if (isSystemInDarkTheme()) LaranjaClaro else Laranja
}
