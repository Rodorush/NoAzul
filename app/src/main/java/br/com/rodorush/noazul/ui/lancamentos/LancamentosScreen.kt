package br.com.rodorush.noazul.ui.lancamentos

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
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fatura.ValidacaoCompra
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.Coluna
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.fluxo.ContaNaConferencia
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.Transferencia
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.ui.comum.CampoData
import br.com.rodorush.noazul.ui.comum.CampoDescricao
import br.com.rodorush.noazul.ui.comum.Mensagem
import br.com.rodorush.noazul.ui.comum.Opcoes
import br.com.rodorush.noazul.ui.comum.Rotulo
import br.com.rodorush.noazul.ui.comum.Seletor
import br.com.rodorush.noazul.ui.comum.nomesDasCategorias
import br.com.rodorush.noazul.ui.comum.opcoesDeCategoria
import br.com.rodorush.noazul.ui.comum.opcoesDeConta
import br.com.rodorush.noazul.ui.comum.opcoesDeTransferencia
import br.com.rodorush.noazul.ui.comum.textoNatureza
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import br.com.rodorush.noazul.ui.theme.corDoPrevisto
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.koin.compose.viewmodel.koinViewModel

private val BRASIL: Locale = Locale.forLanguageTag("pt-BR")
private val FORMATO_MES = DateTimeFormatter.ofPattern("LLLL 'de' yyyy", BRASIL)
internal val FORMATO_DIA: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM", BRASIL)

/** A tela de lançamentos ligada ao [LancamentosViewModel]. */
@Composable
fun LancamentosRota(onVoltar: () -> Unit, onRecorrencias: () -> Unit, viewModel: LancamentosViewModel = koinViewModel()) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val aviso by viewModel.aviso.collectAsStateWithLifecycle()
    LancamentosScreen(
        estado = estado,
        aviso = aviso,
        hoje = LocalDate.now(),
        onVoltar = onVoltar,
        onRecorrencias = onRecorrencias,
        onMesAnterior = viewModel::mesAnterior,
        onProximoMes = viewModel::proximoMes,
        onEscolherConta = viewModel::escolherConta,
        onSalvar = viewModel::salvar,
        onRealizar = { viewModel.realizar(it) },
        onConferir = { viewModel.conferir(it) },
        onApagar = viewModel::apagar,
        onSalvarCompra = viewModel::salvarCompra,
        onApagarCompra = viewModel::apagarCompra,
        onVoltarAsCompras = viewModel::voltarAsCompras,
        onDesfazer = viewModel::desfazer,
        onTentarDeNovo = viewModel::tentarDeNovo,
        onAvisoVisto = viewModel::avisoVisto,
    )
}

