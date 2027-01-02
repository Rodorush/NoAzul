package br.com.rodorush.noazul.ui.lancamentos

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AvisoNoVermelho
import br.com.rodorush.noazul.fluxo.Coluna
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import br.com.rodorush.noazul.fluxo.LinhaDoFluxo
import br.com.rodorush.noazul.fluxo.MenorSaldo
import br.com.rodorush.noazul.fluxo.SaldoNoFim
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.Transferencia
import br.com.rodorush.noazul.lancamento.podeConfirmar
import br.com.rodorush.noazul.lancamento.podeMudar
import br.com.rodorush.noazul.lancamento.podeRealizar
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.ui.comum.AcimaDoTeclado
import br.com.rodorush.noazul.ui.comum.BotaoBaixa
import br.com.rodorush.noazul.ui.comum.BotaoSugestao
import br.com.rodorush.noazul.ui.comum.CampoDaConta
import br.com.rodorush.noazul.ui.comum.DialogoConferenciaDaConta
import br.com.rodorush.noazul.ui.comum.DicaDaConferencia
import br.com.rodorush.noazul.ui.comum.FORMATO_DIA
import br.com.rodorush.noazul.ui.comum.FaixaSugestoes
import br.com.rodorush.noazul.ui.comum.LocalToqueDuplo
import br.com.rodorush.noazul.ui.comum.Mensagem
import br.com.rodorush.noazul.ui.comum.SUGESTOES_PARA_A_FAIXA
import br.com.rodorush.noazul.ui.comum.SeletorMes
import br.com.rodorush.noazul.ui.comum.comSinal
import br.com.rodorush.noazul.ui.comum.ignorarToqueNoQueMudou
import br.com.rodorush.noazul.ui.comum.marcaDoPush
import br.com.rodorush.noazul.ui.comum.nomesDasCategorias
import br.com.rodorush.noazul.ui.comum.mesCurto
import br.com.rodorush.noazul.ui.comum.textoNoCampo
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import br.com.rodorush.noazul.ui.theme.corDoPrevisto
import br.com.rodorush.noazul.ui.theme.corDoSaldo
import br.com.rodorush.noazul.ui.theme.corDoValor
import java.time.LocalDate
import java.time.YearMonth
import org.koin.compose.viewmodel.koinViewModel

/** Abaixo desta altura, a de um celular deitado, o topo do fluxo de caixa rola com a lista. */
private const val ALTURA_DO_TOPO_FIXO_DP = 480

/** A do cadeado e a do ✓: menos que o padrão de 48 dp, para sobrar linha para a descrição. A altura fica em 48 dp. */
private val LARGURA_DO_BOTAO = 40.dp

/** A tela de lançamentos ligada ao [LancamentosViewModel]. */
@Composable
fun LancamentosRota(
    onVoltar: () -> Unit,
    onRecorrencias: () -> Unit,
    onRelatorios: () -> Unit,
    onCaixaDeEntrada: () -> Unit,
    viewModel: LancamentosViewModel = koinViewModel(),
) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val aviso by viewModel.aviso.collectAsStateWithLifecycle()
    val hoje by viewModel.dia.collectAsStateWithLifecycle()
    val aCaminho by viewModel.aCaminho.collectAsStateWithLifecycle()
    LancamentosScreen(
        estado = estado,
        aviso = aviso,
        hoje = hoje,
        onVoltar = onVoltar,
        onRecorrencias = onRecorrencias,
        onRelatorios = onRelatorios,
        onCaixaDeEntrada = onCaixaDeEntrada,
        onMesAnterior = viewModel::mesAnterior,
        onProximoMes = viewModel::proximoMes,
        onEscolherConta = viewModel::escolherConta,
        onAbrirNoDia = viewModel::abrirNoDia,
        onSalvar = { lancamento, eraPrevisto, aoTerminar -> viewModel.salvar(lancamento, eraPrevisto = eraPrevisto, aoTerminar = aoTerminar) },
        onRealizar = { viewModel.realizar(it) },
        onConfirmar = { viewModel.confirmar(it) },
        onDarBaixa = viewModel::darBaixa,
        onConfirmarPrevista = viewModel::confirmarPrevista,
        aCaminho = aCaminho,
        onConferir = { viewModel.conferir(it) },
        onConferirConta = { conta, saldo -> viewModel.conferirConta(conta, saldo) },
        onApagar = viewModel::apagar,
        onSalvarFatura = viewModel::salvar,
        onSalvarCompra = viewModel::salvarCompra,
        onAceitarSugestoes = viewModel::aceitarSugestoes,
        onAceitarSugestoesDasCompras = viewModel::aceitarSugestoesDasCompras,
        onApagarCompra = viewModel::apagarCompra,
        onCadastrarCategoria = viewModel::cadastrarCategoria,
        onDarNome = viewModel::darNome,
        onVoltarAsCompras = viewModel::voltarAsCompras,
        onDesfazer = viewModel::desfazer,
        onTentarDeNovo = viewModel::tentarDeNovo,
        onAvisoVisto = viewModel::avisoVisto,
    )
}

