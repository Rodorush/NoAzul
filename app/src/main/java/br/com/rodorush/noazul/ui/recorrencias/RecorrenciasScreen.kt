package br.com.rodorush.noazul.ui.recorrencias

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Transferencia
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.recorrencia.ErroRecorrencia
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.Recorrencias
import br.com.rodorush.noazul.recorrencia.RegraDoDia
import br.com.rodorush.noazul.ui.comum.CampoData
import br.com.rodorush.noazul.ui.comum.CampoDescricao
import br.com.rodorush.noazul.ui.comum.Mensagem
import br.com.rodorush.noazul.ui.comum.Opcoes
import br.com.rodorush.noazul.ui.comum.OpcoesValorConfirmado
import br.com.rodorush.noazul.ui.comum.Rotulo
import br.com.rodorush.noazul.ui.comum.Seletor
import br.com.rodorush.noazul.ui.comum.ignorarToqueNoQueMudou
import br.com.rodorush.noazul.ui.comum.nomesDasCategorias
import br.com.rodorush.noazul.ui.comum.opcoesDeCategoria
import br.com.rodorush.noazul.ui.comum.opcoesDeConta
import br.com.rodorush.noazul.ui.comum.opcoesDeTransferencia
import br.com.rodorush.noazul.ui.comum.textoNatureza
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.koin.compose.viewmodel.koinViewModel

/** A tela de recorrências ligada ao [RecorrenciasViewModel]. */
@Composable
fun RecorrenciasRota(onVoltar: () -> Unit, viewModel: RecorrenciasViewModel = koinViewModel()) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val aviso by viewModel.aviso.collectAsStateWithLifecycle()
    RecorrenciasScreen(
        estado = estado,
        aviso = aviso,
        onVoltar = onVoltar,
        onSalvar = viewModel::salvar,
        onTentarDeNovo = viewModel::tentarDeNovo,
        onAvisoVisto = viewModel::avisoVisto,
    )
}

