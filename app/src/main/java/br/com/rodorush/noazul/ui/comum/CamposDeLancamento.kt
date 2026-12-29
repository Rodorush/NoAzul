package br.com.rodorush.noazul.ui.comum

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

private val FORMATO_DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.forLanguageTag("pt-BR"))

// Campos do formulário do lançamento que o da recorrência também usa.

/** Nome de cada categoria por id. A subcategoria vem com a categoria: "Transporte › Uber". */
@Composable
internal fun nomesDasCategorias(categorias: List<Categoria>): Map<String, String> {
    val sub = stringResource(R.string.lancamentos_subcategoria)
    val desconhecido = stringResource(R.string.lancamentos_desconhecido)
    val porId = categorias.associateBy { it.id }
    return categorias.associate { c ->
        c.id to if (c.mae == null) c.nome else sub.format(porId[c.mae]?.nome ?: desconhecido, c.nome)
    }
}

/** Os cartões ativos da casa, mais o [atual] se ele foi arquivado. */
internal fun opcoesDeCartao(cartoes: List<Cartao>, atual: String?): List<Pair<String, String>> =
    cartoes.filter { it.id == atual || !it.arquivada }.map { it.id to it.nome }

/** As contas ativas do fluxo de caixa, de qualquer tipo, mais a [atual] se ela foi arquivada ou saiu do fluxo. */
internal fun opcoesDeConta(contas: List<Conta>, atual: String?): List<Pair<String, String>> {
    val nomes = nomesDasContas(contas)
    return contas.filter { it.id == atual || (it.fluxoDeCaixa && !it.arquivada) }.map { it.id to nomes.getValue(it.id) }
}

/**
 * As contas ativas da casa, de qualquer tipo, com ou sem a marca do fluxo de caixa, mais a [atual] se
 * foi arquivada: são as pontas de uma transferência. A conta sem a marca vem com "(fora do fluxo)".
 */
@Composable
internal fun opcoesDeTransferencia(contas: List<Conta>, atual: String?): List<Pair<String, String>> {
    val fora = stringResource(R.string.lancamentos_fora_do_fluxo)
    val nomes = nomesDasContas(contas)
    return contas
        .filter { it.id == atual || !it.arquivada }
        .map { it.id to nomes.getValue(it.id).let { nome -> if (it.fluxoDeCaixa) nome else fora.format(nome) } }
}

/** Cada categoria ativa seguida das subcategorias ativas dela, mais a [atual] se foi arquivada. */
@Composable
internal fun opcoesDeCategoria(categorias: List<Categoria>, atual: String?): List<Pair<String, String>> {
    val nomes = nomesDasCategorias(categorias)
    val visivel = { c: Categoria -> !c.arquivada || c.id == atual }
    val filhas = categorias.filter { it.mae != null }.groupBy { it.mae }
    return buildList {
        categorias.filter { it.mae == null }.forEach { mae ->
            if (visivel(mae)) add(mae.id to mae.nome)
            filhas[mae.id].orEmpty().filter(visivel).forEach { add(it.id to nomes.getValue(it.id)) }
        }
        val idsMaes = categorias.filter { it.mae == null }.map { it.id }.toSet()
        filhas.filterKeys { it !in idsMaes }.values.flatten().filter(visivel).forEach { add(it.id to nomes.getValue(it.id)) }
    }
}