/**
 * O fluxo de caixa de um mês, como a aba da planilha: os lançamentos em ordem de data, cada um com
 * o saldo depois dele, e o previsto destacado como a célula amarela. Lança à mão, confirma o valor do
 * previsto, marca-o como realizado e apaga o manual, com desfazer. No topo, o saldo de hoje no banco no total e em
 * cada conta do fluxo de caixa, que escolhe o que a lista mostra, e a conferência, de todas as contas ou
 * só da escolhida. Ao lado das contas, cada fatura a pagar, com o gasto até agora. A barra leva aos relatórios e às recorrências, de onde o previsto nasce sozinho. Com aviso do push à
 * espera, uma faixa leva à caixa de entrada.
 *
 * A compra no cartão entra pelo mesmo botão de adicionar e não vira linha: a linha é a fatura do
 * cartão, que soma as compras do ciclo. Tocar na fatura mostra as compras e deixa pôr o valor do banco.
 *
 * A linha sem categoria, de um lugar que já teve uma, mostra a que o app sugere, num botão que a aceita.
 * Com duas ou mais, o topo da lista abre a janela que as mostra e aceita as marcadas. A linha do aviso do banco perto de um previsto parecido
 * mostra o botão que dá baixa nele.
 *
 * Os nomes seguem "Lancamentos" porque a tela nasceu como a lista de lançamentos do mês.
 *
 * @param onEscolherConta mostra só a conta do id, ou o total, com `null`.
 * @param onSalvar grava o lançamento do formulário, como em [DialogoLancamento].
 * @param onConfirmar confirma o valor do previsto que pode mudar. Na fatura, a soma das compras vira o valor do banco.
 * @param onDarBaixa paga com o lançamento do aviso do banco o previsto que o app aponta para ele.
 * @param onConfirmarPrevista confirma com a compra do aviso do banco a prevista que o app aponta para ela.
 * @param aCaminho os ids das linhas e das compras que esperam o servidor, por uma baixa, por confirmar ou por uma edição: elas
 * não se tocam até ele responder.
 * @param onConferir grava as âncoras para o saldo de cada conta no banco, pelo id, em centavos, com
 * sinal.
 * @param onConferirConta grava só a âncora da conta do id, para o saldo dela no banco, em centavos, com
 * sinal.
 * @param onAbrirNoDia mostra o total no mês do dia.
 * @param onSalvarFatura grava a fatura e devolve o erro, ou `null`. O `true` diz que a soma das compras é o valor do
 * banco.
 * @param onSalvarCompra grava a compra e devolve o erro que impediu a gravação, ou `null`. O `true` mantém o
 * estorno que está no servidor.
 * @param onAceitarSugestoes grava em cada lançamento a categoria que o app sugere para ele.
 * @param onAceitarSugestoesDasCompras grava em cada compra a categoria que o app sugere para ela.
 * @param onCadastrarCategoria grava a categoria cadastrada pelo formulário e devolve o id dela, ou o erro.
 * @param onDarNome grava o nome dado, no formulário, ao lugar do que veio do push.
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
    onRelatorios: () -> Unit,
    onCaixaDeEntrada: () -> Unit,
    onMesAnterior: () -> Unit,
    onProximoMes: () -> Unit,
    onEscolherConta: (String?) -> Unit,
    onAbrirNoDia: (LocalDate) -> Unit,
    onSalvar: (Lancamento, Boolean, (FalhaNoPrevisto?) -> Boolean) -> ErroLancamento?,
    onRealizar: (Lancamento) -> Unit,
    onConfirmar: (Lancamento) -> Unit,
    onDarBaixa: (Lancamento) -> Unit,
    onConfirmarPrevista: (Compra) -> Unit,
    aCaminho: Set<String>,
    onConferir: (Map<String, Long>) -> Unit,
    onConferirConta: (String, Long) -> Unit,
    onApagar: (Lancamento) -> Unit,
    onSalvarFatura: (Lancamento, Boolean) -> ErroLancamento?,
    onSalvarCompra: (Compra, Boolean) -> ErroCompra?,
    onAceitarSugestoes: (List<Lancamento>) -> Unit,
    onAceitarSugestoesDasCompras: (List<Compra>) -> Unit,
    onApagarCompra: (Compra) -> Unit,
    onCadastrarCategoria: (Categoria) -> NovaCategoria,
    onDarNome: (MudancaDeNome) -> Unit,
    onVoltarAsCompras: (Fatura) -> Unit,
    onDesfazer: () -> Unit,
    onTentarDeNovo: () -> Unit,
    onAvisoVisto: () -> Unit,
) {
    // Id do lançamento aberto no formulário: vazio num lançamento novo, null sem formulário.
    var editando by rememberSaveable { mutableStateOf<String?>(null) }
    // O previsto do formulário, como estava ao abrir. Sem o Saveable: girada a tela com a edição a caminho, a resposta não
    // acha o formulário novo, e é a saída do mês que o fecha.
    var aoAbrir by remember { mutableStateOf<Lancamento?>(null) }
    // Ids da fatura e da compra abertas, ou null. A compra abre por cima da fatura dela.
    var faturaAberta by rememberSaveable { mutableStateOf<String?>(null) }
    var compraAberta by rememberSaveable { mutableStateOf<String?>(null) }
    // Id da conta na conferência: vazio para todas, null sem diálogo.
    var conferindo by rememberSaveable { mutableStateOf<String?>(null) }
    val snackbar = remember { SnackbarHostState() }
    MostrarAviso(aviso, snackbar, onDesfazer, onAvisoVisto)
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
                    IconButton(onClick = onRelatorios) {
                        Icon(painterResource(R.drawable.ic_relatorios), stringResource(R.string.relatorios_titulo))
                    }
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
        // Com a fatura aberta, o aviso aparece nela: aqui ele ficaria atrás.
        snackbarHost = { if (faturaAberta == null) SnackbarHost(snackbar) },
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
                        FaixaContas(
                            estado,
                            Faturas.porPagar(estado.faturas, estado.cadastros.contas, hoje),
                            hoje,
                            onEscolherConta,
                            onFatura = { faturaAberta = it },
                        )
                        FaixaConferencia(
                            estado.conferencia,
                            estado.fluxo.conta,
                            onConferir = { conferindo = estado.fluxo.conta.orEmpty() },
                        )
                        textoDaCaixa(estado.pendentes, estado.semCategoria)?.let { FaixaCaixaDeEntrada(it, onCaixaDeEntrada) }
                        estado.menorSaldo?.let { FaixaMenorSaldo(it, hoje, estado.conferencia, onAbrirNoDia) }
                        SeletorMes(estado.mes, onMesAnterior, onProximoMes)
                    }
                    // Com o celular deitado, o topo fixo não deixaria lugar para a lista: ele rola junto com ela.
                    val telaBaixa = LocalConfiguration.current.screenHeightDp < ALTURA_DO_TOPO_FIXO_DP
                    if (!telaBaixa) topo()
                    ListaLancamentos(
                        estado,
                        hoje,
                        topo = topo.takeIf { telaBaixa },
                        onEditar = { tocado ->
                            editando = tocado
                            aoAbrir = estado.lancamento(tocado)?.takeIf { it.status == StatusLancamento.PREVISTO }
                        },
                        onFatura = { faturaAberta = it },
                        onRealizar = onRealizar,
                        onConfirmar = onConfirmar,
                        onDarBaixa = onDarBaixa,
                        aCaminho = aCaminho,
                        onAceitarSugestoes = onAceitarSugestoes,
                    )
                }
            }
        }
    }

    val idConferida = conferindo
    if (pronto != null && idConferida != null) {
        val fechar = { conferindo = null }
        val nomes = nomesDasContas(pronto.cadastros.contas)
        if (idConferida.isEmpty()) {
            DialogoConferencia(
                pronto.conferencia,
                nomes,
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
                    nomes.getValue(idConferida),
                    semConta = pronto.conferencia.realizadosSemConta,
                    onAbrir = { lancamento -> editando = lancamento },
                    onConferir = { saldo ->
                        onConferirConta(idConferida, saldo)
                        fechar()
                    },
                    onFechar = fechar,
                    nomes = pronto.cadastros.nomes,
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
                dataInicial = hoje,
                hoje,
                onSalvar,
                onApagar,
                onCadastrarCategoria,
                fechar,
                pronto.fluxo.conta,
                onSalvarCompra = onSalvarCompra,
                sugestao = pronto.sugestao,
                lugares = pronto.lugares,
            )
        } else {
            // O id que saiu da lista não mostra nada, para não virar um lançamento novo, e não reabre se voltar. O previsto
            // que saiu do mês com o formulário aberto, por um aviso que o pagou noutro dia ou pela própria edição, continua
            // nele até o Salvar terminar ou o casal o fechar.
            val doFormulario = pronto.lancamento(id) ?: aoAbrir?.takeIf { it.id == id }
            LaunchedEffect(doFormulario == null) { if (doFormulario == null) fechar() }
            doFormulario?.let {
                DialogoLancamento(
                    it,
                    pronto.cadastros,
                    it.data,
                    hoje,
                    onSalvar,
                    onApagar,
                    onCadastrarCategoria,
                    fechar,
                    sugestao = pronto.sugestao,
                    onDarNome = onDarNome,
                )
            }
        }
    }

    val idFatura = faturaAberta
    if (pronto != null && idFatura != null) {
        // A fatura que sumiu, como a da última compra apagada, fecha o diálogo, e ele não reabre se ela voltar.
        val sumiu = pronto.faturas.none { it.id == idFatura }
        LaunchedEffect(sumiu) { if (sumiu) faturaAberta = null }
        pronto.faturas.firstOrNull { it.id == idFatura }?.let {
            DialogoFatura(
                fatura = it,
                vizinhas = Faturas.vizinhas(pronto.faturas, it),
                uso = Faturas.usoDoLimite(it.cartao, pronto.faturas, hoje),
                cadastros = pronto.cadastros,
                hoje = hoje,
                onTrocar = { outra -> faturaAberta = outra.id },
                onSalvar = onSalvarFatura,
                onVoltarAsCompras = onVoltarAsCompras,
                onAbrirCompra = { compra -> compraAberta = compra },
                onFechar = { faturaAberta = null },
                sugestao = pronto.sugestao,
                onAceitarSugestoes = onAceitarSugestoesDasCompras,
                previstas = pronto.previstas,
                aCaminho = aCaminho,
                onConfirmarPrevista = onConfirmarPrevista,
                barra = snackbar,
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
                onCadastrarCategoria,
                onFechar = { compraAberta = null },
                compraOriginal = it,
                onSalvarCompra = onSalvarCompra,
                onApagarCompra = onApagarCompra,
                sugestao = pronto.sugestao,
                onDarNome = onDarNome,
            )
        }
    }
}

/**
 * "Todas" e uma entrada por conta ativa do fluxo de caixa, cada uma com o que o app espera no banco hoje, o mesmo
 * número da conferência, e o saldo no fim do mês à vista, se ele não for só o mesmo. A escolhida é a que a lista mostra.
 * Depois das contas, uma entrada por fatura a pagar, que a abre, com o gasto até agora e quanto ela deve somar no
 * fechamento.
 *
 * @param faturas as que ainda não foram pagas, de todos os cartões.
 */
