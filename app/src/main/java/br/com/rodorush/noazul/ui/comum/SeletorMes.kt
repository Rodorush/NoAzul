package br.com.rodorush.noazul.ui.comum

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.R
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

/** "março de 2027". */
internal val FORMATO_MES: DateTimeFormatter = DateTimeFormatter.ofPattern("LLLL 'de' yyyy", Locale.forLanguageTag("pt-BR"))

private val FORMATO_MES_CURTO: DateTimeFormatter = DateTimeFormatter.ofPattern("LLL", Locale.forLanguageTag("pt-BR"))

/** "dez". */
internal fun mesCurto(mes: YearMonth): String = mes.format(FORMATO_MES_CURTO).removeSuffix(".")

/** O mês à vista, entre as setas que levam ao anterior e ao seguinte. */
@Composable
internal fun SeletorMes(mes: YearMonth, onMesAnterior: () -> Unit, onProximoMes: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onMesAnterior) {
            Icon(painterResource(R.drawable.ic_anterior), stringResource(R.string.lancamentos_mes_anterior))
        }
        Text(
            mes.format(FORMATO_MES),
            Modifier.weight(1f),
            style = MaterialTheme.typography.titleMedium,
            textAlign = TextAlign.Center,
        )
        IconButton(onClick = onProximoMes) {
            Icon(painterResource(R.drawable.ic_proximo), stringResource(R.string.lancamentos_proximo_mes))
        }
    }
}
