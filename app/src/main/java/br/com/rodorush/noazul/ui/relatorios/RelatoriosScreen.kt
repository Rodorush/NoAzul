package br.com.rodorush.noazul.ui.relatorios

import androidx.activity.compose.BackHandler
import androidx.annotation.StringRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fluxo.Fechamento
import br.com.rodorush.noazul.fluxo.FechamentoDoMes
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.relatorio.Bloco
import br.com.rodorush.noazul.relatorio.Grupo
import br.com.rodorush.noazul.relatorio.ItemDoRelatorio
import br.com.rodorush.noazul.relatorio.Parte
import br.com.rodorush.noazul.relatorio.Relatorio
import br.com.rodorush.noazul.relatorio.Soma
import br.com.rodorush.noazul.ui.comum.FORMATO_DIA
import br.com.rodorush.noazul.ui.comum.FORMATO_MES
import br.com.rodorush.noazul.ui.comum.LocalToqueDuplo
import br.com.rodorush.noazul.ui.comum.Mensagem
import br.com.rodorush.noazul.ui.comum.Rotulo
import br.com.rodorush.noazul.ui.comum.SeletorMes
import br.com.rodorush.noazul.ui.lancamentos.AvisoLancamentos
import br.com.rodorush.noazul.ui.lancamentos.DialogoLancamento
import br.com.rodorush.noazul.ui.lancamentos.MostrarAviso
import br.com.rodorush.noazul.ui.lancamentos.nomeDoItemDaFatura
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import br.com.rodorush.noazul.ui.theme.corDoSaldo
import br.com.rodorush.noazul.ui.theme.corDoValor
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import org.koin.compose.viewmodel.koinViewModel

private val FORMATO_DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.forLanguageTag("pt-BR"))

/**
 * Os três totais do mês. O [RESULTADO] não tem linhas por categoria.
 *
 * @property pergunta a que o total responde, embaixo do nome dele.
 */
private enum class Total(@StringRes val nome: Int, @StringRes val pergunta: Int) {
    RECEITAS(R.string.relatorios_receitas, R.string.relatorios_pergunta_das_receitas),
    DESPESAS(R.string.relatorios_despesas, R.string.relatorios_pergunta_das_despesas),
    RESULTADO(R.string.relatorios_resultado, R.string.relatorios_pergunta_do_resultado),
}

/** Os relatórios ligados ao [RelatoriosViewModel]. */
@Composable
fun RelatoriosRota(onVoltar: () -> Unit, viewModel: RelatoriosViewModel = koinViewModel()) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val aviso by viewModel.aviso.collectAsStateWithLifecycle()
    RelatoriosScreen(
        estado = estado,
        aviso = aviso,
        hoje = LocalDate.now(),
        onVoltar = onVoltar,
        onMesAnterior = viewModel::mesAnterior,
        onProximoMes = viewModel::proximoMes,
        onSalvar = viewModel::salvar,
        onSalvarCompra = viewModel::salvarCompra,
        onApagar = viewModel::apagar,
        onApagarCompra = viewModel::apagarCompra,
        onCadastrarCategoria = viewModel::cadastrarCategoria,
        onDesfazer = viewModel::desfazer,
        onTentarDeNovo = viewModel::tentarDeNovo,
        onAvisoVisto = viewModel::avisoVisto,
    )
}