@Composable
private fun FaixaContas(
    pronto: EstadoLancamentos.Pronto,
    faturas: List<Fatura>,
    hoje: LocalDate,
    onEscolher: (String?) -> Unit,
    onFatura: (String) -> Unit,
) {
    val nomes = nomesDasContas(pronto.cadastros.contas)
    val escolhida = pronto.fluxo.conta
    val conta: @Composable (String?, String, Long?) -> Unit = { id, nome, saldo ->
        FilterChip(
            selected = escolhida == id,
            onClick = { onEscolher(id) },
            label = { NomeEValores(nome, saldo?.let { daConta(it, pronto.noFim[id], pronto.mes, hoje) }.orEmpty()) },
        )
    }
    LazyRow(
        Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item { conta(null, stringResource(R.string.fluxo_todas), pronto.conferencia.total) }
        items(pronto.conferencia.contas, key = { it.conta.id }) { c ->
            conta(c.conta.id, nomes.getValue(c.conta.id), c.esperadoNoBanco)
        }
        items(faturas, key = { it.id }) { f ->
            val nome = stringResource(R.string.fluxo_fatura_a_pagar, f.lancamento.descricao, f.lancamento.data.format(FORMATO_DIA))
            AssistChip(onClick = { onFatura(f.id) }, label = { NomeEValores(nome, daFatura(f, hoje)) })
        }
    }
}

