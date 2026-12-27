package br.com.rodorush.noazul.ui.lancamentos

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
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
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AvisoNoVermelho
import br.com.rodorush.noazul.fluxo.Coluna
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.fluxo.ContaNaConferencia
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import br.com.rodorush.noazul.fluxo.MenorSaldo
import br.com.rodorush.noazul.fluxo.MenoresSaldos
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.Transferencia
import br.com.rodorush.noazul.ui.comum.BotaoSugestao
import br.com.rodorush.noazul.ui.comum.FaixaSugestoes
import br.com.rodorush.noazul.ui.comum.Mensagem
import br.com.rodorush.noazul.ui.comum.Rotulo
import br.com.rodorush.noazul.ui.comum.SUGESTOES_PARA_ACEITAR_TODAS
import br.com.rodorush.noazul.ui.comum.nomesDasCategorias
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import br.com.rodorush.noazul.ui.theme.corDoPrevisto
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.koin.compose.viewmodel.koinViewModel

private val BRASIL: Locale = Locale.forLanguageTag("pt-BR")
private val FORMATO_MES = DateTimeFormatter.ofPattern("LLLL 'de' yyyy", BRASIL)

/** Abaixo desta altura, a de um celular deitado, o topo do fluxo de caixa rola com a lista. */
private const val ALTURA_DO_TOPO_FIXO_DP = 480
internal val FORMATO_DIA: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM", BRASIL)

