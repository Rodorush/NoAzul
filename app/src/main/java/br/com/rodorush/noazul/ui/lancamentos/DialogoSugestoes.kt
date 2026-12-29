package br.com.rodorush.noazul.ui.lancamentos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.ui.comum.FORMATO_DIA
import br.com.rodorush.noazul.ui.comum.LocalToqueDuplo
import br.com.rodorush.noazul.ui.comum.ignorarToqueNoQueMudou
import br.com.rodorush.noazul.ui.comum.marcaDoPush
import br.com.rodorush.noazul.ui.theme.corDoValor
import java.time.LocalDate

/**
 * Uma categoria sugerida, com o que diz de qual lançamento ou compra ela é.
 *
 * @property id o do lançamento ou da compra.
 * @property categoria o id da sugerida.
 * @property nome o dela, "Transporte › Uber".
 * @property doBanco o texto do aviso do banco, quando a [descricao] é o nome que o casal deu ao lugar.
 */
internal data class SugestaoNaLista(
    val id: String,
    val dia: LocalDate,
    val descricao: String,
    val valorCentavos: Long,
    val categoria: String,
    val nome: String,
    val doBanco: String? = null,
)

/**
 * As categorias sugeridas, para ver do que se trata antes de aceitar. Todas abrem marcadas, e só as marcadas são
 * aceitas. A que chega com a janela aberta, ou que muda de categoria, vem desmarcada: ninguém a viu ainda.
 *
 * @param onAceitar recebe os ids das marcadas.
 */
@Composable
internal fun DialogoSugestoes(sugestoes: List<SugestaoNaLista>, onAceitar: (Set<String>) -> Unit, onFechar: () -> Unit) {
    // A categoria que estava à vista ao marcar, pelo id.
    var vistas by rememberSaveable { mutableStateOf(sugestoes.associate { it.id to it.categoria }) }
    val marcadas = sugestoes.filter { vistas[it.id] == it.categoria }
    val toque = LocalToqueDuplo.current

    AlertDialog(
        onDismissRequest = onFechar,
        modifier = Modifier.ignorarToqueNoQueMudou(),
        title = { Text(stringResource(R.string.sugestoes_titulo)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Text(
                    stringResource(if (sugestoes.isEmpty()) R.string.sugestoes_nenhuma else R.string.sugestoes_instrucao),
                    Modifier.padding(bottom = 8.dp),
                )
                sugestoes.forEach { sugestao ->
                    LinhaDaSugestao(sugestao, marcada = sugestao in marcadas) { marcar ->
                        vistas = if (marcar) vistas + (sugestao.id to sugestao.categoria) else vistas - sugestao.id
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    toque.mudou()
                    onAceitar(marcadas.mapTo(mutableSetOf()) { it.id })
                    onFechar()
                },
                enabled = marcadas.isNotEmpty(),
            ) { Text(stringResource(R.string.sugestoes_aceitar, marcadas.size)) }
        },
        dismissButton = {
            TextButton(onClick = onFechar) { Text(stringResource(R.string.lancamentos_cancelar)) }
        },
    )
}

/** O toque em qualquer ponto da linha marca ou desmarca. */
@Composable
private fun LinhaDaSugestao(sugestao: SugestaoNaLista, marcada: Boolean, onMarcar: (Boolean) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(value = marcada, role = Role.Checkbox, onValueChange = onMarcar)
            .heightIn(min = 56.dp)
            .padding(vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(checked = marcada, onCheckedChange = null)
        Column(Modifier.weight(1f)) {
            Text(sugestao.descricao, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
            Text(
                listOfNotNull(sugestao.dia.format(FORMATO_DIA), sugestao.doBanco?.let { marcaDoPush(it) }, sugestao.nome).joinToString(" · "),
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        Text(
            Dinheiro.formatar(sugestao.valorCentavos),
            style = MaterialTheme.typography.bodyMedium,
            color = corDoValor(sugestao.valorCentavos),
        )
    }
}