/** O valor de agora ou o projetado de uma conta ou de uma fatura, com o que ele é. */
private data class ValorNoTopo(val rotulo: String, val centavos: Long, val cor: Color)

/** O [saldo] de hoje e o do fim do [mes], que falta quando só repetiria o de hoje e no mês de antes da primeira conferência. */
@Composable
private fun daConta(saldo: Long, noFim: SaldoNoFim?, mes: YearMonth, hoje: LocalDate): List<ValorNoTopo> = listOfNotNull(
    ValorNoTopo(stringResource(R.string.fluxo_hoje), saldo, corDoSaldo(saldo, projecao = false)),
    noFim?.takeUnless { it.repete(saldo) }?.let {
        val rotulo = stringResource(R.string.fluxo_fim_do_mes, mesCurto(mes))
        ValorNoTopo(rotulo, it.saldoCentavos, corDoSaldo(it.saldoCentavos, it.ehProjecao(hoje)))
    },
)

/** A despesa vem sem o sinal, e é ele que dá a cor. */
@Composable
private fun daFatura(fatura: Fatura, hoje: LocalDate): List<ValorNoTopo> {
    val gasto = fatura.lancamento.valorCentavos
    val aoFechar = fatura.noFluxo.valorCentavos
    // Na que ainda soma as compras, o valor é o gasto até agora. Nas outras, o que falta pagar.
    val rotulo = if (fatura.gravada == null && fatura.aberta(hoje)) R.string.fluxo_ate_agora else R.string.fluxo_a_pagar
    return listOfNotNull(
        ValorNoTopo(stringResource(rotulo), -gasto, corDoSaldo(gasto, projecao = false)),
        ValorNoTopo(stringResource(R.string.fluxo_ao_fechar), -aoFechar, corDoSaldo(aoFechar, projecao = true)).takeIf { fatura.projetada },
    )
}