/** Escolha única entre poucas [opcoes], em botões de rádio, que passam à linha de baixo quando não cabem. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun <T> Opcoes(
    rotulo: String,
    opcoes: List<T>,
    escolhida: T,
    texto: @Composable (T) -> String,
    enabled: Boolean = true,
    onEscolher: (T) -> Unit,
) {
    Column(Modifier.selectableGroup()) {
        Rotulo(rotulo)
        FlowRow {
            opcoes.forEach { opcao ->
                Row(
                    Modifier
                        .selectable(
                            selected = opcao == escolhida,
                            enabled = enabled,
                            role = Role.RadioButton,
                            onClick = { onEscolher(opcao) },
                        )
                        .padding(vertical = 4.dp, horizontal = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    RadioButton(selected = opcao == escolhida, onClick = null, enabled = enabled)
                    Text(texto(opcao), Modifier.padding(start = 4.dp, end = 8.dp))
                }
            }
        }
    }
}

/** A descrição do lançamento ou da recorrência, com o contador de caracteres. */
@Composable
internal fun CampoDescricao(descricao: String, enabled: Boolean = true, onDescricao: (String) -> Unit) {
    val tamanho = descricao.trim().length
    val longa = tamanho > ValidacaoLancamento.DESCRICAO_MAX
    OutlinedTextField(
        value = descricao,
        onValueChange = onDescricao,
        label = { Text(stringResource(R.string.lancamentos_descricao)) },
        singleLine = true,
        enabled = enabled,
        isError = longa,
        supportingText = {
            Text(
                if (longa) {
                    stringResource(R.string.lancamentos_erro_descricao_longa, ValidacaoLancamento.DESCRICAO_MAX)
                } else {
                    stringResource(R.string.lancamentos_contador, tamanho, ValidacaoLancamento.DESCRICAO_MAX)
                },
            )
        },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        modifier = Modifier.fillMaxWidth(),
    )
}

/** O dia do lançamento, num botão que abre o calendário. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CampoData(
    dia: LocalDate,
    enabled: Boolean = true,
    rotulo: String = stringResource(R.string.lancamentos_data),
    onDia: (LocalDate) -> Unit,
) {
    var escolhendo by rememberSaveable { mutableStateOf(false) }
    Column {
        Rotulo(rotulo)
        OutlinedButton(onClick = { escolhendo = true }, enabled = enabled, modifier = Modifier.fillMaxWidth()) {
            Text(dia.format(FORMATO_DATA))
        }
    }
    if (escolhendo) {
        // O DatePicker conta o dia em milissegundos UTC, à meia-noite.
        val estado = rememberDatePickerState(
            initialSelectedDateMillis = dia.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli(),
        )
        DatePickerDialog(
            onDismissRequest = { escolhendo = false },
            modifier = Modifier.ignorarToqueNoQueMudou(),
            confirmButton = {
                TextButton(onClick = {
                    estado.selectedDateMillis?.let { onDia(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate()) }
                    escolhendo = false
                }) { Text(stringResource(R.string.lancamentos_ok)) }
            },
            dismissButton = {
                TextButton(onClick = { escolhendo = false }) { Text(stringResource(R.string.lancamentos_cancelar)) }
            },
        ) {
            DatePicker(estado)
        }
    }
}

@Composable
internal fun textoNatureza(natureza: Natureza): String = stringResource(
    when (natureza) {
        Natureza.RECEITA -> R.string.lancamentos_receita
        Natureza.DESPESA -> R.string.lancamentos_despesa
        Natureza.FATURA -> R.string.lancamentos_fatura
        Natureza.TRANSFERENCIA -> R.string.lancamentos_transferencia
    },
)

/** Se o valor do previsto é certo, como o do aluguel, ou se ainda pode mudar, como o da conta de luz. */
@Composable
internal fun OpcoesValorConfirmado(confirmado: Boolean, enabled: Boolean = true, onConfirmado: (Boolean) -> Unit) {
    Opcoes(
        rotulo = stringResource(R.string.lancamentos_valor_do_previsto),
        opcoes = listOf(false, true),
        escolhida = confirmado,
        texto = { stringResource(if (it) R.string.lancamentos_confirmado else R.string.lancamentos_pode_mudar) },
        enabled = enabled,
        onEscolher = onConfirmado,
    )
}

/** Como a linha diz que veio do push: com o [textoDoBanco], quando ela mostra o nome que o casal deu ao lugar. */
@Composable
internal fun marcaDoPush(textoDoBanco: String?): String =
    if (textoDoBanco == null) stringResource(R.string.lancamentos_do_push) else stringResource(R.string.lancamentos_do_push_como, textoDoBanco)
