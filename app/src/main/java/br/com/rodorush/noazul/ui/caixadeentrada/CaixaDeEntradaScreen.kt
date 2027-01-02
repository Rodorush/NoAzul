package br.com.rodorush.noazul.ui.caixadeentrada

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.caixadeentrada.MotivoSemCadastro
import br.com.rodorush.noazul.caixadeentrada.Pendente
import br.com.rodorush.noazul.caixadeentrada.StatusPendente
import br.com.rodorush.noazul.captura.Allowlist
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.ui.comum.BotaoSugestao
import br.com.rodorush.noazul.ui.comum.FORMATO_DATA
import br.com.rodorush.noazul.ui.comum.LocalToqueDuplo
import br.com.rodorush.noazul.ui.comum.Mensagem
import br.com.rodorush.noazul.ui.comum.marcaDoPush
import br.com.rodorush.noazul.ui.comum.nomesDasCategorias
import br.com.rodorush.noazul.ui.lancamentos.AvisoLancamentos
import br.com.rodorush.noazul.ui.lancamentos.DialogoLancamento
import br.com.rodorush.noazul.ui.lancamentos.MostrarAviso
import br.com.rodorush.noazul.ui.lancamentos.textoDe
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import br.com.rodorush.noazul.ui.theme.corDoValor
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.koin.compose.viewmodel.koinViewModel

/** O dia e a hora do aviso, no fuso de Brasília. */
private val FORMATO_AVISO: DateTimeFormatter =
    DateTimeFormatter.ofPattern("dd/MM HH:mm", Locale.forLanguageTag("pt-BR")).withZone(Pendente.FUSO)

/** A caixa de entrada ligada ao [CaixaDeEntradaViewModel]. */
@Composable
fun CaixaDeEntradaRota(onVoltar: () -> Unit, viewModel: CaixaDeEntradaViewModel = koinViewModel()) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val aviso by viewModel.aviso.collectAsStateWithLifecycle()
    val avisoDaReceita by viewModel.avisoDaReceita.collectAsStateWithLifecycle()
    val hoje by viewModel.dia.collectAsStateWithLifecycle()
    CaixaDeEntradaScreen(
        estado = estado,
        aviso = aviso,
        hoje = hoje,
        onVoltar = onVoltar,
        onLancar = viewModel::lancar,
        onLancarCompra = viewModel::lancarCompra,
        onCadastrarCategoria = viewModel::cadastrarCategoria,
        onDescartar = viewModel::descartar,
        onLerDeNovo = viewModel::lerDeNovo,
        onDesfazer = viewModel::desfazer,
        onTentarDeNovo = viewModel::tentarDeNovo,
        onAvisoVisto = viewModel::avisoVisto,
        avisoDaReceita = avisoDaReceita,
        onSalvarReceita = viewModel::salvarReceita,
        onAceitarSugestao = viewModel::aceitarSugestao,
        onApagarReceita = viewModel::apagarReceita,
        onDarNome = viewModel::darNome,
        onDesfazerReceita = viewModel::desfazerReceita,
        onAvisoDaReceitaVisto = viewModel::avisoDaReceitaVisto,
    )
}