/** O [nome] e, embaixo, cada valor na cor dele, ou "sem conferência", sem nenhum. */
@Composable
private fun NomeEValores(nome: String, valores: List<ValorNoTopo>) {
    Column(
        Modifier
            .width(IntrinsicSize.Max)
            .padding(vertical = 6.dp),
    ) {
        Text(nome)
        if (valores.isEmpty()) Text(stringResource(R.string.fluxo_sem_conferencia), style = MaterialTheme.typography.bodySmall)
        for ((rotulo, centavos, cor) in valores) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(rotulo, Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                Text(Dinheiro.formatar(centavos), color = cor, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
            }
        }
    }
}

/**
 * O dia da última conferência da conta [escolhida] e quanto se pode gastar nela com o cheque especial, com o botão que
 * confere só ela. No total, com a [escolhida] em `null`, o dia da conferência mais antiga entre as contas, e o botão
 * confere todas.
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
        // A folga é para as três linhas da conta com cheque especial não encostarem nos cartões.
        Column(
            Modifier
                .weight(1f)
                .padding(vertical = 8.dp),
        ) {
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
            conta?.conta?.chequeEspecialCentavos?.let {
                val limite = stringResource(R.string.fluxo_cheque_especial, Dinheiro.formatar(it))
                val disponivel = conta.disponivel?.let { sobra -> stringResource(R.string.fluxo_disponivel, Dinheiro.formatar(sobra)) }
                Text(
                    listOfNotNull(limite, disponivel).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        TextButton(onClick = onConferir) { Text(stringResource(R.string.conferencia_conferir)) }
    }
}

/**
 * O menor saldo do total até o fim do mês seguinte, onde o casal lê antes de percorrer a lista: em vermelho quando o do
 * banco já é negativo, e em laranja quando ele ainda vai ficar, com o que passa do cheque especial das contas. Aparece
 * igual com uma conta escolhida.
 *
 * @param conferencia de onde saem o que o app espera no banco hoje e o cheque especial das contas.
 * @param onAbrir abre o total no mês do dia do menor saldo.
 */
@Composable
private fun FaixaMenorSaldo(menor: MenorSaldo, hoje: LocalDate, conferencia: Conferencia, onAbrir: (LocalDate) -> Unit) {
    val noBanco = conferencia.total
    val texto = textoDoMenorSaldo(menor, hoje, noBanco)
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button) { onAbrir(menor.menor.data) }
            .heightIn(min = 48.dp)
            .padding(horizontal = 16.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            when (val fora = menor.foraDoChequeEspecial(hoje, noBanco, conferencia.chequeEspecial)) {
                null -> texto
                0L -> stringResource(R.string.menor_saldo_cabe_no_cheque, texto)
                else -> stringResource(R.string.menor_saldo_passa_do_cheque, texto, Dinheiro.formatar(fora))
            },
            Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium,
            color = when (menor.aviso(hoje, noBanco)) {
                null -> MaterialTheme.colorScheme.onSurfaceVariant
                AvisoNoVermelho.JA_ESTA, AvisoNoVermelho.JA_ESTA_E_PIORA -> corDoSaldo(menor.menor.saldoCentavos, projecao = false)
                else -> corDoSaldo(menor.menor.saldoCentavos, projecao = true)
            },
        )
        // Só o sinal de que a linha se toca: o texto dela já diz o dia.
        Icon(painterResource(R.drawable.ic_proximo), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Quando o total entra no vermelho, se ainda piora depois, e o menor saldo com o dia. */
@Composable
private fun textoDoMenorSaldo(m: MenorSaldo, hoje: LocalDate, noBanco: Long?): String {
    val valor = Dinheiro.formatar(m.menor.saldoCentavos)
    val dia = textoDoDia(m.menor.data, hoje)
    return when (m.aviso(hoje, noBanco)) {
        null -> stringResource(R.string.menor_saldo_no_azul, m.ate.format(FORMATO_DIA), valor, dia)
        AvisoNoVermelho.JA_ESTA -> stringResource(R.string.menor_saldo_ja_esta, Dinheiro.formatar(noBanco ?: m.menor.saldoCentavos))
        AvisoNoVermelho.JA_ESTA_E_PIORA -> stringResource(R.string.menor_saldo_ja_no_vermelho, valor, dia)
        AvisoNoVermelho.FICA_HOJE -> stringResource(R.string.menor_saldo_fica_hoje, valor)
        AvisoNoVermelho.FICA -> stringResource(R.string.menor_saldo_fica, valor, dia)
        AvisoNoVermelho.ENTRA_E_PIORA ->
            stringResource(R.string.menor_saldo_entra_e_piora, textoDoDia(m.primeiroNegativo ?: hoje, hoje), valor, dia)
    }
}

/** "hoje", ou "em 11/01". */
@Composable
private fun textoDoDia(dia: LocalDate, hoje: LocalDate): String =
    if (dia == hoje) stringResource(R.string.menor_saldo_hoje) else stringResource(R.string.menor_saldo_no_dia, dia.format(FORMATO_DIA))

/** Quantos avisos do push e quantas receitas sem categoria esperam na caixa de entrada, ou `null` com ela vazia. */
@Composable
private fun textoDaCaixa(avisos: Int, receitas: Int): String? {
    val dosAvisos = pluralStringResource(R.plurals.caixa_de_entrada_faixa, avisos, avisos)
    val dasReceitas = pluralStringResource(R.plurals.caixa_de_entrada_faixa_sem_categoria, receitas, receitas)
    return when {
        avisos > 0 && receitas > 0 -> stringResource(R.string.caixa_de_entrada_faixa_os_dois, dosAvisos, dasReceitas)
        avisos > 0 -> dosAvisos
        receitas > 0 -> dasReceitas
        else -> null
    }
}

/** O [texto] do que espera na caixa de entrada, com o botão que leva a ela. */
@Composable
private fun FaixaCaixaDeEntrada(texto: String, onAbrir: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            texto,
            Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.primary,
        )
        TextButton(onClick = onAbrir) { Text(stringResource(R.string.caixa_de_entrada_titulo)) }
    }
}

