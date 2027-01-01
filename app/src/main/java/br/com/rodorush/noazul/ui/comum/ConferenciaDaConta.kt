package br.com.rodorush.noazul.ui.comum

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.fluxo.ContaNaConferencia
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.sugestao.NomesDosLugares

/**
 * Conferência do saldo de uma [conta] só, que já vem com o que o app espera: as outras ficam como estão. Os
 * realizados sem conta aparecem embaixo, porque o que é desta conta já está no saldo do banco e continua
 * contando no total até ganhar a conta. A lista avisa e não trava o Salvar.
 *
 * @param semConta os realizados sem conta desde a última conferência de todas. Na [conta] fora do fluxo de caixa, nenhum.
 * @param noFluxo se a [conta] está no fluxo de caixa. Na de fora, a diferença não se explica pelo que falta lançar.
 * @param nomes os nomes que o casal deu aos lugares.
 * @param onAbrir abre o lançamento do id por cima, para receber a conta. O saldo digitado fica.
 * @param onConferir recebe o saldo da conta em centavos, com sinal.
 */
@Composable
internal fun DialogoConferenciaDaConta(
    conta: ContaNaConferencia,
    nome: String,
    semConta: List<Lancamento>,
    onAbrir: (String) -> Unit,
    onConferir: (Long) -> Unit,
    onFechar: () -> Unit,
    noFluxo: Boolean = true,
    nomes: NomesDosLugares = NomesDosLugares(),
) {
    // O que foi digitado, ou `null` enquanto o campo segue o que o app espera.
    var texto by rememberSaveable { mutableStateOf<String?>(null) }
    val saldo = Dinheiro.centavosComSinalDe(textoNoCampo(conta, texto))
    val diferenca = saldo?.let(conta::diferenca)

    AlertDialog(
        onDismissRequest = onFechar,
        modifier = Modifier.safeDrawingPadding().ignorarToqueNoQueMudou(),
        properties = AcimaDoTeclado,
        title = { Text(stringResource(R.string.conferencia_titulo_conta, nome)) },
        text = {
            Column(
                Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(stringResource(R.string.conferencia_instrucao_conta))
                CampoDaConta(conta, nome, texto, ultimo = true, onTexto = { texto = it })
                if (noFluxo && diferenca != null && diferenca != 0L) DicaDaConferencia(R.string.conferencia_dica)
                if (semConta.isNotEmpty()) {
                    Rotulo(stringResource(R.string.conferencia_realizados_sem_conta))
                    semConta.forEach { l ->
                        val dado = nomes.dado(l)
                        val doBanco = dado?.let { marcaDoPush(l.descricao) }
                        ListItem(
                            headlineContent = { Text(dado ?: l.descricao) },
                            supportingContent = { Text(listOfNotNull(l.data.format(FORMATO_DIA), doBanco).joinToString(" · ")) },
                            trailingContent = { Text(Dinheiro.formatar(l.valorCentavos)) },
                            colors = ListItemDefaults.colors(containerColor = Color.Transparent),
                            modifier = Modifier.clickable { onAbrir(l.id) },
                        )
                    }
                    DicaDaConferencia(R.string.conferencia_dica_dar_conta)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { saldo?.let(onConferir) }, enabled = saldo != null) {
                Text(stringResource(R.string.lancamentos_salvar))
            }
        },
        dismissButton = {
            TextButton(onClick = onFechar) { Text(stringResource(R.string.lancamentos_cancelar)) }
        },
    )
}

@Composable
internal fun DicaDaConferencia(@StringRes texto: Int) {
    Text(
        stringResource(texto),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

/** O que o campo da [conta] mostra: o [digitado] ou, com `null`, o que o app espera. Vazio sem conferência. */
internal fun textoNoCampo(conta: ContaNaConferencia, digitado: String?): String =
    digitado ?: conta.esperadoNoBanco?.let(Dinheiro::paraEditarSaldo).orEmpty()

/**
 * O campo do saldo de uma conta na conferência, com o [nome] dela. Embaixo, a diferença para o que o app espera,
 * só quando há uma. Ao ganhar o foco, o valor fica todo marcado, e digitar o troca.
 *
 * @param digitado o que o casal digitou, ou `null` se ele ainda não mexeu no campo.
 * @param ultimo se é o último campo: o teclado fecha em vez de passar ao próximo.
 */
@Composable
internal fun CampoDaConta(conta: ContaNaConferencia, nome: String, digitado: String?, ultimo: Boolean, onTexto: (String) -> Unit) {
    val texto = textoNoCampo(conta, digitado)
    val saldo = Dinheiro.centavosComSinalDe(texto)
    val invalido = texto.isNotBlank() && saldo == null
    val diferenca = saldo?.let(conta::diferenca)?.takeIf { it != 0L }
    // O cursor fica aqui, e não só o texto: na troca do sinal ele vai para o fim. Parado onde estava, o
    // próximo dígito entraria antes do "-" ou no meio do número.
    var editado by remember { mutableStateOf(noFim(texto)) }
    // O valor que o app trocou sozinho, com um aviso que chegou, volta todo marcado: o dígito não entra no fim dele.
    val campo = if (editado.text == texto) editado else if (digitado == null) todoMarcado(texto) else noFim(texto)
    val interacao = remember { MutableInteractionSource() }
    val focado by interacao.collectIsFocusedAsState()
    // Depois do toque que dá o foco, que põe o cursor onde o dedo caiu.
    LaunchedEffect(focado) { if (focado) editado = todoMarcado(texto) }
    OutlinedTextField(
        value = campo,
        interactionSource = interacao,
        onValueChange = {
            editado = it
            if (it.text != texto) onTexto(it.text)
        },
        label = { Text(nome) },
        singleLine = true,
        isError = invalido,
        // Nem todo teclado de número tem o "-", e sem ele a conta no negativo travaria a conferência.
        trailingIcon = {
            val trocarSinal = stringResource(R.string.conferencia_trocar_sinal)
            TextButton(onClick = {
                editado = noFim(Dinheiro.trocarSinal(texto))
                onTexto(editado.text)
            }) {
                Text("+/−", Modifier.semantics { contentDescription = trocarSinal })
            }
        },
        supportingText = {
            when {
                conta.esperadoNoBanco == null && !invalido -> Text(stringResource(R.string.conferencia_primeira))
                saldo == null -> Text(stringResource(R.string.conferencia_exemplo))
                diferenca != null -> Text(
                    stringResource(R.string.conferencia_diferenca, comSinal(diferenca)),
                    color = MaterialTheme.colorScheme.error,
                )
            }
        },
        keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Decimal,
            imeAction = if (ultimo) ImeAction.Done else ImeAction.Next,
        ),
        modifier = Modifier.fillMaxWidth(),
    )
}

/** O [texto] com o cursor depois do último caractere. */
private fun noFim(texto: String) = TextFieldValue(texto, TextRange(texto.length))

/** O [texto] todo selecionado, para o próximo dígito o trocar. */
private fun todoMarcado(texto: String) = TextFieldValue(texto, TextRange(0, texto.length))

/** O valor em reais com o "+" na frente do positivo, como uma diferença. */
internal fun comSinal(centavos: Long): String = (if (centavos > 0) "+" else "") + Dinheiro.formatar(centavos)