/**
 * O fluxo de caixa de um mês, como a aba da planilha: os lançamentos em ordem de data, cada um com
 * o saldo depois dele, e o previsto destacado como a célula amarela. Lança à mão, marca o previsto
 * como realizado e apaga o manual, com desfazer. No topo, o saldo de hoje no banco no total e em
 * cada conta do fluxo de caixa, que escolhe o que a lista mostra, e a conferência. A barra leva às
 * recorrências, de onde o previsto nasce sozinho.
 *
 * A compra no cartão entra pelo mesmo botão de adicionar e não vira linha: a linha é a fatura do
 * cartão, que soma as compras do ciclo. Tocar na fatura mostra as compras e deixa pôr o valor do banco.
 *
 * Os nomes seguem "Lancamentos" porque a tela nasceu como a lista de lançamentos do mês.
 *
 * @param onEscolherConta mostra só a conta do id, ou o total, com `null`.
 * @param onSalvar grava o lançamento e devolve o erro que impediu a gravação, ou `null`.
 * @param onConferir grava as âncoras para o saldo de cada conta no banco, pelo id, em centavos, com
 * sinal.
 * @param onSalvarCompra grava a compra e devolve o erro que impediu a gravação, ou `null`.
 * @param onVoltarAsCompras apaga o valor gravado da fatura, que volta à soma das compras.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LancamentosScreen(
    estado: EstadoLancamentos,
    aviso: AvisoLancamentos?,
    hoje: LocalDate,
    onVoltar: () -> Unit,
    onRecorrencias: () -> Unit,
    onMesAnterior: () -> Unit,
    onProximoMes: () -> Unit,
    onEscolherConta: (String?) -> Unit,
    onSalvar: (Lancamento) -> ErroLancamento?,
    onRealizar: (Lancamento) -> Unit,
    onConferir: (Map<String, Long>) -> Unit,
    onApagar: (Lancamento) -> Unit,
    onSalvarCompra: (Compra) -> ErroCompra?,
    onApagarCompra: (Compra) -> Unit,
    onVoltarAsCompras: (Fatura) -> Unit,
    onDesfazer: () -> Unit,
    onTentarDeNovo: () -> Unit,
    onAvisoVisto: () -> Unit,
) {
    // Id do lançamento aberto no formulário: vazio num lançamento novo, null sem formulário.
    var editando by rememberSaveable { mutableStateOf<String?>(null) }
    // Ids da fatura e da compra abertas, ou null. A compra abre por cima da fatura dela.
    var faturaAberta by rememberSaveable { mutableStateOf<String?>(null) }
    var compraAberta by rememberSaveable { mutableStateOf<String?>(null) }
    var conferindo by rememberSaveable { mutableStateOf(false) }
    val snackbar = remember { SnackbarHostState() }
    val textoAviso = when (aviso) {
        AvisoLancamentos.FalhaAoSalvar -> stringResource(R.string.lancamentos_falha_ao_salvar)
        AvisoLancamentos.FalhaAoApagar -> stringResource(R.string.lancamentos_falha_ao_apagar)
        AvisoLancamentos.FalhaAoConferir -> stringResource(R.string.lancamentos_falha_ao_conferir)
        is AvisoLancamentos.Apagado -> stringResource(R.string.lancamentos_apagado)
        is AvisoLancamentos.CompraApagada -> stringResource(R.string.lancamentos_compra_apagada)
        is AvisoLancamentos.VoltouAsCompras -> stringResource(R.string.faturas_voltou_as_compras)
        is AvisoLancamentos.NaoRealizado -> mensagem(aviso.erro)
        null -> null
    }
    val desfazer = stringResource(R.string.lancamentos_desfazer)
    LaunchedEffect(aviso) {
        if (textoAviso != null) {
            val desfazivel = aviso is AvisoLancamentos.Apagado || aviso is AvisoLancamentos.CompraApagada ||
                aviso is AvisoLancamentos.VoltouAsCompras
            val resultado = if (desfazivel) {
                snackbar.showSnackbar(textoAviso, actionLabel = desfazer, duration = SnackbarDuration.Long)
            } else {
                snackbar.showSnackbar(textoAviso)
            }
            if (resultado == SnackbarResult.ActionPerformed) onDesfazer()
            onAvisoVisto()
        }
    }
    val pronto = estado as? EstadoLancamentos.Pronto

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.lancamentos_titulo)) },
                navigationIcon = {
                    IconButton(onClick = onVoltar) {
                        Icon(painterResource(R.drawable.ic_voltar), stringResource(R.string.lancamentos_voltar))
                    }
                },
                actions = {
                    IconButton(onClick = onRecorrencias) {
                        Icon(painterResource(R.drawable.ic_recorrencias), stringResource(R.string.lancamentos_recorrencias))
                    }
                },
            )
        },
        floatingActionButton = {
            if (pronto != null) {
                FloatingActionButton(onClick = { editando = "" }) {
                    Icon(painterResource(R.drawable.ic_adicionar), stringResource(R.string.lancamentos_adicionar))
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
                EstadoLancamentos.Carregando -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
                EstadoLancamentos.SemCasa -> Mensagem(stringResource(R.string.lancamentos_sem_casa), onTentarDeNovo)
                EstadoLancamentos.Erro -> Mensagem(stringResource(R.string.lancamentos_erro), onTentarDeNovo)
                is EstadoLancamentos.Pronto -> {
                    FaixaContas(estado.conferencia, estado.fluxo.conta, onEscolherConta)
                    FaixaConferencia(estado.conferencia, onConferir = { conferindo = true })
                    SeletorMes(estado.mes, onMesAnterior, onProximoMes)
                    ListaLancamentos(estado, hoje, onEditar = { editando = it }, onFatura = { faturaAberta = it }, onRealizar = onRealizar)
                }
            }
        }
    }

    if (pronto != null && conferindo) {
        DialogoConferencia(
            pronto.conferencia,
            onConferir = {
                onConferir(it)
                conferindo = false
            },
            onFechar = { conferindo = false },
        )
    }

    val id = editando
    if (pronto != null && id != null) {
        val fechar = { editando = null }
        if (id.isEmpty()) {
            // Com uma conta escolhida, o lançamento novo já vem nela.
            DialogoLancamento(
                null,
                pronto.cadastros,
                novoEm(pronto.mes, hoje),
                hoje,
                onSalvar,
                onApagar,
                fechar,
                pronto.fluxo.conta,
                onSalvarCompra = onSalvarCompra,
            )
        } else {
            // O id que saiu da lista não mostra nada, para não virar um lançamento novo.
            pronto.lancamentos.firstOrNull { it.id == id }?.let {
                DialogoLancamento(it, pronto.cadastros, it.data, hoje, onSalvar, onApagar, fechar)
            }
        }
    }

    val idFatura = faturaAberta
    if (pronto != null && idFatura != null) {
        // A fatura que sumiu, como a da última compra apagada, fecha o diálogo.
        pronto.faturas.firstOrNull { it.id == idFatura }?.let {
            DialogoFatura(
                fatura = it,
                cadastros = pronto.cadastros,
                hoje = hoje,
                onSalvar = onSalvar,
                onVoltarAsCompras = onVoltarAsCompras,
                onAbrirCompra = { compra -> compraAberta = compra },
                onFechar = { faturaAberta = null },
            )
        }
    }

    val idCompra = compraAberta
    if (pronto != null && idCompra != null) {
        pronto.compras.firstOrNull { it.id == idCompra }?.let {
            DialogoLancamento(
                null,
                pronto.cadastros,
                it.data,
                hoje,
                onSalvar,
                onApagar,
                onFechar = { compraAberta = null },
                compraOriginal = it,
                onSalvarCompra = onSalvarCompra,
                onApagarCompra = onApagarCompra,
            )
        }
    }
}

/** Dia do lançamento novo: hoje, no mês de hoje, ou o primeiro dia do mês à vista. */
private fun novoEm(mes: YearMonth, hoje: LocalDate): LocalDate =
    if (YearMonth.from(hoje) == mes) hoje else mes.atDay(1)