/**
 * Conferência dos saldos, conta a conta: cada campo já vem com o que o app espera no banco, e o casal muda só
 * os que o banco mostra diferentes. Antes de gravar, ele vê a diferença de cada conta que mudou e a do total.
 * Todas as contas são gravadas, e o Salvar só habilita com todos os campos preenchidos: a conta que nunca foi
 * conferida vem vazia.
 *
 * @param onConferir recebe o saldo de cada conta, pelo id, em centavos, com sinal.
 */
@Composable
private fun DialogoConferencia(
    conferencia: Conferencia,
    nomes: Map<String, String>,
    onConferir: (Map<String, Long>) -> Unit,
    onFechar: () -> Unit,
) {
    // O texto digitado em cada conta, pelo id. A que não está aqui segue o que o app espera, mesmo que mude.
    var textos by rememberSaveable { mutableStateOf(mapOf<String, String>()) }
    val saldos = conferencia.contas
        .mapNotNull { c -> Dinheiro.centavosComSinalDe(textoNoCampo(c, textos[c.conta.id]))?.let { c.conta.id to it } }
        .toMap()
    val completo = conferencia.contas.isNotEmpty() && saldos.size == conferencia.contas.size
    val total = conferencia.total
    val diferencaTotal = conferencia.diferencaTotal(saldos)?.takeIf { it != 0L }
    val algumaDiferenca = diferencaTotal != null ||
        conferencia.contas.any { c -> saldos[c.conta.id]?.let(c::diferenca)?.let { it != 0L } == true }

    AlertDialog(
        onDismissRequest = onFechar,
        modifier = Modifier.safeDrawingPadding().ignorarToqueNoQueMudou(),
        properties = AcimaDoTeclado,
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
                        nome = nomes.getValue(c.conta.id),
                        digitado = textos[c.conta.id],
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
                    Text(
                        stringResource(R.string.conferencia_diferenca_total, comSinal(diferencaTotal)),
                        color = MaterialTheme.colorScheme.error,
                    )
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
 * O fluxo de caixa do mês: o saldo anterior, cada lançamento com a coluna da planilha em que cai e o que cada
 * conferência mudou, com o saldo depois de cada um.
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
    onConfirmar: (Lancamento) -> Unit,
    onDarBaixa: (Lancamento) -> Unit,
    aCaminho: Set<String>,
    onAceitarSugestoes: (List<Lancamento>) -> Unit,
) {
    val fluxo = pronto.fluxo
    val faturas = pronto.faturas.associateBy { it.id }
    val planilha = stringResource(R.string.lancamentos_planilha)
    val recorrente = stringResource(R.string.lancamentos_recorrente)
    val incerto = stringResource(R.string.fluxo_pode_mudar)
    val confirmado = stringResource(R.string.fluxo_confirmado)
    val semConta = stringResource(R.string.lancamentos_sem_conta)
    val desconhecido = stringResource(R.string.lancamentos_desconhecido)
    val dePara = stringResource(R.string.lancamentos_de_para)
    val nomes = nomesDasCategorias(pronto.cadastros.categorias)
    val dados = pronto.cadastros.nomes
    val sugestoes = fluxo.lancamentos.mapNotNull { linha ->
        val l = linha.lancamento
        val categoria = pronto.sugestao.para(l) ?: return@mapNotNull null
        val dado = dados.dado(l)
        nomes[categoria]?.let { SugestaoNaLista(l.id, l.data, dado ?: l.descricao, linha.valor, categoria, it, l.descricao.takeIf { dado != null }) }
    }
    var vendoSugestoes by rememberSaveable { mutableStateOf(false) }
    val contas = nomesDasContas(pronto.cadastros.contas)
    val nomeDaConta = { id: String? -> if (id == null) semConta else contas[id] ?: desconhecido }
    val toque = LocalToqueDuplo.current
    // Cada mês abre no topo: a rolagem do mês anterior não passa para o seguinte.
    val rolagem = rememberSaveable(pronto.mes, saver = LazyListState.Saver) { LazyListState() }
    // A margem de baixo deixa o último item livre do botão de adicionar.
    LazyColumn(Modifier.fillMaxSize(), rolagem, contentPadding = PaddingValues(bottom = 88.dp)) {
        topo?.let { item { Column { it() } } }
        if (sugestoes.size >= SUGESTOES_PARA_A_FAIXA) {
            item { FaixaSugestoes(sugestoes.size, PaddingValues(horizontal = 16.dp)) { vendoSugestoes = true } }
        }
        item { SaldoAnterior(fluxo, hoje) }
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
        items(fluxo.linhas, key = ::chave) { linha ->
            if (linha is LinhaDoFluxo.DaConferencia) {
                DaConferencia(linha)
                return@items
            }
            val l = (linha as LinhaDoFluxo.DoLancamento).lancamento
            val ehPrevisto = l.status == StatusLancamento.PREVISTO
            val livre = l.id !in aCaminho
            val fatura = faturas[l.id]?.takeIf { l.cartao != null }
            val podeMudar = podeMudar(l, fatura)
            val dado = dados.dado(l)
            val doPush = marcaDoPush(l.descricao.takeIf { dado != null })
            val detalhe = listOfNotNull(
                l.data.format(FORMATO_DIA),
                textoColuna(linha.coluna),
                if (ehPrevisto) (if (podeMudar) incerto else confirmado) else null,
                fatura?.takeIf { ehPrevisto }?.let { textoFechamento(it, hoje) },
                fatura?.takeIf { it.projetada }?.let { textoProjetada(it) },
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
                headlineContent = { Text(dado ?: l.descricao) },
                supportingContent = {
                    Column {
                        Text(detalhe)
                        pronto.baixas[l.id]?.let { BotaoBaixa(it, enabled = livre) { onDarBaixa(l) } }
                        sugerida?.let { BotaoSugestao(it, enabled = livre) { onAceitarSugestoes(listOf(l)) } }
                    }
                },
                trailingContent = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(horizontalAlignment = Alignment.End) {
                            // Entre contas do fluxo, nada entra nem sai: o valor fica na cor do texto em volta.
                            val cor = if (linha.entreContas) Color.Unspecified else corDoValor(linha.valor)
                            Text(Dinheiro.formatar(linha.valor), style = MaterialTheme.typography.bodyLarge, color = cor)
                            linha.saldo?.let {
                                val cor = corDoSaldo(it, projecao = linha.temPrevisto)
                                Text(Dinheiro.formatar(it), style = MaterialTheme.typography.bodySmall, color = cor)
                            }
                        }
                        // À esquerda do ✓, que assim não sai do lugar quando este some.
                        if (podeConfirmar(l, fatura, hoje)) {
                            IconButton(
                                onClick = {
                                    toque.mudou()
                                    onConfirmar(l)
                                },
                                modifier = Modifier.width(LARGURA_DO_BOTAO),
                                enabled = livre,
                            ) {
                                Icon(painterResource(R.drawable.ic_confirmar), stringResource(R.string.lancamentos_confirmar))
                            }
                        }
                        if (podeRealizar(l, fatura, hoje)) {
                            IconButton(
                                onClick = {
                                    toque.mudou()
                                    onRealizar(l)
                                },
                                modifier = Modifier.width(LARGURA_DO_BOTAO),
                                enabled = livre,
                            ) {
                                Icon(painterResource(R.drawable.ic_realizar), stringResource(R.string.lancamentos_realizar))
                            }
                        }
                    }
                },
                colors = if (ehPrevisto) {
                    ListItemDefaults.colors(containerColor = corDoPrevisto(podeMudar))
                } else {
                    ListItemDefaults.colors()
                },
                modifier = Modifier.clickable(enabled = livre) { if (fatura != null) onFatura(l.id) else onEditar(l.id) },
            )
        }
    }
    if (vendoSugestoes) {
        DialogoSugestoes(
            sugestoes,
            onAceitar = { ids -> onAceitarSugestoes(fluxo.lancamentos.map { it.lancamento }.filter { it.id in ids }) },
            onFechar = { vendoSugestoes = false },
        )
    }
}