/** A tela de lançamentos ligada ao [LancamentosViewModel]. */
@Composable
fun LancamentosRota(
    onVoltar: () -> Unit,
    onRecorrencias: () -> Unit,
    onCaixaDeEntrada: () -> Unit,
    viewModel: LancamentosViewModel = koinViewModel(),
) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val aviso by viewModel.aviso.collectAsStateWithLifecycle()
    LancamentosScreen(
        estado = estado,
        aviso = aviso,
        hoje = LocalDate.now(),
        onVoltar = onVoltar,
        onRecorrencias = onRecorrencias,
        onCaixaDeEntrada = onCaixaDeEntrada,
        onMesAnterior = viewModel::mesAnterior,
        onProximoMes = viewModel::proximoMes,
        onEscolherConta = viewModel::escolherConta,
        onAbrirNoDia = viewModel::abrirNoDia,
        onSalvar = viewModel::salvar,
        onRealizar = { viewModel.realizar(it) },
        onConferir = { viewModel.conferir(it) },
        onConferirConta = { conta, saldo -> viewModel.conferirConta(conta, saldo) },
        onApagar = viewModel::apagar,
        onSalvarCompra = viewModel::salvarCompra,
        onAceitarSugestoes = viewModel::aceitarSugestoes,
        onAceitarSugestoesDasCompras = viewModel::aceitarSugestoesDasCompras,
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
 * cada conta do fluxo de caixa, que escolhe o que a lista mostra, e a conferência, de todas as contas ou
 * só da escolhida. A barra leva às recorrências, de onde o previsto nasce sozinho. Com aviso do push à
 * espera, uma faixa leva à caixa de entrada.
 *
 * A compra no cartão entra pelo mesmo botão de adicionar e não vira linha: a linha é a fatura do
 * cartão, que soma as compras do ciclo. Tocar na fatura mostra as compras e deixa pôr o valor do banco.
 *
 * A linha sem categoria, de um lugar que já teve uma, mostra a que o app sugere, num botão que a aceita.
 * Com duas ou mais, o topo da lista aceita todas de uma vez.
 *
 * Os nomes seguem "Lancamentos" porque a tela nasceu como a lista de lançamentos do mês.
 *
 * @param onEscolherConta mostra só a conta do id, ou o total, com `null`.
 * @param onSalvar grava o lançamento e devolve o erro que impediu a gravação, ou `null`.
 * @param onConferir grava as âncoras para o saldo de cada conta no banco, pelo id, em centavos, com
 * sinal.
 * @param onConferirConta grava só a âncora da conta do id, para o saldo dela no banco, em centavos, com
 * sinal.
 * @param onAbrirNoDia mostra a conta do id, ou o total, com `null`, no mês do dia.
 * @param onSalvarCompra grava a compra e devolve o erro que impediu a gravação, ou `null`.
 * @param onAceitarSugestoes grava em cada lançamento a categoria que o app sugere para ele.
 * @param onAceitarSugestoesDasCompras grava em cada compra a categoria que o app sugere para ela.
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
    onCaixaDeEntrada: () -> Unit,
    onMesAnterior: () -> Unit,
    onProximoMes: () -> Unit,
    onEscolherConta: (String?) -> Unit,
    onAbrirNoDia: (String?, LocalDate) -> Unit,
    onSalvar: (Lancamento) -> ErroLancamento?,
    onRealizar: (Lancamento) -> Unit,
    onConferir: (Map<String, Long>) -> Unit,
    onConferirConta: (String, Long) -> Unit,
    onApagar: (Lancamento) -> Unit,
    onSalvarCompra: (Compra) -> ErroCompra?,
    onAceitarSugestoes: (List<Lancamento>) -> Unit,
    onAceitarSugestoesDasCompras: (List<Compra>) -> Unit,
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
    // Id da conta na conferência: vazio para todas, null sem diálogo.
    var conferindo by rememberSaveable { mutableStateOf<String?>(null) }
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
                    val topo: @Composable () -> Unit = {
                        FaixaContas(estado.conferencia, estado.fluxo.conta, onEscolherConta)
                        FaixaConferencia(
                            estado.conferencia,
                            estado.fluxo.conta,
                            onConferir = { conferindo = estado.fluxo.conta.orEmpty() },
                        )
                        if (estado.pendentes > 0) FaixaCaixaDeEntrada(estado.pendentes, onCaixaDeEntrada)
                        estado.menores?.let {
                            FaixaMenorSaldo(it, estado.fluxo.conta, hoje, estado.conferencia, onAbrirNoDia)
                        }
                        SeletorMes(estado.mes, onMesAnterior, onProximoMes)
                    }
                    // Com o celular deitado, o topo fixo não deixaria lugar para a lista: ele rola junto com ela.
                    val telaBaixa = LocalConfiguration.current.screenHeightDp < ALTURA_DO_TOPO_FIXO_DP
                    if (!telaBaixa) topo()
                    ListaLancamentos(
                        estado,
                        hoje,
                        topo = topo.takeIf { telaBaixa },
                        onEditar = { editando = it },
                        onFatura = { faturaAberta = it },
                        onRealizar = onRealizar,
                        onAceitarSugestoes = onAceitarSugestoes,
                    )
                }
            }
        }
    }

    val idConferida = conferindo
    if (pronto != null && idConferida != null) {
        val fechar = { conferindo = null }
        if (idConferida.isEmpty()) {
            DialogoConferencia(
                pronto.conferencia,
                onConferir = {
                    onConferir(it)
                    fechar()
                },
                onFechar = fechar,
            )
        } else {
            // A conta que saiu do fluxo de caixa ou foi arquivada não se confere, e o diálogo some.
            pronto.conferencia.contas.firstOrNull { it.conta.id == idConferida }?.let {
                DialogoConferenciaDaConta(
                    it,
                    semConta = pronto.conferencia.realizadosSemConta,
                    onAbrir = { lancamento -> editando = lancamento },
                    onConferir = { saldo ->
                        onConferirConta(idConferida, saldo)
                        fechar()
                    },
                    onFechar = fechar,
                )
            }
        }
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
                sugestao = pronto.sugestao,
                lugares = pronto.lugares,
            )
        } else {
            // O id que saiu da lista não mostra nada, para não virar um lançamento novo.
            pronto.lancamento(id)?.let {
                DialogoLancamento(it, pronto.cadastros, it.data, hoje, onSalvar, onApagar, fechar, sugestao = pronto.sugestao)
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
                sugestao = pronto.sugestao,
                onAceitarSugestoes = onAceitarSugestoesDasCompras,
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
                sugestao = pronto.sugestao,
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
 * O dia da última conferência da conta [escolhida], com o botão que confere só ela. No total, com a
 * [escolhida] em `null`, o dia da conferência mais antiga entre as contas, e o botão confere todas.
 */
@Composable
private fun FaixaConferencia(conferencia: Conferencia, escolhida: String?, onConferir: () -> Unit) {
    val conta = conferencia.contas.firstOrNull { it.conta.id == escolhida }
    val dia = if (conta != null) conta.conferidaEm else conferencia.conferidaEm
    Row(
        Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            if (dia == null) {
                Text(
                    stringResource(if (conta != null) R.string.conferencia_nenhuma_na_conta else R.string.conferencia_nenhuma),
                    style = MaterialTheme.typography.bodyMedium,
                )
            } else {
                Text(
                    stringResource(
                        if (conta == null && conferencia.emDiasDiferentes) R.string.conferencia_mais_antiga else R.string.conferencia_em,
                        dia.format(FORMATO_DIA),
                    ),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                val semConferencia = if (conta == null) conferencia.contasSemConferencia else 0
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
 * O menor saldo até o fim do mês seguinte, onde o casal lê antes de percorrer a lista. No total, uma linha
 * por conta que fica no vermelho, ou uma só, que diz que nenhuma fica. Com a conta [escolhida], o menor saldo
 * dela, mesmo positivo. A conta sem conferência não tem linha: a faixa da conferência já diz que falta.
 *
 * @param onAbrir abre a conta, ou o total, com `null`, no mês do dia do menor saldo.
 */
@Composable
private fun FaixaMenorSaldo(
    menores: MenoresSaldos,
    escolhida: String?,
    hoje: LocalDate,
    conferencia: Conferencia,
    onAbrir: (String?, LocalDate) -> Unit,
) {
    val ate = menores.ate.format(FORMATO_DIA)
    if (escolhida != null) {
        menores.contas.firstOrNull { it.conta?.id == escolhida }?.let {
            val valor = Dinheiro.formatar(it.menor.saldoCentavos)
            LinhaMenorSaldo(stringResource(R.string.menor_saldo_da_conta, ate, valor, textoDoDia(it.menor.data, hoje)), it, onAbrir)
        }
        return
    }
    val noVermelho = menores.noVermelho
    if (noVermelho.isEmpty() && menores.contas.isNotEmpty()) {
        Text(
            stringResource(if (conferencia.contasSemConferencia > 0) R.string.menor_saldo_nenhuma_conferida else R.string.menor_saldo_nenhuma, ate),
            Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    noVermelho.forEach { LinhaMenorSaldo(textoNoVermelho(it, hoje, conferencia.noBanco(it.conta?.id)), it, onAbrir) }
}

/** Uma linha da [FaixaMenorSaldo], em vermelho quando o saldo fica negativo. Tocar abre a conta no mês do [menor]. */
@Composable
private fun LinhaMenorSaldo(texto: String, menor: MenorSaldo, onAbrir: (String?, LocalDate) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button) { onAbrir(menor.conta?.id, menor.menor.data) }
            .heightIn(min = 48.dp)
            .padding(horizontal = 16.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            texto,
            Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium,
            color = if (menor.primeiroNegativo != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
        )
        // Só o sinal de que a linha se toca: o texto dela já diz a conta e o dia.
        Icon(painterResource(R.drawable.ic_proximo), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** A conta que fica no vermelho: quando entra, se ainda piora depois, e o menor saldo com o dia. */
@Composable
private fun textoNoVermelho(m: MenorSaldo, hoje: LocalDate, noBanco: Long?): String {
    val nome = m.conta?.nome ?: stringResource(R.string.menor_saldo_total)
    val valor = Dinheiro.formatar(m.menor.saldoCentavos)
    val dia = textoDoDia(m.menor.data, hoje)
    return when (m.aviso(hoje, noBanco)) {
        AvisoNoVermelho.JA_ESTA -> stringResource(R.string.menor_saldo_ja_esta, nome, Dinheiro.formatar(noBanco ?: m.menor.saldoCentavos))
        AvisoNoVermelho.JA_ESTA_E_PIORA -> stringResource(R.string.menor_saldo_ja_no_vermelho, nome, valor, dia)
        AvisoNoVermelho.FICA_HOJE -> stringResource(R.string.menor_saldo_fica_hoje, nome, valor)
        AvisoNoVermelho.FICA -> stringResource(R.string.menor_saldo_fica, nome, valor, dia)
        AvisoNoVermelho.ENTRA_E_PIORA ->
            stringResource(R.string.menor_saldo_entra_e_piora, nome, textoDoDia(m.primeiroNegativo ?: hoje, hoje), valor, dia)
    }
}

/** "hoje", ou "em 11/01". */
@Composable
private fun textoDoDia(dia: LocalDate, hoje: LocalDate): String =
    if (dia == hoje) stringResource(R.string.menor_saldo_hoje) else stringResource(R.string.menor_saldo_no_dia, dia.format(FORMATO_DIA))

/** Quantos avisos do push esperam na caixa de entrada, com o botão que leva a ela. */
@Composable
private fun FaixaCaixaDeEntrada(pendentes: Int, onAbrir: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            pluralStringResource(R.plurals.caixa_de_entrada_faixa, pendentes, pendentes),
            Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.primary,
        )
        TextButton(onClick = onAbrir) { Text(stringResource(R.string.caixa_de_entrada_titulo)) }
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
                    DicaDaConferencia(R.string.conferencia_dica)
                    if (conferencia.semConta != 0L) DicaDaConferencia(R.string.conferencia_dica_sem_conta)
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
 * Conferência do saldo de uma [conta] só: as outras ficam como estão. Os realizados sem conta aparecem
 * embaixo, porque o que é desta conta já está no saldo do banco e continua contando no total até ganhar a
 * conta. A lista avisa e não trava o Salvar.
 *
 * @param semConta os realizados sem conta desde a última conferência de todas.
 * @param onAbrir abre o lançamento do id por cima, para receber a conta. O saldo digitado fica.
 * @param onConferir recebe o saldo da conta em centavos, com sinal.
 */
@Composable
private fun DialogoConferenciaDaConta(
    conta: ContaNaConferencia,
    semConta: List<Lancamento>,
    onAbrir: (String) -> Unit,
    onConferir: (Long) -> Unit,
    onFechar: () -> Unit,
) {
    var texto by rememberSaveable { mutableStateOf("") }
    val saldo = Dinheiro.centavosComSinalDe(texto)
    val diferenca = saldo?.let(conta::diferenca)

    AlertDialog(
        onDismissRequest = onFechar,
        title = { Text(stringResource(R.string.conferencia_titulo_conta, conta.conta.nome)) },
        text = {
            Column(
                Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(stringResource(R.string.conferencia_instrucao_conta))
                CampoDaConta(conta, texto, ultimo = true, onTexto = { texto = it })
                if (diferenca != null && diferenca != 0L) DicaDaConferencia(R.string.conferencia_dica)
                if (semConta.isNotEmpty()) {
                    Rotulo(stringResource(R.string.conferencia_realizados_sem_conta))
                    semConta.forEach { l ->
                        ListItem(
                            headlineContent = { Text(l.descricao) },
                            supportingContent = { Text(l.data.format(FORMATO_DIA)) },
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
private fun DicaDaConferencia(@StringRes texto: Int) {
    Text(
        stringResource(texto),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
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
    // O cursor fica aqui, e não só o texto: na troca do sinal ele vai para o fim. Parado onde estava, o
    // próximo dígito entraria antes do "-" ou no meio do número.
    var editado by remember { mutableStateOf(noFim(texto)) }
    val campo = if (editado.text == texto) editado else noFim(texto)
    OutlinedTextField(
        value = campo,
        onValueChange = {
            editado = it
            if (it.text != texto) onTexto(it.text)
        },
        label = { Text(conta.conta.nome) },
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

/** O [texto] com o cursor depois do último caractere. */
private fun noFim(texto: String) = TextFieldValue(texto, TextRange(texto.length))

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
 *
 * @param topo o que rola junto, antes da lista, ou `null` quando fica fixo acima dela.
 */
@Composable
private fun ListaLancamentos(
    pronto: EstadoLancamentos.Pronto,
    hoje: LocalDate,
    topo: (@Composable () -> Unit)?,
    onEditar: (String) -> Unit,
    onFatura: (String) -> Unit,
    onRealizar: (Lancamento) -> Unit,
    onAceitarSugestoes: (List<Lancamento>) -> Unit,
) {
    val fluxo = pronto.fluxo
    val comSugestao = fluxo.linhas.map { it.lancamento }.filter { pronto.sugestao.para(it) != null }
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
        topo?.let { item { Column { it() } } }
        if (comSugestao.size >= SUGESTOES_PARA_ACEITAR_TODAS) {
            item {
                FaixaSugestoes(comSugestao.size, Modifier.padding(start = 16.dp, end = 8.dp)) { onAceitarSugestoes(comSugestao) }
            }
        }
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
                fatura?.takeIf { it.projecao != null }?.let { textoProjetada(it) },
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
            val sugerida = pronto.sugestao.para(l)?.let { nomes[it] }
            ListItem(
                headlineContent = { Text(l.descricao) },
                supportingContent = {
                    Column {
                        Text(detalhe)
                        sugerida?.let { BotaoSugestao(it) { onAceitarSugestoes(listOf(l)) } }
                    }
                },
                trailingContent = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(horizontalAlignment = Alignment.End) {
                            Text(Dinheiro.formatar(linha.valor), style = MaterialTheme.typography.bodyLarge)
                            linha.saldo?.let {
                                Text(Dinheiro.formatar(it), style = MaterialTheme.typography.bodySmall, color = corDoSaldo(it))
                            }
                        }
                        // A fatura que os estornos zeraram não tem o que pagar, e a projetada ainda é estimativa.
                        if (ehPrevisto && l.origem == Origem.MANUAL && l.valorCentavos != 0L && fatura?.projecao == null) {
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

/** O que da fatura projetada já foi gasto: o resto do valor da linha é estimativa. */
@Composable
private fun textoProjetada(fatura: Fatura): String =
    if (fatura.itens.isEmpty()) {
        stringResource(R.string.fluxo_fatura_projetada_sem_compras)
    } else {
        stringResource(R.string.fluxo_fatura_projetada, Dinheiro.formatar(-fatura.derivada.valorCentavos))
    }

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
            onCaixaDeEntrada = {},
            onMesAnterior = {},
            onProximoMes = {},
            onEscolherConta = {},
            onAbrirNoDia = { _, _ -> },
            onSalvar = { null },
            onRealizar = {},
            onConferir = {},
            onConferirConta = { _, _ -> },
            onApagar = {},
            onSalvarCompra = { null },
            onAceitarSugestoes = {},
            onAceitarSugestoesDasCompras = {},
            onApagarCompra = {},
            onVoltarAsCompras = {},
            onDesfazer = {},
            onTentarDeNovo = {},
            onAvisoVisto = {},
        )
    }
}