/**
 * Os avisos do push que a Cloud Function não conseguiu lançar, o mais novo primeiro, cada um com o
 * texto como chegou. O aviso se lança à mão, pelo formulário do lançamento, que abre com o dia e o
 * título dele, ou se descarta, com desfazer. O que não achou a conta ou o cartão diz o que faltou e,
 * depois do cadastro, se lê de novo.
 *
 * Depois dos avisos, as receitas sem categoria, que já estão lançadas. Cada uma sai daqui quando ganha uma, pela
 * sugerida, num toque, ou pelo formulário dela.
 *
 * @param onLancar grava o lançamento que resolve o aviso e devolve o erro que impediu a gravação, ou `null`.
 * @param onLancarCompra grava a compra no cartão que resolve o aviso e devolve o erro, ou `null`.
 * @param onCadastrarCategoria grava a categoria cadastrada pelo formulário e devolve o id dela, ou o erro.
 * @param onSalvarReceita grava a receita aberta no formulário e devolve o erro que impediu a gravação, ou `null`.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CaixaDeEntradaScreen(
    estado: EstadoCaixaDeEntrada,
    aviso: AvisoCaixaDeEntrada?,
    hoje: LocalDate,
    onVoltar: () -> Unit,
    onLancar: (Pendente, Lancamento) -> ErroLancamento?,
    onLancarCompra: (Pendente, Compra) -> ErroCompra?,
    onCadastrarCategoria: (Categoria) -> NovaCategoria,
    onDescartar: (Pendente) -> Unit,
    onLerDeNovo: (Pendente) -> Unit,
    onDesfazer: () -> Unit,
    onTentarDeNovo: () -> Unit,
    onAvisoVisto: () -> Unit,
    avisoDaReceita: AvisoLancamentos?,
    onSalvarReceita: (Lancamento) -> ErroLancamento?,
    onAceitarSugestao: (Lancamento) -> Unit,
    onApagarReceita: (Lancamento) -> Unit,
    onDarNome: (MudancaDeNome) -> Unit,
    onDesfazerReceita: () -> Unit,
    onAvisoDaReceitaVisto: () -> Unit,
) {
    // Id da captura aberta no formulário, ou null sem formulário.
    var lancando by rememberSaveable { mutableStateOf<String?>(null) }
    // Id da receita aberta no formulário, ou null.
    var editando by rememberSaveable { mutableStateOf<String?>(null) }
    val snackbar = remember { SnackbarHostState() }
    MostrarAviso(avisoDaReceita, snackbar, onDesfazerReceita, onAvisoDaReceitaVisto)
    val toque = LocalToqueDuplo.current
    val textoAviso = when (aviso) {
        AvisoCaixaDeEntrada.FalhaAoSalvar -> stringResource(R.string.caixa_de_entrada_falha_ao_salvar)
        AvisoCaixaDeEntrada.FalhaAoCadastrar -> stringResource(R.string.cadastros_falha_ao_salvar)
        is AvisoCaixaDeEntrada.Descartada -> stringResource(R.string.caixa_de_entrada_descartada)
        is AvisoCaixaDeEntrada.CompraEmOutraFatura -> textoDe(aviso.ondeCaiu)
        null -> null
    }
    val desfazer = stringResource(R.string.caixa_de_entrada_desfazer)
    LaunchedEffect(aviso) {
        if (textoAviso != null) {
            val resultado = when (aviso) {
                is AvisoCaixaDeEntrada.Descartada ->
                    snackbar.showSnackbar(textoAviso, actionLabel = desfazer, duration = SnackbarDuration.Long)
                is AvisoCaixaDeEntrada.CompraEmOutraFatura -> snackbar.showSnackbar(textoAviso, duration = SnackbarDuration.Long)
                else -> snackbar.showSnackbar(textoAviso)
            }
            if (resultado == SnackbarResult.ActionPerformed) {
                toque.mudou()
                onDesfazer()
            }
            onAvisoVisto()
        }
    }
    val pronto = estado as? EstadoCaixaDeEntrada.Pronto

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.caixa_de_entrada_titulo)) },
                navigationIcon = {
                    IconButton(onClick = onVoltar) {
                        Icon(painterResource(R.drawable.ic_voltar), stringResource(R.string.caixa_de_entrada_voltar))
                    }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { margens ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(margens),
        ) {
            when (estado) {
                EstadoCaixaDeEntrada.Carregando -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
                EstadoCaixaDeEntrada.SemCasa -> Mensagem(stringResource(R.string.caixa_de_entrada_sem_casa), onTentarDeNovo)
                EstadoCaixaDeEntrada.Erro -> Mensagem(stringResource(R.string.caixa_de_entrada_erro), onTentarDeNovo)
                is EstadoCaixaDeEntrada.Pronto -> ListaDaCaixa(
                    estado,
                    onLancar = { lancando = it.id },
                    onDescartar = onDescartar,
                    onLerDeNovo = onLerDeNovo,
                    onEscolherCategoria = { editando = it.id },
                    onAceitarSugestao = onAceitarSugestao,
                )
            }
        }
    }

    val id = lancando
    if (pronto != null && id != null) {
        // A captura que saiu da caixa, lançada ou descartada em outro aparelho, fecha o formulário, e ele não reabre se ela voltar.
        val saiu = pronto.pendentes.none { it.id == id }
        LaunchedEffect(saiu) { if (saiu) lancando = null }
        pronto.pendentes.firstOrNull { it.id == id }?.let { pendente ->
            DialogoLancamento(
                original = null,
                cadastros = pronto.cadastros,
                dataInicial = pendente.dia,
                hoje = pendente.hojeNoFormulario(hoje),
                onSalvar = naHora { onLancar(pendente, it) },
                onApagar = {},
                onCadastrarCategoria = onCadastrarCategoria,
                onFechar = { lancando = null },
                onSalvarCompra = { compra, _ -> onLancarCompra(pendente, compra) },
                descricaoInicial = pendente.descricaoSugerida,
                aviso = textoCompleto(pendente),
            )
        }
    }

    val idDaReceita = editando
    if (pronto != null && idDaReceita != null) {
        // Como na captura: a receita sai da caixa ao ganhar uma categoria ou ao ser apagada em outro aparelho.
        val saiu = pronto.receitas.none { it.id == idDaReceita }
        LaunchedEffect(saiu) { if (saiu) editando = null }
        pronto.receitas.firstOrNull { it.id == idDaReceita }?.let { receita ->
            DialogoLancamento(
                original = receita,
                cadastros = pronto.cadastros,
                dataInicial = receita.data,
                hoje = hoje,
                onSalvar = naHora(onSalvarReceita),
                onApagar = onApagarReceita,
                onCadastrarCategoria = onCadastrarCategoria,
                onFechar = { editando = null },
                sugestao = pronto.sugestao,
                onDarNome = onDarNome,
            )
        }
    }
}

/**
 * O Salvar do formulário quando a gravação não espera o servidor: o lançamento do aviso é novo, e a receita daqui já foi
 * realizada. Sem erro, ela terminou.
 */