private fun chave(linha: LinhaDoFluxo): String = when (linha) {
    is LinhaDoFluxo.DoLancamento -> linha.lancamento.id
    is LinhaDoFluxo.DaConferencia -> "conferencia-${linha.data}-${linha.primeira}"
}

/** O que a conferência de um dia mudou no saldo sem lançamento nenhum. Não se abre: some conforme se lança o que falta. */
@Composable
private fun DaConferencia(linha: LinhaDoFluxo.DaConferencia) {
    val detalhe = stringResource(if (linha.primeira) R.string.fluxo_sobre_a_primeira_conferencia else R.string.fluxo_sobre_o_sem_lancamento)
    ListItem(
        headlineContent = { Text(stringResource(if (linha.primeira) R.string.fluxo_primeira_conferencia else R.string.fluxo_sem_lancamento)) },
        supportingContent = { Text("${linha.data.format(FORMATO_DIA)} · $detalhe") },
        trailingContent = {
            Column(horizontalAlignment = Alignment.End) {
                Text(Dinheiro.formatar(linha.valor), style = MaterialTheme.typography.bodyLarge, color = corDoValor(linha.valor))
                val cor = corDoSaldo(linha.saldo, projecao = linha.temPrevisto)
                Text(Dinheiro.formatar(linha.saldo), style = MaterialTheme.typography.bodySmall, color = cor)
            }
        },
    )
}