/**
 * As recorrências da casa, com o formulário de criar, editar, arquivar e reativar. O previsto delas
 * nasce no fluxo de caixa.
 *
 * @param onSalvar grava a recorrência e devolve o erro que impediu a gravação, ou `null`.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RecorrenciasScreen(
    estado: EstadoRecorrencias,
    aviso: AvisoRecorrencias?,
    onVoltar: () -> Unit,
    onSalvar: (Recorrencia) -> ErroRecorrencia?,
    onTentarDeNovo: () -> Unit,
    onAvisoVisto: () -> Unit,
) {
    // Id da recorrência aberta no formulário: vazio numa nova, null sem formulário.
    var editando by rememberSaveable { mutableStateOf<String?>(null) }
    var mostrarArquivadas by rememberSaveable { mutableStateOf(false) }
    val snackbar = remember { SnackbarHostState() }
    val textoAviso = when (aviso) {
        AvisoRecorrencias.FALHA_AO_SALVAR -> stringResource(R.string.recorrencias_falha_ao_salvar)
        AvisoRecorrencias.SEM_CONEXAO -> stringResource(R.string.recorrencias_sem_conexao)
        null -> null
    }
    LaunchedEffect(aviso) {
        if (textoAviso != null) {
            snackbar.showSnackbar(textoAviso)
            onAvisoVisto()
        }
    }
    val pronto = estado as? EstadoRecorrencias.Pronto

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.recorrencias_titulo)) },
                navigationIcon = {
                    IconButton(onClick = onVoltar) {
                        Icon(painterResource(R.drawable.ic_voltar), stringResource(R.string.recorrencias_voltar))
                    }
                },
            )
        },
        floatingActionButton = {
            if (pronto != null) {
                FloatingActionButton(onClick = { editando = "" }) {
                    Icon(painterResource(R.drawable.ic_adicionar), stringResource(R.string.recorrencias_adicionar))
                }
            }
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { margens ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(margens),
        ) {
            when (estado) {
                EstadoRecorrencias.Carregando -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
                EstadoRecorrencias.SemCasa -> Mensagem(stringResource(R.string.recorrencias_sem_casa), onTentarDeNovo)
                EstadoRecorrencias.Erro -> Mensagem(stringResource(R.string.recorrencias_erro), onTentarDeNovo)
                is EstadoRecorrencias.Pronto -> ListaRecorrencias(
                    estado,
                    mostrarArquivadas = mostrarArquivadas,
                    onAlternarArquivadas = { mostrarArquivadas = it },
                    onEditar = { editando = it },
                )
            }
        }
    }

    val id = editando
    if (pronto != null && id != null) {
        val fechar = { editando = null }
        if (id.isEmpty()) {
            DialogoRecorrencia(null, pronto.cadastros, onSalvar, fechar)
        } else {
            // O id que saiu da lista não mostra nada, para não virar uma recorrência nova.
            pronto.recorrencias.firstOrNull { it.id == id }?.let { DialogoRecorrencia(it, pronto.cadastros, onSalvar, fechar) }
        }
    }
}

@Composable
private fun ListaRecorrencias(
    pronto: EstadoRecorrencias.Pronto,
    mostrarArquivadas: Boolean,
    onAlternarArquivadas: (Boolean) -> Unit,
    onEditar: (String) -> Unit,
) {
    val arquivada = stringResource(R.string.recorrencias_arquivada)
    val contaFora = stringResource(R.string.recorrencias_conta_fora)
    val confirmado = stringResource(R.string.recorrencias_valor_confirmado)
    val nomes = nomesDasCategorias(pronto.cadastros.categorias)
    val contas = pronto.cadastros.contas
    val nomeDaConta = nomesDasContas(contas)
    val desconhecida = stringResource(R.string.lancamentos_desconhecido)
    val dePara = stringResource(R.string.lancamentos_de_para)
    val visiveis = pronto.recorrencias.filter { mostrarArquivadas || !it.arquivada }
    // A margem de baixo deixa o último item livre do botão de adicionar.
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 88.dp)) {
        if (pronto.recorrencias.none { !it.arquivada }) {
            item {
                Text(
                    stringResource(R.string.recorrencias_vazio),
                    Modifier.padding(16.dp),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        if (pronto.recorrencias.any { it.arquivada }) {
            item {
                Row(
                    Modifier
                        .fillMaxWidth()
                        .toggleable(value = mostrarArquivadas, role = Role.Switch, onValueChange = onAlternarArquivadas)
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(stringResource(R.string.recorrencias_mostrar_arquivadas), Modifier.weight(1f))
                    Switch(checked = mostrarArquivadas, onCheckedChange = null)
                }
            }
        }
        items(visiveis, key = { it.id }) { r ->
            val detalhe = listOfNotNull(
                arquivada.takeIf { r.arquivada },
                textoDaRegra(r),
                confirmado.takeIf { r.valorConfirmado },
                if (r.natureza == Natureza.TRANSFERENCIA) {
                    val (de, para) = Transferencia.deEPara(r.conta, r.contraConta, r.valorCentavos)
                    dePara.format(nomeDaConta[de] ?: desconhecida, nomeDaConta[para] ?: desconhecida)
                } else {
                    r.conta?.let { nomeDaConta[it] }
                },
                r.categoria?.let { nomes[it] },
            ).joinToString(" · ")
            ListItem(
                headlineContent = { Text(r.descricao) },
                supportingContent = {
                    Column {
                        Text(detalhe)
                        if (!r.arquivada && !Recorrencias.contaNoFluxo(r, contas)) {
                            Text(contaFora, color = MaterialTheme.colorScheme.error)
                        }
                    }
                },
                trailingContent = { Text(Dinheiro.formatar(r.valorCentavos), style = MaterialTheme.typography.bodyLarge) },
                modifier = Modifier
                    .clickable { onEditar(r.id) }
                    .alpha(if (r.arquivada) 0.6f else 1f),
            )
        }
    }
}

/** "todo dia 10", "5º dia útil", "toda terça" ou "terça, a cada 2 semanas". */
@Composable
private fun textoDaRegra(r: Recorrencia): String = when (r.regra) {
    RegraDoDia.DIA_FIXO -> stringResource(R.string.recorrencias_todo_dia, r.dia)
    RegraDoDia.DIA_UTIL -> stringResource(R.string.recorrencias_enesimo_dia_util, r.dia)
    RegraDoDia.SEMANAS -> r.inicio?.let { inicio ->
        val fimDeSemana = inicio.dayOfWeek == DayOfWeek.SATURDAY || inicio.dayOfWeek == DayOfWeek.SUNDAY
        when {
            r.dia > 1 -> stringResource(R.string.recorrencias_a_cada, diaDaSemana(inicio), r.dia)
            fimDeSemana -> stringResource(R.string.recorrencias_todo, diaDaSemana(inicio))
            else -> stringResource(R.string.recorrencias_toda, diaDaSemana(inicio))
        }
    }.orEmpty()
}