private fun naHora(gravar: (Lancamento) -> ErroLancamento?) =
    { lancamento: Lancamento, _: Boolean, aoTerminar: (FalhaNoPrevisto?) -> Boolean ->
        val erro = gravar(lancamento)
        if (erro == null) { val _ = aoTerminar(null) }
        erro
    }

@Composable
private fun ListaDaCaixa(
    pronto: EstadoCaixaDeEntrada.Pronto,
    onLancar: (Pendente) -> Unit,
    onDescartar: (Pendente) -> Unit,
    onLerDeNovo: (Pendente) -> Unit,
    onEscolherCategoria: (Lancamento) -> Unit,
    onAceitarSugestao: (Lancamento) -> Unit,
) {
    if (pronto.pendentes.isEmpty() && pronto.receitas.isEmpty()) {
        Text(
            stringResource(R.string.caixa_de_entrada_vazio),
            Modifier.padding(16.dp),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        return
    }
    val contas = nomesDasContas(pronto.cadastros.contas)
    val categorias = nomesDasCategorias(pronto.cadastros.categorias)
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        items(pronto.pendentes, key = { "aviso-${it.id}" }) { pendente ->
            CartaoPendente(pendente, onLancar, onDescartar, onLerDeNovo)
        }
        items(pronto.receitas, key = { "receita-${it.id}" }) { receita ->
            CartaoReceita(
                receita,
                nomeDado = pronto.cadastros.nomes.dado(receita),
                conta = receita.conta?.let(contas::get) ?: stringResource(R.string.lancamentos_sem_conta),
                sugerida = pronto.sugestao.para(receita)?.let(categorias::get),
                onEscolherCategoria = { onEscolherCategoria(receita) },
                onAceitarSugestao = { onAceitarSugestao(receita) },
            )
        }
    }
}

/**
 * Uma receita sem categoria.
 *
 * @param nomeDado o nome que o casal deu ao lugar dela, ou `null` quando vale a descrição.
 * @param sugerida o nome da categoria sugerida, ou `null` sem sugestão.
 */
@Composable
private fun CartaoReceita(
    receita: Lancamento,
    nomeDado: String?,
    conta: String,
    sugerida: String?,
    onEscolherCategoria: () -> Unit,
    onAceitarSugestao: () -> Unit,
) {
    val descricao = nomeDado ?: receita.descricao
    val rotulo = stringResource(R.string.caixa_de_entrada_escolher_categoria_de, descricao)
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                listOfNotNull(conta, receita.data.format(FORMATO_DATA), nomeDado?.let { marcaDoPush(receita.descricao) }).joinToString(" · "),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(descricao, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            Text(
                Dinheiro.formatar(receita.valorCentavos),
                style = MaterialTheme.typography.bodyMedium,
                color = corDoValor(receita.valorCentavos),
            )
            Text(
                stringResource(R.string.caixa_de_entrada_receita),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            // A categoria e a subcategoria juntas podem ser longas: o que não cabe ao lado vai para a linha de baixo.
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                sugerida?.let { BotaoSugestao(it, onAceitar = onAceitarSugestao) }
                TextButton(onClick = onEscolherCategoria, Modifier.semantics { contentDescription = rotulo }) {
                    Text(stringResource(R.string.caixa_de_entrada_escolher_categoria))
                }
            }
        }
    }
}