/**
 * "Todas" e uma entrada por conta ativa do fluxo de caixa, cada uma com o que o app espera no banco
 * hoje, o mesmo número da conferência. A [escolhida] é a que a lista mostra, ou `null` no total.
 */
@Composable
private fun FaixaContas(conferencia: Conferencia, escolhida: String?, onEscolher: (String?) -> Unit) {
    val semConferencia = stringResource(R.string.fluxo_sem_conferencia)
    LazyRow(
        Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item {
            FilterChip(
                selected = escolhida == null,
                onClick = { onEscolher(null) },
                label = { Text(stringResource(R.string.fluxo_todas, conferencia.total?.let(Dinheiro::formatar) ?: semConferencia)) },
            )
        }
        items(conferencia.contas, key = { it.conta.id }) { c ->
            FilterChip(
                selected = escolhida == c.conta.id,
                onClick = { onEscolher(c.conta.id) },
                label = {
                    Text(stringResource(R.string.fluxo_conta, c.conta.nome, c.esperadoNoBanco?.let(Dinheiro::formatar) ?: semConferencia))
                },
            )
        }
    }
}

/**
 * O dia da última conferência, com o botão de conferir. A âncora vale no fim do dia anterior ao da
 * conferência.
 */
@Composable
private fun FaixaConferencia(conferencia: Conferencia, onConferir: () -> Unit) {
    val dia = conferencia.ultimaConferencia
    Row(
        Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            if (dia == null) {
                Text(stringResource(R.string.conferencia_nenhuma), style = MaterialTheme.typography.bodyMedium)
            } else {
                Text(
                    stringResource(R.string.conferencia_em, dia.format(FORMATO_DIA)),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                val semConferencia = conferencia.contasSemConferencia
                if (semConferencia > 0) {
                    Text(
                        pluralStringResource(R.plurals.conferencia_contas_sem_conferencia, semConferencia, semConferencia),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            }
        }
        TextButton(onClick = onConferir) { Text(stringResource(R.string.conferencia_conferir)) }
    }
}

/**
 * Conferência dos saldos, conta a conta: o casal digita o saldo de cada conta do fluxo de caixa como
 * o banco mostra e vê, antes de gravar, a diferença de cada uma e a do total. Todas as contas entram,
 * e o Salvar só habilita com todos os campos preenchidos.
 *
 * @param onConferir recebe o saldo de cada conta, pelo id, em centavos, com sinal.
 */
@Composable
private fun DialogoConferencia(conferencia: Conferencia, onConferir: (Map<String, Long>) -> Unit, onFechar: () -> Unit) {
    // O texto digitado em cada conta, pelo id.
    var textos by rememberSaveable { mutableStateOf(mapOf<String, String>()) }
    val saldos = conferencia.contas
        .mapNotNull { c -> Dinheiro.centavosComSinalDe(textos[c.conta.id].orEmpty())?.let { c.conta.id to it } }
        .toMap()
    val completo = conferencia.contas.isNotEmpty() && saldos.size == conferencia.contas.size
    val total = conferencia.total
    val diferencaTotal = conferencia.diferencaTotal(saldos)
    val algumaDiferenca = diferencaTotal?.let { it != 0L } == true ||
        conferencia.contas.any { c -> saldos[c.conta.id]?.let(c::diferenca)?.let { it != 0L } == true }

    AlertDialog(
        onDismissRequest = onFechar,
        title = { Text(stringResource(R.string.conferencia_titulo)) },
        text = {
            Column(
                Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (conferencia.contas.isEmpty()) {
                    Text(stringResource(R.string.conferencia_sem_contas))
                } else {
                    Text(stringResource(R.string.conferencia_instrucao))
                }
                conferencia.contas.forEachIndexed { i, c ->
                    CampoDaConta(
                        c,
                        texto = textos[c.conta.id].orEmpty(),
                        ultimo = i == conferencia.contas.lastIndex,
                        onTexto = { textos = textos + (c.conta.id to it) },
                    )
                }
                if (total != null && conferencia.semConta != 0L) {
                    Text(stringResource(R.string.conferencia_sem_conta, Dinheiro.formatar(conferencia.semConta)))
                }
                if (total != null) {
                    Text(stringResource(R.string.conferencia_total, Dinheiro.formatar(total)))
                }
                if (diferencaTotal != null) {
                    if (diferencaTotal == 0L) {
                        Text(stringResource(R.string.conferencia_total_bate))
                    } else {
                        Text(
                            stringResource(R.string.conferencia_diferenca_total, comSinal(diferencaTotal)),
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                }
                if (algumaDiferenca) {
                    Text(
                        stringResource(R.string.conferencia_dica),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (conferencia.semConta != 0L) {
                        Text(
                            stringResource(R.string.conferencia_dica_sem_conta),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { if (completo) onConferir(saldos) }, enabled = completo) {
                Text(stringResource(R.string.lancamentos_salvar))
            }
        },
        dismissButton = {
            TextButton(onClick = onFechar) { Text(stringResource(R.string.lancamentos_cancelar)) }
        },
    )
}

/**
 * O campo do saldo de uma conta na conferência, com o nome dela. Embaixo, o que o app espera e,
 * depois de digitar, a diferença.
 *
 * @param ultimo se é o último campo: o teclado fecha em vez de passar ao próximo.
 */
@Composable
private fun CampoDaConta(conta: ContaNaConferencia, texto: String, ultimo: Boolean, onTexto: (String) -> Unit) {
    val saldo = Dinheiro.centavosComSinalDe(texto)
    val invalido = texto.isNotBlank() && saldo == null
    val esperado = conta.esperadoNoBanco
    val diferenca = saldo?.let(conta::diferenca)
    OutlinedTextField(
        value = texto,
        onValueChange = onTexto,
        label = { Text(conta.conta.nome) },
        singleLine = true,
        isError = invalido,
        supportingText = {
            Column {
                when {
                    invalido -> Text(stringResource(R.string.conferencia_exemplo))
                    esperado == null -> Text(stringResource(R.string.conferencia_primeira))
                    else -> Text(stringResource(R.string.conferencia_esperado, Dinheiro.formatar(esperado)))
                }
                when {
                    diferenca == null -> Unit
                    diferenca == 0L -> Text(stringResource(R.string.conferencia_bate))
                    else -> Text(
                        stringResource(R.string.conferencia_diferenca, comSinal(diferenca)),
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            }
        },
        keyboardOptions = KeyboardOptions(
            keyboardType = KeyboardType.Decimal,
            imeAction = if (ultimo) ImeAction.Done else ImeAction.Next,
        ),
        modifier = Modifier.fillMaxWidth(),
    )
}

/** O valor em reais com o "+" na frente do positivo, como uma diferença. */
private fun comSinal(centavos: Long): String = (if (centavos > 0) "+" else "") + Dinheiro.formatar(centavos)

@Composable
private fun SeletorMes(mes: YearMonth, onMesAnterior: () -> Unit, onProximoMes: () -> Unit) {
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

/**
 * O fluxo de caixa do mês: o saldo anterior e cada lançamento com a coluna da planilha em que cai
 * e o saldo depois dele.
 */
@Composable
private fun ListaLancamentos(
    pronto: EstadoLancamentos.Pronto,
    hoje: LocalDate,
    onEditar: (String) -> Unit,
    onFatura: (String) -> Unit,
    onRealizar: (Lancamento) -> Unit,
) {
    val fluxo = pronto.fluxo
    val faturas = pronto.faturas.associateBy { it.id }
    val planilha = stringResource(R.string.lancamentos_planilha)
    val recorrente = stringResource(R.string.lancamentos_recorrente)
    val doPush = stringResource(R.string.lancamentos_do_push)
    val semConta = stringResource(R.string.lancamentos_sem_conta)
    val desconhecido = stringResource(R.string.lancamentos_desconhecido)
    val dePara = stringResource(R.string.lancamentos_de_para)
    val nomes = nomesDasCategorias(pronto.cadastros.categorias)
    val nomeDaConta = { id: String? ->
        if (id == null) semConta else pronto.cadastros.contas.firstOrNull { it.id == id }?.nome ?: desconhecido
    }
    val fundoPrevisto = corDoPrevisto()
    // Cada mês abre no topo: a rolagem do mês anterior não passa para o seguinte.
    val rolagem = rememberSaveable(pronto.mes, saver = LazyListState.Saver) { LazyListState() }
    // A margem de baixo deixa o último item livre do botão de adicionar.
    LazyColumn(Modifier.fillMaxSize(), rolagem, contentPadding = PaddingValues(bottom = 88.dp)) {
        item { SaldoAnterior(fluxo) }
        if (fluxo.linhas.isEmpty()) {
            item {
                Text(
                    stringResource(R.string.lancamentos_vazio),
                    Modifier.padding(16.dp),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        items(fluxo.linhas, key = { it.lancamento.id }) { linha ->
            val l = linha.lancamento
            val ehPrevisto = l.status == StatusLancamento.PREVISTO
            val fatura = faturas[l.id]?.takeIf { l.cartao != null }
            val detalhe = listOfNotNull(
                l.data.format(FORMATO_DIA),
                textoColuna(linha.coluna),
                fatura?.takeIf { ehPrevisto }?.let { textoFechamento(it, hoje) },
                planilha.takeIf { l.origem == Origem.IMPORT },
                doPush.takeIf { l.origem == Origem.CAPTURA },
                recorrente.takeIf { l.recorrencia != null },
                l.categoria?.let { nomes[it] },
                if (l.natureza == Natureza.TRANSFERENCIA) {
                    val (de, para) = Transferencia.deEPara(l)
                    dePara.format(nomeDaConta(de), nomeDaConta(para))
                } else {
                    l.conta?.let(nomeDaConta)
                },
            ).joinToString(" · ")
            ListItem(
                headlineContent = { Text(l.descricao) },
                supportingContent = { Text(detalhe) },
                trailingContent = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(horizontalAlignment = Alignment.End) {
                            Text(Dinheiro.formatar(linha.valor), style = MaterialTheme.typography.bodyLarge)
                            linha.saldo?.let {
                                Text(Dinheiro.formatar(it), style = MaterialTheme.typography.bodySmall, color = corDoSaldo(it))
                            }
                        }
                        if (ehPrevisto && l.origem == Origem.MANUAL) {
                            IconButton(onClick = { onRealizar(l) }) {
                                Icon(painterResource(R.drawable.ic_realizar), stringResource(R.string.lancamentos_realizar))
                            }
                        }
                    }
                },
                colors = if (ehPrevisto) {
                    ListItemDefaults.colors(containerColor = fundoPrevisto)
                } else {
                    ListItemDefaults.colors()
                },
                modifier = Modifier.clickable { if (fatura != null) onFatura(l.id) else onEditar(l.id) },
            )
        }
    }
}

/** "fecha em 15/12" enquanto a fatura recebe compras, e "fechada em 15/12" depois. */
@Composable
internal fun textoFechamento(fatura: Fatura, hoje: LocalDate): String = stringResource(
    if (fatura.aberta(hoje)) R.string.fluxo_fatura_fecha else R.string.fluxo_fatura_fechada,
    fatura.fechamento.format(FORMATO_DIA),
)

/**
 * A primeira linha da lista: o saldo do fim do mês anterior, de onde o saldo das linhas parte. Sem
 * âncora, diz o que falta conferir.
 */
@Composable
private fun SaldoAnterior(fluxo: FluxoDoMes) {
    val saldo = fluxo.saldoAnterior
    ListItem(
        headlineContent = { Text(stringResource(R.string.fluxo_saldo_anterior)) },
        supportingContent = if (saldo == null) {
            {
                Text(
                    stringResource(
                        if (fluxo.conta != null) R.string.fluxo_conta_sem_conferencia else R.string.fluxo_casa_sem_conferencia,
                    ),
                )
            }
        } else {
            null
        },
        trailingContent = saldo?.let { { Text(Dinheiro.formatar(it), style = MaterialTheme.typography.bodyLarge, color = corDoSaldo(it)) } },
    )
}

/** O saldo negativo em vermelho: é quando o dinheiro sai do azul. */
@Composable
private fun corDoSaldo(centavos: Long): Color =
    if (centavos < 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant

@Composable
private fun textoColuna(coluna: Coluna): String = stringResource(
    when (coluna) {
        Coluna.A_RECEBER -> R.string.fluxo_a_receber
        Coluna.RECEBIDO -> R.string.fluxo_recebido
        Coluna.A_PAGAR -> R.string.fluxo_a_pagar
        Coluna.PAGO -> R.string.fluxo_pago
    },
)

/**
 * Formulário do lançamento e da compra no cartão. O lançamento novo é sempre manual, de receita,
 * despesa ou transferência, e o tipo "Cartão" faz dele uma compra, que vai para a fatura do cartão. A
 * transferência vai de uma conta para outra, sem categoria, e [Transferencia] decide como ela é
 * gravada. No importado, só a categoria se edita, e nada se apaga. O lançamento não vira compra, nem a
 * compra vira lançamento.
 *
 * @param original o lançamento como está gravado, ou `null` num lançamento novo ou numa compra.
 * @param dataInicial o dia que o formulário mostra ao abrir.
 * @param contaInicial a conta do lançamento novo ao abrir, ou `null` para sem conta.
 * @param compraOriginal a compra como está gravada, quando o formulário abre uma compra.
 * @param onSalvarCompra grava a compra e devolve o erro que impediu a gravação, ou `null`.
 */
@Composable
private fun DialogoLancamento(
    original: Lancamento?,
    cadastros: Cadastros,
    dataInicial: LocalDate,
    hoje: LocalDate,
    onSalvar: (Lancamento) -> ErroLancamento?,
    onApagar: (Lancamento) -> Unit,
    onFechar: () -> Unit,
    contaInicial: String? = null,
    compraOriginal: Compra? = null,
    onSalvarCompra: (Compra) -> ErroCompra? = { null },
    onApagarCompra: (Compra) -> Unit = {},
) {
    val importado = original?.origem == Origem.IMPORT
    val doPush = original?.origem == Origem.CAPTURA || compraOriginal?.origem == Origem.CAPTURA
    // No importado e no do push, só a categoria muda.
    val soCategoria = importado || doPush
    val editavel = !soCategoria
    var natureza by rememberSaveable { mutableStateOf(original?.natureza ?: Natureza.DESPESA) }
    // A compra no cartão, que não é uma natureza de lançamento.
    var naCompra by rememberSaveable { mutableStateOf(compraOriginal != null) }
    val valorOriginal = original?.valorCentavos ?: compraOriginal?.valorCentavos
    var valor by rememberSaveable { mutableStateOf(valorOriginal?.let(Dinheiro::paraEditar).orEmpty()) }
    var data by rememberSaveable { mutableStateOf(dataInicial.toString()) }
    var descricao by rememberSaveable { mutableStateOf((original?.descricao ?: compraOriginal?.descricao).orEmpty()) }
    // No lançamento novo, o status segue a data até ser escolhido: futuro é previsto.
    var status by rememberSaveable { mutableStateOf(original?.status) }
    var conta by rememberSaveable { mutableStateOf((if (original != null) original.conta else contaInicial).orEmpty()) }
    var categoria by rememberSaveable { mutableStateOf((original?.categoria ?: compraOriginal?.categoria).orEmpty()) }
    // As pontas da transferência como ela está gravada: o importado pode vir sem conta.
    val pontasOriginais = original?.takeIf { it.natureza == Natureza.TRANSFERENCIA }?.let(Transferencia::deEPara)
    var de by rememberSaveable { mutableStateOf(pontasOriginais?.first.orEmpty()) }
    var para by rememberSaveable { mutableStateOf(pontasOriginais?.second.orEmpty()) }
    var cartao by rememberSaveable { mutableStateOf(compraOriginal?.cartao.orEmpty()) }
    var parcelas by rememberSaveable { mutableStateOf((compraOriginal?.parcelas ?: 1).toString()) }
    var erro by remember { mutableStateOf<ErroLancamento?>(null) }
    var erroCompra by remember { mutableStateOf<ErroCompra?>(null) }

    val dia = LocalDate.parse(data)
    val statusEfetivo = status ?: if (dia.isAfter(hoje)) StatusLancamento.PREVISTO else StatusLancamento.REALIZADO
    val centavos = Dinheiro.centavosDe(valor)
    val valorInvalido = valor.isNotBlank() && centavos == null
    val transferencia = !naCompra && natureza == Natureza.TRANSFERENCIA
    val numeroDeParcelas = parcelas.trim().toIntOrNull()?.takeIf { it in 1..ValidacaoCompra.PARCELAS_MAX }
    // O tipo Cartão é a opção null: a compra não é uma natureza de lançamento.
    val tipos: List<Natureza?> = when {
        compraOriginal != null -> listOf(null)
        soCategoria -> listOf(natureza)
        original != null -> listOf(Natureza.DESPESA, Natureza.RECEITA, Natureza.TRANSFERENCIA)
        else -> listOf(Natureza.DESPESA, Natureza.RECEITA, Natureza.TRANSFERENCIA, null)
    }

    AlertDialog(
        onDismissRequest = onFechar,
        title = { Text(original?.descricao ?: compraOriginal?.descricao ?: stringResource(R.string.lancamentos_novo)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (importado) Rotulo(stringResource(R.string.lancamentos_importado))
                if (doPush) Rotulo(stringResource(R.string.lancamentos_veio_do_push))
                Opcoes(
                    rotulo = stringResource(R.string.lancamentos_natureza),
                    opcoes = tipos,
                    escolhida = if (naCompra) null else natureza,
                    texto = { tipo -> if (tipo == null) stringResource(R.string.lancamentos_cartao) else textoNatureza(tipo) },
                    enabled = editavel,
                ) {
                    naCompra = it == null
                    if (it != null) {
                        // A conta já escolhida vira a origem da transferência.
                        if (it == Natureza.TRANSFERENCIA && de.isEmpty()) de = conta
                        natureza = it
                    }
                }
                OutlinedTextField(
                    value = valor,
                    onValueChange = { valor = it },
                    label = { Text(stringResource(R.string.lancamentos_valor)) },
                    singleLine = true,
                    enabled = editavel,
                    isError = valorInvalido,
                    supportingText = if (valorInvalido) {
                        { Text(stringResource(R.string.lancamentos_valor_exemplo)) }
                    } else {
                        null
                    },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
                CampoData(dia, editavel) { data = it.toString() }
                CampoDescricao(descricao, editavel) { descricao = it }
                if (naCompra) {
                    CamposDaCompra(cadastros, compraOriginal, cartao, parcelas, numeroDeParcelas, dia, editavel, { cartao = it }) { parcelas = it }
                } else {
                    Opcoes(
                        rotulo = stringResource(R.string.lancamentos_status),
                        opcoes = StatusLancamento.entries,
                        escolhida = statusEfetivo,
                        texto = {
                            stringResource(if (it == StatusLancamento.PREVISTO) R.string.lancamentos_previsto else R.string.lancamentos_realizado)
                        },
                        enabled = editavel,
                    ) { status = it }
                }
                if (transferencia) {
                    // Só o importado chega sem conta: o caixa todo, como na planilha.
                    val semConta = if (importado) listOf("" to stringResource(R.string.lancamentos_sem_conta)) else emptyList()
                    Seletor(
                        stringResource(R.string.lancamentos_de),
                        semConta + opcoesDeTransferencia(cadastros.contas, pontasOriginais?.first),
                        de,
                        enabled = editavel,
                    ) { de = it }
                    Seletor(
                        stringResource(R.string.lancamentos_para),
                        semConta + opcoesDeTransferencia(cadastros.contas, pontasOriginais?.second),
                        para,
                        enabled = editavel,
                    ) { para = it }
                } else if (!naCompra) {
                    Seletor(
                        stringResource(R.string.lancamentos_conta),
                        listOf("" to stringResource(R.string.lancamentos_sem_conta)) + opcoesDeConta(cadastros.contas, original?.conta),
                        conta,
                        enabled = editavel,
                    ) { conta = it }
                }
                // A transferência não é receita nem despesa. Só a que não se edita mostra a categoria, que é o que muda nela.
                if (!transferencia || soCategoria) {
                    Seletor(
                        stringResource(R.string.lancamentos_categoria),
                        listOf("" to stringResource(R.string.lancamentos_sem_categoria)) +
                            opcoesDeCategoria(cadastros.categorias, original?.categoria ?: compraOriginal?.categoria),
                        categoria,
                    ) { categoria = it }
                }
                val texto = when {
                    naCompra -> erroCompra?.let { mensagemCompra(it) }
                    transferencia && erro == ErroLancamento.CONTA_INVALIDA -> stringResource(R.string.lancamentos_erro_conta_transferencia)
                    else -> erro?.let { mensagem(it) }
                }
                texto?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    val absoluto = centavos ?: 0
                    if (naCompra && compraOriginal != null && doPush) {
                        erroCompra = onSalvarCompra(compraOriginal.copy(categoria = categoria.ifEmpty { null }))
                        if (erroCompra == null) onFechar()
                        return@TextButton
                    }
                    if (naCompra) {
                        erroCompra = onSalvarCompra(
                            Compra(
                                id = compraOriginal?.id.orEmpty(),
                                cartao = cartao,
                                data = dia,
                                descricao = descricao,
                                valorCentavos = -absoluto,
                                parcelas = numeroDeParcelas ?: 0,
                                categoria = categoria.ifEmpty { null },
                                origem = compraOriginal?.origem ?: Origem.MANUAL,
                            ),
                        )
                        if (erroCompra == null) onFechar()
                        return@TextButton
                    }
                    val novo = when {
                        original != null && soCategoria -> original.copy(categoria = categoria.ifEmpty { null })
                        transferencia -> {
                            val gravacao = Transferencia.gravacao(de, para, absoluto, cadastros.contas, original)
                            Lancamento(
                                id = original?.id.orEmpty(),
                                data = dia,
                                descricao = descricao,
                                valorCentavos = gravacao.valorCentavos,
                                status = statusEfetivo,
                                natureza = natureza,
                                conta = gravacao.conta,
                                contraConta = gravacao.contraConta,
                                recorrencia = original?.recorrencia,
                            )
                        }
                        else -> Lancamento(
                            id = original?.id.orEmpty(),
                            data = dia,
                            descricao = descricao,
                            valorCentavos = if (natureza == Natureza.RECEITA) absoluto else -absoluto,
                            status = statusEfetivo,
                            natureza = natureza,
                            conta = conta.ifEmpty { null },
                            categoria = categoria.ifEmpty { null },
                            recorrencia = original?.recorrencia,
                        )
                    }
                    erro = onSalvar(novo)
                    if (erro == null) onFechar()
                },
                enabled = soCategoria || (
                    centavos != null && centavos > 0 && descricao.isNotBlank() &&
                        (!transferencia || (de.isNotEmpty() && para.isNotEmpty() && de != para)) &&
                        (!naCompra || (cartao.isNotEmpty() && numeroDeParcelas != null))
                    ),
            ) { Text(stringResource(R.string.lancamentos_salvar)) }
        },
        dismissButton = {
            Row {
                if (original != null && original.origem != Origem.IMPORT) {
                    TextButton(onClick = {
                        onApagar(original)
                        onFechar()
                    }) { Text(stringResource(R.string.lancamentos_apagar)) }
                }
                if (compraOriginal != null) {
                    TextButton(onClick = {
                        onApagarCompra(compraOriginal)
                        onFechar()
                    }) { Text(stringResource(R.string.lancamentos_apagar)) }
                }
                TextButton(onClick = onFechar) { Text(stringResource(R.string.lancamentos_cancelar)) }
            }
        },
    )
}

@Composable
internal fun mensagem(erro: ErroLancamento): String = when (erro) {
    ErroLancamento.DESCRICAO_VAZIA -> stringResource(R.string.lancamentos_erro_descricao_vazia)
    ErroLancamento.DESCRICAO_LONGA ->
        stringResource(R.string.lancamentos_erro_descricao_longa, ValidacaoLancamento.DESCRICAO_MAX)
    ErroLancamento.VALOR_INVALIDO -> stringResource(R.string.lancamentos_erro_valor)
    ErroLancamento.REALIZADO_FUTURO -> stringResource(R.string.lancamentos_erro_realizado_futuro)
    ErroLancamento.CONTA_INVALIDA -> stringResource(R.string.lancamentos_erro_conta)
    ErroLancamento.CONTRA_CONTA_INVALIDA -> stringResource(R.string.lancamentos_erro_contra_conta)
    ErroLancamento.CATEGORIA_INVALIDA -> stringResource(R.string.lancamentos_erro_categoria)
    ErroLancamento.NATUREZA_INVALIDA -> stringResource(R.string.lancamentos_erro_natureza)
    ErroLancamento.IMPORTADO_IMUTAVEL -> stringResource(R.string.lancamentos_erro_importado)
    ErroLancamento.DO_PUSH_IMUTAVEL -> stringResource(R.string.lancamentos_erro_do_push)
    ErroLancamento.RECORRENCIA_IMUTAVEL -> stringResource(R.string.lancamentos_erro_recorrencia)
    ErroLancamento.INDISPONIVEL -> stringResource(R.string.lancamentos_erro_indisponivel)
    ErroLancamento.CARTAO_INVALIDO -> stringResource(R.string.lancamentos_erro_cartao)
}

@Preview(showBackground = true)
@Composable
private fun LancamentosScreenPreview() {
    val dia = LocalDate.of(2026, 12, 10)
    val cadastros = Cadastros(
        contas = listOf(Conta("c1", "Conta Exemplo", TipoConta.CAIXA, "p1")),
        categorias = listOf(Categoria("t", "Transporte"), Categoria("u", "Uber", mae = "t")),
    )
    val lancamentos = listOf(
        Lancamento("1", dia.withDayOfMonth(5), "Salário", 500_000, StatusLancamento.REALIZADO, Natureza.RECEITA, Origem.IMPORT),
        Lancamento("2", dia, "Uber", -2_350, StatusLancamento.REALIZADO, Natureza.DESPESA, categoria = "u", conta = "c1"),
        Lancamento("3", dia.withDayOfMonth(20), "Luz", -18_000, StatusLancamento.PREVISTO, Natureza.DESPESA),
    )
    val ancoras = listOf(Ancora("c1", dia.minusDays(1), 150_000))
    NoAzulTheme {
        LancamentosScreen(
            estado = EstadoLancamentos.Pronto(
                "casa",
                YearMonth.from(dia),
                lancamentos,
                cadastros,
                Conferencia.de(ancoras, lancamentos, cadastros.contas, dia),
                FluxoDoMes.de(ancoras, lancamentos, cadastros.contas, YearMonth.from(dia)),
            ),
            aviso = null,
            hoje = dia,
            onVoltar = {},
            onRecorrencias = {},
            onMesAnterior = {},
            onProximoMes = {},
            onEscolherConta = {},
            onSalvar = { null },
            onRealizar = {},
            onConferir = {},
            onApagar = {},
            onSalvarCompra = { null },
            onApagarCompra = {},
            onVoltarAsCompras = {},
            onDesfazer = {},
            onTentarDeNovo = {},
            onAvisoVisto = {},
        )
    }
}