private val FORMATO_DA_SEMANA: DateTimeFormatter = DateTimeFormatter.ofPattern("EEEE", Locale.forLanguageTag("pt-BR"))

/** O dia da semana, sem o "-feira": "terça" ou "sábado". */
private fun diaDaSemana(dia: LocalDate): String = dia.format(FORMATO_DA_SEMANA).substringBefore('-')

/** O nome da [regra] na escolha do formulário. */
@Composable
private fun nomeDaRegra(regra: RegraDoDia): String = stringResource(
    when (regra) {
        RegraDoDia.DIA_FIXO -> R.string.recorrencias_dia_fixo
        RegraDoDia.DIA_UTIL -> R.string.recorrencias_dia_util
        RegraDoDia.SEMANAS -> R.string.recorrencias_semanas
    },
)

/** O rótulo e a dica do campo do dia, ou do número de semanas, na [regra]. */
@Composable
private fun rotuloEDicaDoDia(regra: RegraDoDia): Pair<String, String> = when (regra) {
    RegraDoDia.DIA_FIXO -> stringResource(R.string.recorrencias_dia) to stringResource(R.string.recorrencias_dica_dia_fixo)
    RegraDoDia.DIA_UTIL -> stringResource(R.string.recorrencias_qual_dia_util) to stringResource(R.string.recorrencias_dica_dia_util)
    RegraDoDia.SEMANAS -> stringResource(R.string.recorrencias_quantas_semanas) to stringResource(R.string.recorrencias_dica_semanas)
}

/**
 * Formulário da recorrência. Arquivar e reativar gravam só a troca do arquivamento do [original], sem
 * o que foi digitado.
 *
 * @param original a recorrência como está gravada, ou `null` numa nova.
 */
