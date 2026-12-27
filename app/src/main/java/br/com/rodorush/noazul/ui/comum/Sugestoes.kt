package br.com.rodorush.noazul.ui.comum

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.R

/** A partir de quantas sugestões à vista aparece a [FaixaSugestoes]: com uma só, basta o botão dela. */
internal const val SUGESTOES_PARA_ACEITAR_TODAS = 2

/** A categoria sugerida, "Transporte › Uber?", num botão que a aceita. */
@Composable
internal fun BotaoSugestao(categoria: String, onAceitar: () -> Unit) {
    val descricao = stringResource(R.string.sugestao_aceitar, categoria)
    SuggestionChip(
        onClick = onAceitar,
        // A margem afasta da borda o nome que quebra em duas linhas, como nas compras da fatura.
        label = { Text(stringResource(R.string.sugestao_categoria, categoria), Modifier.padding(vertical = 4.dp)) },
        modifier = Modifier.semantics { contentDescription = descricao },
    )
}

/** Quantas categorias sugeridas estão à vista, com o botão que aceita todas de uma vez. */
@Composable
internal fun FaixaSugestoes(quantas: Int, modifier: Modifier = Modifier, onAceitarTodas: () -> Unit) {
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(
            pluralStringResource(R.plurals.sugestao_faixa, quantas, quantas),
            Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.primary,
        )
        TextButton(onClick = onAceitarTodas) { Text(stringResource(R.string.sugestao_aceitar_todas)) }
    }
}