/** "fecha em 15/12" enquanto a fatura recebe compras, e "fechada em 15/12" depois. */
@Composable
internal fun textoFechamento(fatura: Fatura, hoje: LocalDate): String = stringResource(
    if (fatura.aberta(hoje)) R.string.fluxo_fatura_fecha else R.string.fluxo_fatura_fechada,
    fatura.fechamento.format(FORMATO_DIA),
)

/** O que da fatura projetada já foi gasto e o que está previsto: o resto do valor da linha é estimativa. */
@Composable
private fun textoProjetada(fatura: Fatura): String {
    val gasto = Dinheiro.formatar(-fatura.derivada.valorCentavos)
    val previsto = Dinheiro.formatar(-fatura.previstasCentavos)
    return when {
        fatura.itens.isNotEmpty() && fatura.previstas.isNotEmpty() -> stringResource(R.string.fluxo_fatura_projetada_com_previstas, gasto, previsto)
        fatura.itens.isNotEmpty() -> stringResource(R.string.fluxo_fatura_projetada, gasto)
        fatura.previstas.isNotEmpty() -> stringResource(R.string.fluxo_fatura_projetada_so_previstas, previsto)
        else -> stringResource(R.string.fluxo_fatura_projetada_sem_compras)
    }
}

/**
 * A primeira linha da lista: o saldo do fim do mês anterior, de onde o saldo das linhas parte. Diz quando ele é
 * calculado e, sem âncora, o que falta conferir.
 */
@Composable
private fun SaldoAnterior(fluxo: FluxoDoMes, hoje: LocalDate) {
    val saldo = fluxo.anterior
    val nota = when {
        fluxo.calculado -> R.string.fluxo_saldo_calculado
        saldo != null -> null
        fluxo.conta != null -> R.string.fluxo_conta_sem_conferencia
        else -> R.string.fluxo_casa_sem_conferencia
    }
    ListItem(
        headlineContent = { Text(stringResource(R.string.fluxo_saldo_anterior)) },
        supportingContent = nota?.let { { Text(stringResource(it)) } },
        trailingContent = saldo?.let {
            {
                val cor = corDoSaldo(it.saldoCentavos, it.ehProjecao(hoje))
                Text(Dinheiro.formatar(it.saldoCentavos), style = MaterialTheme.typography.bodyLarge, color = cor)
            }
        },
    )
}

@Composable
private fun textoColuna(coluna: Coluna): String = stringResource(
    when (coluna) {
        Coluna.A_RECEBER -> R.string.fluxo_a_receber
        Coluna.RECEBIDO -> R.string.fluxo_recebido
        Coluna.A_PAGAR -> R.string.fluxo_a_pagar
        Coluna.PAGO -> R.string.fluxo_pago
        Coluna.ENTRE_CONTAS -> R.string.fluxo_entre_contas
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
            onRelatorios = {},
            onCaixaDeEntrada = {},
            onMesAnterior = {},
            onProximoMes = {},
            onEscolherConta = {},
            onAbrirNoDia = {},
            onSalvar = { _, _, _ -> null },
            onRealizar = {},
            onConfirmar = {},
            onDarBaixa = {},
            onConfirmarPrevista = {},
            aCaminho = emptySet(),
            onConferir = {},
            onConferirConta = { _, _ -> },
            onApagar = {},
            onSalvarFatura = { _, _ -> null },
            onSalvarCompra = { _, _ -> null },
            onAceitarSugestoes = {},
            onAceitarSugestoesDasCompras = {},
            onApagarCompra = {},
            onCadastrarCategoria = { NovaCategoria.Gravada("nova") },
            onDarNome = {},
            onVoltarAsCompras = {},
            onDesfazer = {},
            onTentarDeNovo = {},
            onAvisoVisto = {},
        )
    }
}