@Composable
private fun DialogoRecorrencia(
    original: Recorrencia?,
    cadastros: Cadastros,
    onSalvar: (Recorrencia) -> ErroRecorrencia?,
    onFechar: () -> Unit,
) {
    var natureza by rememberSaveable { mutableStateOf(original?.natureza ?: Natureza.DESPESA) }
    var valor by rememberSaveable { mutableStateOf(original?.valorCentavos?.let(Dinheiro::paraEditar).orEmpty()) }
    var valorConfirmado by rememberSaveable { mutableStateOf(original?.valorConfirmado ?: false) }
    var descricao by rememberSaveable { mutableStateOf(original?.descricao.orEmpty()) }
    var regra by rememberSaveable { mutableStateOf(original?.regra ?: RegraDoDia.DIA_FIXO) }
    var dia by rememberSaveable { mutableStateOf(original?.dia?.toString().orEmpty()) }
    // A que passa a ser de semanas começa hoje, até o casal escolher outro dia.
    var inicio by rememberSaveable { mutableStateOf(original?.inicio ?: LocalDate.now()) }
    var conta by rememberSaveable { mutableStateOf(original?.conta.orEmpty()) }
    var categoria by rememberSaveable { mutableStateOf(original?.categoria.orEmpty()) }
    val pontasOriginais = original?.takeIf { it.natureza == Natureza.TRANSFERENCIA }
        ?.let { Transferencia.deEPara(it.conta, it.contraConta, it.valorCentavos) }
    var de by rememberSaveable { mutableStateOf(pontasOriginais?.first.orEmpty()) }
    var para by rememberSaveable { mutableStateOf(pontasOriginais?.second.orEmpty()) }
    var erro by remember { mutableStateOf<ErroRecorrencia?>(null) }

    val centavos = Dinheiro.centavosDe(valor)
    val valorInvalido = valor.isNotBlank() && centavos == null
    val numeroDoDia = dia.toIntOrNull()
    val diaInvalido = dia.isNotEmpty() && (numeroDoDia == null || numeroDoDia !in 1..regra.diaMax)
    val transferencia = natureza == Natureza.TRANSFERENCIA
    val contasEscolhidas = !transferencia || (de.isNotEmpty() && para.isNotEmpty() && de != para)
    val gravar = { r: Recorrencia -> erro = onSalvar(r).also { if (it == null) onFechar() } }

    AlertDialog(
        onDismissRequest = onFechar,
        modifier = Modifier.ignorarToqueNoQueMudou(),
        title = { Text(original?.descricao ?: stringResource(R.string.recorrencias_nova)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Rotulo(stringResource(if (original == null) R.string.recorrencias_como_nasce else R.string.recorrencias_mudanca))
                Opcoes(
                    rotulo = stringResource(R.string.lancamentos_natureza),
                    opcoes = listOf(Natureza.DESPESA, Natureza.RECEITA, Natureza.TRANSFERENCIA),
                    escolhida = natureza,
                    texto = { textoNatureza(it) },
                ) {
                    natureza = it
                    // A conta já escolhida vira a origem da transferência.
                    if (it == Natureza.TRANSFERENCIA && de.isEmpty()) de = conta
                }
                OutlinedTextField(
                    value = valor,
                    onValueChange = { valor = it },
                    label = { Text(stringResource(R.string.lancamentos_valor)) },
                    singleLine = true,
                    isError = valorInvalido,
                    supportingText = if (valorInvalido) {
                        { Text(stringResource(R.string.lancamentos_valor_exemplo)) }
                    } else {
                        null
                    },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
                OpcoesValorConfirmado(valorConfirmado) { valorConfirmado = it }
                CampoDescricao(descricao) { descricao = it }
                Opcoes(
                    rotulo = stringResource(R.string.recorrencias_regra),
                    opcoes = RegraDoDia.entries,
                    escolhida = regra,
                    texto = { nomeDaRegra(it) },
                ) { regra = it }
                val (rotuloDoDia, dicaDoDia) = rotuloEDicaDoDia(regra)
                OutlinedTextField(
                    value = dia,
                    onValueChange = { novo -> if (novo.length <= 2 && novo.all(Char::isDigit)) dia = novo },
                    label = { Text(rotuloDoDia) },
                    singleLine = true,
                    isError = diaInvalido,
                    supportingText = { Text(if (diaInvalido) erroDoDia(regra) else dicaDoDia) },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth(),
                )
                if (regra == RegraDoDia.SEMANAS) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        CampoData(inicio, rotulo = stringResource(R.string.recorrencias_a_partir_de)) { inicio = it }
                        Rotulo(stringResource(R.string.recorrencias_dia_da_semana, diaDaSemana(inicio)))
                    }
                }
                if (transferencia) {
                    Seletor(
                        stringResource(R.string.lancamentos_de),
                        // A conta da despesa e da receita vira a origem: arquivada, ela também continua entre as opções.
                        opcoesDeTransferencia(cadastros.contas, if (pontasOriginais != null) pontasOriginais.first else original?.conta),
                        de,
                    ) { de = it }
                    Seletor(
                        stringResource(R.string.lancamentos_para),
                        opcoesDeTransferencia(cadastros.contas, pontasOriginais?.second),
                        para,
                    ) { para = it }
                } else {
                    Seletor(
                        stringResource(R.string.lancamentos_conta),
                        listOf("" to stringResource(R.string.lancamentos_sem_conta)) + opcoesDeConta(cadastros.contas, original?.conta),
                        conta,
                    ) { conta = it }
                    Seletor(
                        stringResource(R.string.lancamentos_categoria),
                        listOf("" to stringResource(R.string.lancamentos_sem_categoria)) +
                            opcoesDeCategoria(cadastros.categorias, original?.categoria),
                        categoria,
                    ) { categoria = it }
                }
                erro?.let {
                    Text(mensagem(it, natureza, regra), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    val absoluto = centavos ?: 0
                    // A conta que saiu do fluxo de caixa dá lugar à outra ponta, se ela está nele, e o previsto volta a
                    // nascer. Com as duas fora, a gravada fica, e a transferência não vira de lado.
                    val algumaNoFluxo = cadastros.contas.any { it.fluxoDeCaixa && (it.id == de || it.id == para) }
                    val gravacao = if (transferencia) {
                        Transferencia.gravacao(de, para, absoluto, cadastros.contas, original?.conta.takeUnless { algumaNoFluxo })
                    } else {
                        null
                    }
                    gravar(
                        Recorrencia(
                            id = original?.id.orEmpty(),
                            descricao = descricao,
                            valorCentavos = gravacao?.valorCentavos ?: if (natureza == Natureza.RECEITA) absoluto else -absoluto,
                            natureza = natureza,
                            regra = regra,
                            dia = numeroDoDia ?: 0,
                            inicio = inicio.takeIf { regra == RegraDoDia.SEMANAS },
                            conta = if (gravacao != null) gravacao.conta else conta.ifEmpty { null },
                            contraConta = gravacao?.contraConta,
                            categoria = if (transferencia) null else categoria.ifEmpty { null },
                            geradoAte = original?.geradoAte,
                            arquivada = original?.arquivada ?: false,
                            valorConfirmado = valorConfirmado,
                        ),
                    )
                },
                enabled = centavos != null && centavos > 0 && descricao.isNotBlank() && numeroDoDia != null && !diaInvalido &&
                    contasEscolhidas,
            ) { Text(stringResource(R.string.recorrencias_salvar)) }
        },
        dismissButton = {
            Row {
                if (original != null) {
                    TextButton(onClick = { gravar(original.copy(arquivada = !original.arquivada)) }) {
                        Text(stringResource(if (original.arquivada) R.string.recorrencias_reativar else R.string.recorrencias_arquivar))
                    }
                }
                TextButton(onClick = onFechar) { Text(stringResource(R.string.recorrencias_cancelar)) }
            }
        },
    )
}