@Composable
private fun CartaoPendente(
    pendente: Pendente,
    onLancar: (Pendente) -> Unit,
    onDescartar: (Pendente) -> Unit,
    onLerDeNovo: (Pendente) -> Unit,
) {
    val toque = LocalToqueDuplo.current
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                stringResource(
                    R.string.caixa_de_entrada_detalhe,
                    Allowlist.nomes[pendente.pacote] ?: pendente.pacote,
                    FORMATO_AVISO.format(pendente.postedAt),
                ),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            pendente.titulo?.takeIf { it.isNotBlank() }?.let {
                Text(it, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            }
            Text(pendente.texto, style = MaterialTheme.typography.bodyMedium)
            Text(
                textoDoMotivo(pendente),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                if (pendente.status == StatusPendente.SEM_CADASTRO) {
                    TextButton(onClick = {
                        toque.mudou()
                        onLerDeNovo(pendente)
                    }) { Text(stringResource(R.string.caixa_de_entrada_ler_de_novo)) }
                }
                TextButton(onClick = {
                    toque.mudou()
                    onDescartar(pendente)
                }) { Text(stringResource(R.string.caixa_de_entrada_descartar)) }
                TextButton(onClick = { onLancar(pendente) }) { Text(stringResource(R.string.caixa_de_entrada_lancar)) }
            }
        }
    }
}

/** Por que o aviso está na caixa, e o que fazer com ele. */
@Composable
private fun textoDoMotivo(pendente: Pendente): String = stringResource(
    when (pendente.status) {
        StatusPendente.NAO_ENTENDIDA -> R.string.caixa_de_entrada_nao_entendida
        StatusPendente.SEM_CADASTRO -> when (pendente.motivo) {
            MotivoSemCadastro.SEM_CARTAO -> R.string.caixa_de_entrada_sem_cartao
            MotivoSemCadastro.CARTAO_AMBIGUO -> R.string.caixa_de_entrada_cartao_ambiguo
            MotivoSemCadastro.SEM_CONTA -> R.string.caixa_de_entrada_sem_conta
            MotivoSemCadastro.CONTA_AMBIGUA -> R.string.caixa_de_entrada_conta_ambigua
            MotivoSemCadastro.CONTA_FORA_DO_FLUXO -> R.string.caixa_de_entrada_conta_fora_do_fluxo
            MotivoSemCadastro.CONTRA_CONTA_AMBIGUA -> R.string.caixa_de_entrada_contra_conta_ambigua
            MotivoSemCadastro.SEM_CONTA_DINHEIRO -> R.string.caixa_de_entrada_sem_conta_dinheiro
            MotivoSemCadastro.SEM_COMPRA -> R.string.caixa_de_entrada_sem_compra
            MotivoSemCadastro.FALHA_NA_LEITURA -> R.string.caixa_de_entrada_falha_na_leitura
            null -> R.string.caixa_de_entrada_sem_cadastro
        }
    },
)

/** O título e o texto da notificação, como ela chegou, para o topo do formulário. */
private fun textoCompleto(pendente: Pendente): String =
    listOfNotNull(pendente.titulo?.takeIf { it.isNotBlank() }, pendente.texto).joinToString("\n")

@Preview(showBackground = true)
@Composable
private fun CaixaDeEntradaScreenPreview() {
    val instante = Instant.parse("2026-12-20T20:21:00Z")
    NoAzulTheme {
        CaixaDeEntradaScreen(
            estado = EstadoCaixaDeEntrada.Pronto(
                "casa",
                listOf(
                    Pendente(
                        "a",
                        "com.mercadopago.wallet",
                        "Loja te devolveu R$ 10,00",
                        "Para mais detalhes, acesse aqui.",
                        instante,
                        StatusPendente.SEM_CADASTRO,
                        MotivoSemCadastro.SEM_COMPRA,
                    ),
                    Pendente(
                        "b",
                        "com.nu.production",
                        "LOJA EXEMPLO",
                        "R$ 12,34 com cartão final 0000",
                        instante.minusSeconds(3_600),
                        StatusPendente.SEM_CADASTRO,
                        MotivoSemCadastro.SEM_CARTAO,
                    ),
                ),
                Cadastros(),
                receitas = listOf(
                    Lancamento(
                        "c",
                        LocalDate.of(2026, 12, 18),
                        "Pix recebido de Carla",
                        120_00,
                        StatusLancamento.REALIZADO,
                        Natureza.RECEITA,
                    ),
                ),
            ),
            aviso = null,
            hoje = LocalDate.of(2026, 12, 21),
            onVoltar = {},
            onLancar = { _, _ -> null },
            onLancarCompra = { _, _ -> null },
            onCadastrarCategoria = { NovaCategoria.Gravada("nova") },
            onDescartar = {},
            onLerDeNovo = {},
            onDesfazer = {},
            onTentarDeNovo = {},
            onAvisoVisto = {},
            avisoDaReceita = null,
            onSalvarReceita = { null },
            onAceitarSugestao = {},
            onApagarReceita = {},
            onDarNome = {},
            onDesfazerReceita = {},
            onAvisoDaReceitaVisto = {},
        )
    }
}
