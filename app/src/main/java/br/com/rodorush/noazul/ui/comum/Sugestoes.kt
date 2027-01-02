package br.com.rodorush.noazul.ui.comum

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.sugestao.LugarConhecido
import java.time.format.DateTimeFormatter
import java.util.Locale

internal val FORMATO_DIA: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM", Locale.forLanguageTag("pt-BR"))

/** A partir de quantas sugestões à vista aparece a [FaixaSugestoes]: com uma só, basta o botão dela. */
internal const val SUGESTOES_PARA_A_FAIXA = 2

/**
 * A categoria sugerida, "Transporte › Uber?", num botão que a aceita.
 *
 * @param enabled `false` enquanto o lançamento está a caminho do servidor.
 */
@Composable
internal fun BotaoSugestao(categoria: String, enabled: Boolean = true, onAceitar: () -> Unit) {
    val descricao = stringResource(R.string.sugestao_aceitar, categoria)
    Chip(stringResource(R.string.sugestao_categoria, categoria), Modifier.semantics { contentDescription = descricao }, enabled, onAceitar)
}

/**
 * O [previsto] em que o lançamento do aviso do banco pode dar baixa, "Dar baixa em Luz de 12/01?", num botão que a dá.
 *
 * @param enabled `false` enquanto a baixa espera o servidor.
 */
@Composable
internal fun BotaoBaixa(previsto: Lancamento, enabled: Boolean, onDarBaixa: () -> Unit) =
    Chip(stringResource(R.string.baixa_sugerida, previsto.descricao, previsto.data.format(FORMATO_DIA)), enabled = enabled, onClick = onDarBaixa)

/**
 * A compra [prevista] que a do aviso do banco pode confirmar, "É a prevista Anuidade de 12/01?", num botão que a confirma.
 *
 * @param enabled `false` enquanto a confirmação espera o servidor.
 */
@Composable
internal fun BotaoPrevista(prevista: Compra, enabled: Boolean, onConfirmar: () -> Unit) =
    Chip(stringResource(R.string.prevista_sugerida, prevista.descricao, prevista.data.format(FORMATO_DIA)), enabled = enabled, onClick = onConfirmar)

@Composable
private fun Chip(texto: String, modifier: Modifier = Modifier, enabled: Boolean = true, onClick: () -> Unit) {
    val toque = LocalToqueDuplo.current
    SuggestionChip(
        onClick = {
            toque.mudou()
            onClick()
        },
        // A margem afasta da borda o texto que quebra em duas linhas, como nas compras da fatura.
        label = { Text(texto, Modifier.padding(vertical = 4.dp)) },
        modifier = modifier,
        enabled = enabled,
    )
}

/**
 * Quantas categorias sugeridas estão à vista. O toque abre a lista delas, para ver cada uma antes de aceitar.
 *
 * @param margem a de dentro da área que se toca.
 */
@Composable
internal fun FaixaSugestoes(quantas: Int, margem: PaddingValues = PaddingValues(), onVer: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onVer)
            .heightIn(min = 48.dp)
            .padding(margem),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            pluralStringResource(R.plurals.sugestao_faixa, quantas, quantas),
            Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.primary,
        )
        // Só o sinal de que a linha se toca.
        Icon(painterResource(R.drawable.ic_proximo), contentDescription = null, tint = MaterialTheme.colorScheme.primary)
    }
}

/**
 * O campo da descrição com os [lugares] já usados que a completam, logo abaixo. Quando a lista aparece, o
 * formulário rola até os dois ficarem à vista. Se não cabem, com o teclado aberto, vale o campo e o começo
 * da lista.
 *
 * @param rolagem a do formulário, que diz quanto cabe nele.
 */
@Composable
internal fun DescricaoComLugares(
    descricao: String,
    enabled: Boolean,
    lugares: List<LugarConhecido>,
    cadastros: Cadastros,
    rolagem: ScrollState,
    onEscolher: (LugarConhecido) -> Unit,
    onDescricao: (String) -> Unit,
) {
    val naTela = remember { BringIntoViewRequester() }
    var altura by remember { mutableIntStateOf(0) }
    LaunchedEffect(lugares.size, altura) {
        if (lugares.isNotEmpty()) naTela.bringIntoView(Rect(0f, 0f, 1f, minOf(altura, rolagem.viewportSize).toFloat()))
    }
    Column(
        Modifier.bringIntoViewRequester(naTela).onSizeChanged { altura = it.height },
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        CampoDescricao(descricao, enabled, onDescricao)
        if (lugares.isNotEmpty()) ListaDeLugares(lugares, cadastros, onEscolher)
    }
}

/** Os [lugares], uma linha para cada: o nome e, embaixo, tudo o que o toque preenche. */
@Composable
private fun ListaDeLugares(lugares: List<LugarConhecido>, cadastros: Cadastros, onEscolher: (LugarConhecido) -> Unit) {
    val contas = nomesDasContas(cadastros.contas)
    val cartoes = cadastros.cartoes.associate { it.id to it.nome }
    val categorias = nomesDasCategorias(cadastros.categorias)
    val toque = LocalToqueDuplo.current
    Surface(
        Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.small,
        color = MaterialTheme.colorScheme.surfaceContainerLowest,
    ) {
        Column {
            lugares.forEach { lugar ->
                val forma = if (lugar.para != null) {
                    stringResource(R.string.lancamentos_de_para, contas[lugar.conta].orEmpty(), contas[lugar.para].orEmpty())
                } else {
                    contas[lugar.conta] ?: cartoes[lugar.cartao]
                }
                val tipo = lugar.natureza?.let { textoNatureza(it) } ?: stringResource(R.string.lancamentos_cartao)
                val final = lugar.final?.let { stringResource(R.string.lancamentos_do_final, it) }
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clickable(role = Role.Button) {
                            toque.mudou()
                            onEscolher(lugar)
                        }
                        .heightIn(min = 48.dp)
                        .padding(horizontal = 12.dp, vertical = 4.dp),
                    verticalArrangement = Arrangement.Center,
                ) {
                    Text(lugar.nome, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        listOfNotNull(tipo, forma, final, categorias[lugar.categoria]).joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}