/** O intervalo do dia, ou do número de semanas, na [regra]. */
@Composable
private fun erroDoDia(regra: RegraDoDia): String =
    stringResource(if (regra == RegraDoDia.SEMANAS) R.string.recorrencias_erro_semanas else R.string.recorrencias_erro_dia, regra.diaMax)

/** O texto do [erro]. O do dia diz o intervalo da [regra] escolhida, e o da conta, se é de uma transferência. */
@Composable
private fun mensagem(erro: ErroRecorrencia, natureza: Natureza, regra: RegraDoDia): String = when (erro) {
    ErroRecorrencia.DESCRICAO_VAZIA -> stringResource(R.string.lancamentos_erro_descricao_vazia)
    ErroRecorrencia.DESCRICAO_LONGA ->
        stringResource(R.string.lancamentos_erro_descricao_longa, ValidacaoLancamento.DESCRICAO_MAX)
    ErroRecorrencia.VALOR_INVALIDO -> stringResource(R.string.lancamentos_erro_valor)
    ErroRecorrencia.NATUREZA_INVALIDA -> stringResource(R.string.recorrencias_erro_natureza)
    ErroRecorrencia.DIA_INVALIDO -> erroDoDia(regra)
    ErroRecorrencia.INICIO_INVALIDO -> stringResource(R.string.recorrencias_erro_inicio)
    ErroRecorrencia.CONTA_INVALIDA -> stringResource(
        if (natureza == Natureza.TRANSFERENCIA) R.string.recorrencias_erro_contas else R.string.lancamentos_erro_conta,
    )
    ErroRecorrencia.CONTRA_CONTA_INVALIDA -> stringResource(R.string.lancamentos_erro_contra_conta)
    ErroRecorrencia.CATEGORIA_INVALIDA -> stringResource(R.string.lancamentos_erro_categoria)
    ErroRecorrencia.INDISPONIVEL -> stringResource(R.string.recorrencias_erro_indisponivel)
}

@Preview(showBackground = true)
@Composable
private fun RecorrenciasScreenPreview() {
    val cadastros = Cadastros(
        contas = listOf(Conta("c1", "Conta Exemplo", TipoConta.CAIXA, "p1")),
        categorias = listOf(Categoria("m", "Moradia"), Categoria("a", "Aluguel", mae = "m")),
    )
    val recorrencias = listOf(
        Recorrencia("r1", "Aluguel", -150_000, Natureza.DESPESA, RegraDoDia.DIA_FIXO, 10, conta = "c1", categoria = "a"),
        Recorrencia("r2", "Salário", 500_000, Natureza.RECEITA, RegraDoDia.DIA_UTIL, 5, conta = "c1"),
        Recorrencia("r3", "Faxina", -14_000, Natureza.DESPESA, RegraDoDia.SEMANAS, 2, inicio = LocalDate.of(2027, 1, 5)),
    )
    NoAzulTheme {
        RecorrenciasScreen(
            estado = EstadoRecorrencias.Pronto("casa", recorrencias, cadastros),
            aviso = null,
            onVoltar = {},
            onSalvar = { null },
            onTentarDeNovo = {},
            onAvisoVisto = {},
        )
    }
}