/**
 * Como um mês fecha, do saldo inicial ao final, e as receitas e as despesas dele por categoria, com a média dos meses
 * anteriores ao lado. Tocar num total mostra ele mês a mês, e numa categoria, também as subcategorias e o que cada
 * uma tem no mês. Tocar num lançamento ou numa compra abre o formulário, para pôr a categoria ali mesmo.
 *
 * @param onSalvar grava o lançamento e devolve o erro que impediu a gravação, ou `null`.
 * @param onSalvarCompra grava a compra e devolve o erro, ou `null`. O `true` mantém o estorno que está no servidor.
 * @param onCadastrarCategoria grava a categoria cadastrada pelo formulário e devolve o id dela, ou o erro.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RelatoriosScreen(
    estado: EstadoRelatorios,
    aviso: AvisoLancamentos?,
    hoje: LocalDate,
    onVoltar: () -> Unit,
    onMesAnterior: () -> Unit,
    onProximoMes: () -> Unit,
    onSalvar: (Lancamento) -> ErroLancamento?,
    onSalvarCompra: (Compra, Boolean) -> ErroCompra?,
    onApagar: (Lancamento) -> Unit,
    onApagarCompra: (Compra) -> Unit,
    onCadastrarCategoria: (Categoria) -> NovaCategoria,
    onDesfazer: () -> Unit,
    onTentarDeNovo: () -> Unit,
    onAvisoVisto: () -> Unit,
) {
    // O que está aberto no lugar da visão geral: um total inteiro ou, com o id, uma linha dele.
    var total by rememberSaveable { mutableStateOf<Total?>(null) }
    var idDoGrupo by rememberSaveable { mutableStateOf<String?>(null) }
    // O id do lançamento ou da compra no formulário.
    var editando by rememberSaveable { mutableStateOf<String?>(null) }
    val snackbar = remember { SnackbarHostState() }
    val toque = LocalToqueDuplo.current
    MostrarAviso(aviso, snackbar, onDesfazer, onAvisoVisto)

    val pronto = estado as? EstadoRelatorios.Pronto
    val abrir = { qual: Total, id: String? ->
        toque.mudou()
        total = qual
        idDoGrupo = id
    }
    val voltar = {
        if (total == null) {
            onVoltar()
        } else {
            toque.mudou()
            total = null
            idDoGrupo = null
        }
    }
    BackHandler(enabled = total != null, onBack = voltar)

    Scaffold(
        topBar = {
            val aberto = total
            val id = idDoGrupo
            TopAppBar(
                title = {
                    val titulo = when {
                        aberto == null -> stringResource(R.string.relatorios_titulo)
                        id == null -> stringResource(aberto.nome)
                        else -> nomeDoGrupo(id, pronto?.cadastros?.categorias.orEmpty())
                    }
                    Text(titulo, maxLines = 1, overflow = TextOverflow.Ellipsis)
                },
                navigationIcon = {
                    IconButton(onClick = voltar) {
                        Icon(painterResource(R.drawable.ic_voltar), stringResource(R.string.lancamentos_voltar))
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
                EstadoRelatorios.Carregando -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
                EstadoRelatorios.SemCasa -> Mensagem(stringResource(R.string.lancamentos_sem_casa), onTentarDeNovo)
                EstadoRelatorios.Erro -> Mensagem(stringResource(R.string.lancamentos_erro), onTentarDeNovo)
                is EstadoRelatorios.Pronto -> {
                    val r = estado.relatorio
                    // Cada mês abre no topo, e a volta de uma categoria, onde a lista estava.
                    val rolagem = rememberSaveable(r.mes, saver = LazyListState.Saver) { LazyListState() }
                    val aberto = total
                    if (aberto == null) {
                        SeletorMes(r.mes, onMesAnterior, onProximoMes)
                        VisaoGeral(estado, hoje, rolagem, abrir)
                    } else {
                        Detalhe(estado, aberto, idDoGrupo, onAbrir = { editando = it })
                    }
                }
            }
        }
    }

    val id = editando
    if (pronto != null && id != null) {
        val fechar = { editando = null }
        // O id que saiu da casa não mostra nada, para não virar um lançamento novo.
        val lancamento = pronto.lancamentos.firstOrNull { it.id == id }
        val compra = pronto.compras.firstOrNull { it.id == id }
        val data = lancamento?.data ?: compra?.data
        if (data != null) {
            DialogoLancamento(
                lancamento,
                pronto.cadastros,
                data,
                hoje,
                onSalvar,
                onApagar,
                onCadastrarCategoria,
                fechar,
                compraOriginal = compra.takeIf { lancamento == null },
                onSalvarCompra = onSalvarCompra,
                onApagarCompra = onApagarCompra,
                sugestao = pronto.sugestao,
            )
        }
    }
}

/** Como o mês fecha, os três totais e uma linha por categoria. */
@Composable
private fun VisaoGeral(pronto: EstadoRelatorios.Pronto, hoje: LocalDate, rolagem: LazyListState, onAbrir: (Total, String?) -> Unit) {
    val r = pronto.relatorio
    LazyColumn(Modifier.fillMaxSize(), rolagem, contentPadding = PaddingValues(bottom = 24.dp)) {
        item { ComoFecha(pronto.fechamento) }
        item { Titulo(stringResource(R.string.relatorios_no_mes)) }
        items(Total.entries) { qual -> LinhaDoTotal(qual, r.soma(qual)) { onAbrir(qual, null) } }
        item {
            Text(
                textoDaMedia(r, hoje),
                Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        porCategoria(
            r.despesas,
            R.string.relatorios_despesas_por_categoria,
            R.string.relatorios_pergunta_por_despesa,
            R.string.relatorios_sem_despesa,
            pronto.cadastros,
        ) { onAbrir(Total.DESPESAS, it) }
        porCategoria(
            r.receitas,
            R.string.relatorios_receitas_por_categoria,
            R.string.relatorios_pergunta_por_receita,
            R.string.relatorios_sem_receita,
            pronto.cadastros,
        ) { onAbrir(Total.RECEITAS, it) }
    }
}

/** O caminho do saldo inicial ao final das contas do fluxo de caixa, sem e com o que ainda pode mudar. */
@Composable
private fun ComoFecha(fechamento: FechamentoDoMes?) {
    Titulo(stringResource(R.string.relatorios_como_fecha), stringResource(R.string.relatorios_pergunta_do_fechamento))
    val notas = if (fechamento == null) {
        listOf(R.string.relatorios_sem_saldo)
    } else {
        val (real, projetado, calculado) = fechamento
        Card(Modifier.padding(horizontal = 16.dp)) {
            Column(Modifier.padding(vertical = 8.dp)) {
                LinhaDoFechamento("", stringResource(R.string.relatorios_real), stringResource(R.string.relatorios_projetado))
                LinhaDoFechamento(R.string.relatorios_saldo_inicial, real.inicialCentavos, projetado.inicialCentavos, ehSaldo = true)
                LinhaDoFechamento(R.string.relatorios_receitas, real.receitasCentavos, projetado.receitasCentavos)
                LinhaDoFechamento(R.string.relatorios_despesas, -real.despesasCentavos, -projetado.despesasCentavos)
                // O que pode não haver no mês só aparece quando há.
                listOf(
                    Triple(R.string.relatorios_transferencias, real.transferenciasCentavos, projetado.transferenciasCentavos),
                    Triple(R.string.fluxo_primeira_conferencia, real.primeiraConferenciaCentavos, projetado.primeiraConferenciaCentavos),
                    Triple(R.string.fluxo_sem_lancamento, real.semLancamentoCentavos, projetado.semLancamentoCentavos),
                    Triple(R.string.relatorios_fora_do_saldo, real.foraDoSaldoCentavos, projetado.foraDoSaldoCentavos),
                ).filter { (_, r, p) -> r != 0L || p != 0L }.forEach { (nome, r, p) -> LinhaDoFechamento(nome, r, p) }
                HorizontalDivider(Modifier.padding(horizontal = 12.dp, vertical = 4.dp))
                LinhaDoFechamento(R.string.relatorios_saldo_final, real.finalCentavos, projetado.finalCentavos, ehSaldo = true, FontWeight.Bold)
            }
        }
        val ha = { valor: (Fechamento) -> Long -> valor(real) != 0L || valor(projetado) != 0L }
        listOfNotNull(
            R.string.relatorios_sobre_o_saldo,
            R.string.relatorios_sobre_o_calculado.takeIf { calculado },
            R.string.relatorios_sobre_o_sem_lancamento.takeIf { ha(Fechamento::semLancamentoCentavos) },
            R.string.relatorios_sobre_o_fora_do_saldo.takeIf { ha(Fechamento::foraDoSaldoCentavos) },
        )
    }
    for (nota in notas) {
        Text(
            stringResource(nota),
            Modifier.padding(start = 16.dp, top = 8.dp, end = 16.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

/** Uma linha do quadro, com o sinal do que ela faz no saldo. */
@Composable
private fun LinhaDoFechamento(@StringRes nome: Int, real: Long, projetado: Long, ehSaldo: Boolean = false, peso: FontWeight? = null) {
    val cor: @Composable (Long) -> Color = { if (ehSaldo) corDoSaldo(it) else corDoValor(it) }
    LinhaDoFechamento(stringResource(nome), Dinheiro.formatar(real), Dinheiro.formatar(projetado), cor(real), cor(projetado), peso)
}

@Composable
private fun LinhaDoFechamento(
    nome: String,
    real: String,
    projetado: String,
    corDoReal: Color = Color.Unspecified,
    corDoProjetado: Color = Color.Unspecified,
    peso: FontWeight? = null,
) {
    val estilo = MaterialTheme.typography.bodyMedium
    // O leitor de tela junta o nome e os dois valores.
    Row(
        Modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) {}
            .padding(horizontal = 12.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(nome, Modifier.weight(1f), style = estilo, fontWeight = peso)
        Text(real, Modifier.weight(1.1f), style = estilo, color = corDoReal, fontWeight = peso, textAlign = TextAlign.End)
        Text(projetado, Modifier.weight(1.1f), style = estilo, color = corDoProjetado, fontWeight = peso, textAlign = TextAlign.End)
    }
}

/** Um total do mês: o real em destaque e, quando algo ainda pode mudar, o projetado embaixo. */
@Composable
private fun LinhaDoTotal(qual: Total, soma: Soma, onAbrir: () -> Unit) {
    val valor = soma.realCentavos
    // A despesa vem somada sem o sinal, e é ele que dá a cor.
    val cor = when (qual) {
        Total.RECEITAS -> corDoValor(valor)
        Total.DESPESAS -> corDoValor(-valor)
        Total.RESULTADO -> corDoSaldo(valor)
    }
    val detalhe = listOfNotNull(textoProjetado(soma), textoMedia(soma.mediaCentavos))
    ListItem(
        headlineContent = { Text(stringResource(qual.nome)) },
        supportingContent = {
            Column {
                Text(stringResource(qual.pergunta))
                if (detalhe.isNotEmpty()) Text(detalhe.joinToString(" · "))
            }
        },
        trailingContent = { Text(Dinheiro.formatar(valor), style = MaterialTheme.typography.titleMedium, color = cor) },
        modifier = Modifier.clickable(onClick = onAbrir),
    )
}

/** Uma linha por categoria do [bloco], da maior para a menor. */
private fun LazyListScope.porCategoria(
    bloco: Bloco,
    @StringRes titulo: Int,
    @StringRes pergunta: Int,
    @StringRes vazio: Int,
    cadastros: Cadastros,
    onAbrir: (String) -> Unit,
) {
    val maximo = bloco.grupos.maxOfOrNull { maxOf(it.soma.valorCentavos, it.soma.mediaCentavos ?: 0) } ?: 0
    item { Titulo(stringResource(titulo), stringResource(pergunta)) }
    if (bloco.grupos.isEmpty()) {
        item { Text(stringResource(vazio), Modifier.padding(horizontal = 16.dp), style = MaterialTheme.typography.bodyMedium) }
    }
    items(bloco.grupos) { grupo ->
        Column(
            Modifier
                .fillMaxWidth()
                .clickable { onAbrir(grupo.id) }
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            NomeEValor(nomeDoGrupo(grupo.id, cadastros.categorias), grupo.soma.valorCentavos)
            Medida(grupo.soma.valorCentavos, grupo.soma.mediaCentavos, maximo)
            textoMedia(grupo.soma.mediaCentavos)?.let { Rotulo(it) }
        }
    }
}

/** Um total ou uma linha dele por dentro: o mês a mês e, na linha, o que cada subcategoria tem no mês à vista. */
@Composable
private fun Detalhe(pronto: EstadoRelatorios.Pronto, total: Total, idDoGrupo: String?, onAbrir: (String) -> Unit) {
    val r = pronto.relatorio
    val grupo = idDoGrupo?.let { id -> r.bloco(total)?.grupos?.firstOrNull { it.id == id } }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
        val sobre = when (idDoGrupo) {
            Grupo.SEM_COMPRA -> R.string.relatorios_sobre_a_fatura
            Grupo.ESTIMATIVA -> R.string.relatorios_sobre_a_estimativa
            else -> null
        }
        if (sobre != null) {
            item { Text(stringResource(sobre), Modifier.padding(16.dp), style = MaterialTheme.typography.bodyMedium) }
        }
        if (idDoGrupo != null && grupo == null) {
            // O que havia nela saiu, como o último lançamento que ganhou categoria.
            item { Text(stringResource(R.string.relatorios_nada), Modifier.padding(16.dp)) }
            return@LazyColumn
        }
        val soma = grupo?.soma ?: r.soma(total)
        item { MesAMes(r, soma, comBarras = total != Total.RESULTADO) }
        if (soma.podeMudarCentavos != 0L) {
            item {
                Text(
                    stringResource(R.string.relatorios_pode_mudar, r.mes.format(FORMATO_MES), Dinheiro.formatar(soma.podeMudarCentavos)),
                    Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        grupo?.partes?.forEach { parte ->
            // Sem subcategoria nenhuma, a parte é o grupo todo, e o valor dela já está em cima.
            daParte(parte, sozinha = grupo.partes.size == 1 && parte.categoria == null, pronto.cadastros, onAbrir)
        }
    }
}

private fun LazyListScope.daParte(parte: Parte, sozinha: Boolean, cadastros: Cadastros, onAbrir: (String) -> Unit) {
    item {
        HorizontalDivider(Modifier.padding(top = 8.dp))
        if (sozinha) {
            Titulo(stringResource(R.string.relatorios_lancamentos))
        } else {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                val nome = cadastros.categorias.firstOrNull { it.id == parte.categoria }?.nome
                NomeEValor(nome ?: stringResource(R.string.relatorios_sem_subcategoria), parte.soma.valorCentavos, FontWeight.Medium)
                textoMedia(parte.soma.mediaCentavos)?.let { Rotulo(it) }
            }
        }
        if (parte.itens.isEmpty()) {
            Text(
                stringResource(R.string.relatorios_nada_no_mes),
                Modifier.padding(horizontal = 16.dp),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
    items(parte.itens) { item ->
        // A fatura e a estimativa dela se abrem no fluxo de caixa.
        val id = when (item) {
            is ItemDoRelatorio.DoLancamento -> item.lancamento.id
            is ItemDoRelatorio.DaCompra -> item.item.compra.id
            is ItemDoRelatorio.DaFatura, is ItemDoRelatorio.DaEstimativa -> null
        }
        ListItem(
            headlineContent = { Text(nomeDoItem(item)) },
            supportingContent = { Text(detalheDoItem(item, cadastros)) },
            trailingContent = { Text(Dinheiro.formatar(item.valorCentavos), style = MaterialTheme.typography.bodyLarge) },
            modifier = if (id == null) Modifier else Modifier.clickable { onAbrir(id) },
        )
    }
}

/**
 * Quanto a [soma] foi no mês à vista e em cada um dos anteriores, com a média.
 *
 * @param comBarras `false` na soma que pode ser negativa em qualquer mês.
 */
@Composable
private fun MesAMes(r: Relatorio, soma: Soma, comBarras: Boolean) {
    val maximo = maxOf(soma.porMes.max(), soma.mediaCentavos ?: 0)
    Titulo(stringResource(R.string.relatorios_mes_a_mes))
    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        r.meses.forEachIndexed { i, mes ->
            val valor = soma.porMes[i]
            Column(
                Modifier
                    .fillMaxWidth()
                    .semantics(mergeDescendants = true) {},
            ) {
                // O resultado é um saldo. Nas receitas e nas despesas, só o que vai contra o lado delas se destaca.
                val cor = if (!comBarras || valor < 0) corDoSaldo(valor) else Color.Unspecified
                NomeEValor(mes.format(FORMATO_MES), valor, if (i == 0) FontWeight.Bold else null, cor)
                if (comBarras) Medida(valor, null, maximo)
                if (i > 0 && valor != 0L && r.mesesDaMedia.isNotEmpty() && mes !in r.mesesDaMedia) {
                    Rotulo(stringResource(R.string.relatorios_fora_da_media))
                }
            }
        }
        textoMedia(soma.mediaCentavos)?.let { Rotulo(it) }
    }
}

@Composable
private fun Titulo(texto: String, pergunta: String? = null) {
    Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 8.dp)) {
        Text(texto, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleSmall)
        if (pergunta != null) Rotulo(pergunta)
    }
}

@Composable
private fun NomeEValor(nome: String, centavos: Long, peso: FontWeight? = null, cor: Color = Color.Unspecified) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(nome, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge, fontWeight = peso)
        Text(Dinheiro.formatar(centavos), style = MaterialTheme.typography.bodyLarge, fontWeight = peso, color = cor)
    }
}

/**
 * Uma barra com o tamanho do [valor] diante do [maximo] da lista, e um risco na [media]. O valor e a média estão
 * escritos ao lado, e quem ouve a tela não precisa dela.
 */
@Composable
private fun Medida(valor: Long, media: Long?, maximo: Long) {
    val barra = MaterialTheme.colorScheme.primary
    val risco = MaterialTheme.colorScheme.onSurface
    Canvas(
        Modifier
            .fillMaxWidth()
            .height(14.dp),
    ) {
        val parte = { centavos: Long -> if (maximo <= 0) 0f else size.width * centavos.coerceAtLeast(0) / maximo }
        val folga = 3.dp.toPx()
        drawRoundRect(barra, Offset(0f, folga), Size(parte(valor), size.height - 2 * folga), CornerRadius(3.dp.toPx()))
        if (media != null && media > 0) {
            val x = parte(media).coerceIn(1.dp.toPx(), size.width - 1.dp.toPx())
            drawLine(risco, Offset(x, 0f), Offset(x, size.height), 2.dp.toPx())
        }
    }
}

private fun Relatorio.soma(total: Total): Soma = bloco(total)?.soma ?: resultado

private fun Relatorio.bloco(total: Total): Bloco? = when (total) {
    Total.RECEITAS -> receitas
    Total.DESPESAS -> despesas
    Total.RESULTADO -> null
}

@Composable
private fun nomeDoGrupo(id: String, categorias: List<Categoria>): String = when (id) {
    Grupo.SEM_COMPRA -> stringResource(R.string.relatorios_sem_compra)
    Grupo.ESTIMATIVA -> stringResource(R.string.relatorios_estimativa)
    else -> categorias.firstOrNull { it.id == id }?.nome ?: stringResource(R.string.relatorios_sem_categoria)
}

@Composable
private fun nomeDoItem(item: ItemDoRelatorio): String = when (item) {
    is ItemDoRelatorio.DoLancamento -> item.lancamento.descricao
    is ItemDoRelatorio.DaFatura -> item.fatura.descricao
    is ItemDoRelatorio.DaEstimativa -> item.fatura.lancamento.descricao
    is ItemDoRelatorio.DaCompra -> nomeDoItemDaFatura(item.item)
}

/** O dia, o que falta acontecer, de onde veio e a conta ou a fatura. */
@Composable
private fun detalheDoItem(item: ItemDoRelatorio, cadastros: Cadastros): String {
    val origem = when (item) {
        is ItemDoRelatorio.DoLancamento -> item.lancamento.origem
        is ItemDoRelatorio.DaFatura -> item.fatura.origem
        is ItemDoRelatorio.DaCompra -> item.item.compra.origem
        is ItemDoRelatorio.DaEstimativa -> null
    }
    val desconhecido = stringResource(R.string.lancamentos_desconhecido)
    val certeza = stringResource(if (item.podeMudar) R.string.fluxo_pode_mudar else R.string.fluxo_confirmado)
    return listOfNotNull(
        item.data.format(FORMATO_DATA),
        when (item) {
            is ItemDoRelatorio.DoLancamento -> stringResource(R.string.relatorios_previsto).takeIf { item.previsto }
            is ItemDoRelatorio.DaFatura -> stringResource(R.string.relatorios_prevista).takeIf { item.previsto }
            // A compra já foi feita: o que falta é a fatura dela.
            is ItemDoRelatorio.DaCompra, is ItemDoRelatorio.DaEstimativa -> null
        },
        certeza.takeIf { if (item is ItemDoRelatorio.DaCompra) item.podeMudar else item.previsto },
        stringResource(R.string.lancamentos_planilha).takeIf { origem == Origem.IMPORT },
        stringResource(R.string.lancamentos_do_push).takeIf { origem == Origem.CAPTURA },
        when (item) {
            is ItemDoRelatorio.DoLancamento -> listOfNotNull(
                stringResource(R.string.lancamentos_recorrente).takeIf { item.lancamento.recorrencia != null },
                item.lancamento.conta?.let { nomesDasContas(cadastros.contas)[it] ?: desconhecido },
            ).joinToString(" · ").ifEmpty { null }
            is ItemDoRelatorio.DaCompra ->
                stringResource(R.string.relatorios_da_fatura, item.fatura.cartao.nome, item.fatura.noFluxo.data.format(FORMATO_DIA))
            is ItemDoRelatorio.DaEstimativa -> item.fatura.projecao?.let {
                pluralStringResource(R.plurals.relatorios_por_dia, it.dias, Dinheiro.formatar(-it.porDiaCentavos), it.dias)
            }
            is ItemDoRelatorio.DaFatura -> when {
                item.comprasCentavos == 0L -> stringResource(R.string.relatorios_fatura_sem_compra)
                item.comprasCentavos > 0 -> stringResource(R.string.relatorios_estornos_passam, Dinheiro.formatar(item.comprasCentavos))
                else -> stringResource(
                    R.string.relatorios_fatura_cobrou,
                    Dinheiro.formatar(-item.fatura.valorCentavos),
                    Dinheiro.formatar(-item.comprasCentavos),
                )
            }
        },
    ).joinToString(" · ")
}

/** "projetado R$ 90,00", com o que ainda pode mudar, ou `null` quando ele é o próprio valor real. */
@Composable
private fun textoProjetado(soma: Soma): String? =
    if (soma.podeMudarCentavos == 0L) null else stringResource(R.string.relatorios_valor_projetado, Dinheiro.formatar(soma.valorCentavos))

/** "média R$ 90,00", ou `null` quando nenhum mês conta nela. */
@Composable
private fun textoMedia(centavos: Long?): String? = centavos?.let { stringResource(R.string.relatorios_media, Dinheiro.formatar(it)) }

/** De que meses a média é, em que mês conta a compra no cartão e, num mês que ainda não acabou, o que há do previsto. */
@Composable
private fun textoDaMedia(r: Relatorio, hoje: LocalDate): String {
    val meses = r.mesesDaMedia
    val daMedia = when (meses.size) {
        0 -> stringResource(R.string.relatorios_sem_media)
        1 -> stringResource(R.string.relatorios_media_de_um_mes, meses.first().format(FORMATO_MES))
        else -> stringResource(
            R.string.relatorios_media_de_meses,
            meses.size,
            meses.last().format(FORMATO_MES),
            meses.first().format(FORMATO_MES),
        )
    }
    val doPrevisto = stringResource(R.string.relatorios_previsto_na_soma).takeIf { r.mes >= YearMonth.from(hoje) }
    return listOfNotNull(daMedia, stringResource(R.string.relatorios_mes_da_compra), doPrevisto).joinToString(" ")
}

@Preview(showBackground = true)
@Composable
private fun RelatoriosScreenPreview() {
    val dia = LocalDate.of(2027, 3, 10)
    val categorias = listOf(Categoria("m", "Moradia"), Categoria("s", "Salário"))
    val lancamentos = listOf(
        Lancamento("1", dia.withDayOfMonth(5), "Salário", 500_000, StatusLancamento.REALIZADO, Natureza.RECEITA, categoria = "s"),
        Lancamento("2", dia.withDayOfMonth(20), "Luz", -18_000, StatusLancamento.PREVISTO, Natureza.DESPESA, categoria = "m"),
        Lancamento("3", dia.minusMonths(1), "Aluguel", -150_000, StatusLancamento.REALIZADO, Natureza.DESPESA, categoria = "m"),
        Lancamento("4", dia.minusMonths(2), "Aluguel", -150_000, StatusLancamento.REALIZADO, Natureza.DESPESA, categoria = "m"),
    )
    NoAzulTheme {
        RelatoriosScreen(
            estado = EstadoRelatorios.Pronto(
                "casa",
                Relatorio.de(lancamentos, emptyList(), categorias, emptyList(), YearMonth.from(dia), dia),
                FechamentoDoMes(
                    Fechamento(100_000, 500_000, 0, -50_000, 0, -200_000, 0, 350_000),
                    Fechamento(100_000, 500_000, 18_000, -50_000, 0, -200_000, 0, 332_000),
                    calculado = false,
                ),
                Cadastros(categorias = categorias),
                lancamentos,
            ),
            aviso = null,
            hoje = dia,
            onVoltar = {},
            onMesAnterior = {},
            onProximoMes = {},
            onSalvar = { null },
            onSalvarCompra = { _, _ -> null },
            onApagar = {},
            onApagarCompra = {},
            onCadastrarCategoria = { NovaCategoria.Gravada("nova") },
            onDesfazer = {},
            onTentarDeNovo = {},
            onAvisoVisto = {},
        )
    }
}
