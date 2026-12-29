package br.com.rodorush.noazul.ui.relatorios

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Card
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fluxo.ColunaDoFechamento
import br.com.rodorush.noazul.fluxo.Fechamento
import br.com.rodorush.noazul.fluxo.FechamentoDoMes
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.relatorio.GrupoDoFechamento
import br.com.rodorush.noazul.relatorio.ItemDoFechamento
import br.com.rodorush.noazul.relatorio.ItensDoFechamento
import br.com.rodorush.noazul.relatorio.LinhaDoFechamento
import br.com.rodorush.noazul.ui.comum.FORMATO_MES
import br.com.rodorush.noazul.ui.comum.Rotulo
import br.com.rodorush.noazul.ui.theme.corDoSaldo
import br.com.rodorush.noazul.ui.theme.corDoValor
import java.io.Serializable

/**
 * O caminho do saldo inicial ao final das contas do fluxo de caixa: o que aconteceu, com o confirmado e com tudo. O valor
 * que tem algum dos [itens] se abre na lista deles.
 */
@Composable
internal fun ComoFecha(fechamento: FechamentoDoMes?, itens: ItensDoFechamento, onAbrir: (ValorDoQuadro) -> Unit) {
    Titulo(stringResource(R.string.relatorios_como_fecha), stringResource(R.string.relatorios_pergunta_do_fechamento))
    val notas = if (fechamento == null) {
        listOf(R.string.relatorios_sem_saldo)
    } else {
        val lados = with(fechamento) { listOf(realizado, confirmado, projetado) }
        Card(Modifier.padding(horizontal = 16.dp)) { QuadroDoFechamento(linhasDoFechamento(lados), itens, onAbrir) }
        val ha = { valor: (Fechamento) -> Long -> lados.any { valor(it) != 0L } }
        listOfNotNull(
            R.string.relatorios_sobre_o_saldo,
            R.string.relatorios_sobre_o_inicial.takeIf { lados.distinctBy { it.inicialCentavos }.size > 1 },
            R.string.relatorios_sobre_o_calculado.takeIf { fechamento.calculado },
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

/**
 * Uma linha do quadro, com o valor de cada [ColunaDoFechamento] e o sinal do que ela faz no saldo.
 *
 * @property linha a que se abre na lista de cada valor, ou `null` no saldo inicial e no final.
 */
private data class LinhaDoQuadro(@StringRes val nome: Int, val valores: List<Long>, val linha: LinhaDoFechamento? = null)

/** O que pode não haver no mês, como a transferência, só entra quando há. */
private fun linhasDoFechamento(lados: List<Fechamento>): List<LinhaDoQuadro> {
    val saldo = { nome: Int, valor: (Fechamento) -> Long -> LinhaDoQuadro(nome, lados.map(valor)) }
    val linha = { qual: LinhaDoFechamento, valor: (Fechamento) -> Long -> LinhaDoQuadro(qual.nome, lados.map(valor), qual) }
    val opcionais = listOf(
        linha(LinhaDoFechamento.TRANSFERENCIAS, Fechamento::transferenciasCentavos),
        linha(LinhaDoFechamento.PRIMEIRA_CONFERENCIA, Fechamento::primeiraConferenciaCentavos),
        linha(LinhaDoFechamento.SEM_LANCAMENTO, Fechamento::semLancamentoCentavos),
        linha(LinhaDoFechamento.FORA_DO_SALDO, Fechamento::foraDoSaldoCentavos),
    ).filter { linha -> linha.valores.any { it != 0L } }
    return listOf(
        saldo(R.string.relatorios_saldo_inicial, Fechamento::inicialCentavos),
        linha(LinhaDoFechamento.RECEITAS, Fechamento::receitasCentavos),
        linha(LinhaDoFechamento.DESPESAS) { -it.despesasCentavos },
    ) + opcionais + saldo(R.string.relatorios_saldo_final, Fechamento::finalCentavos)
}

/**
 * O nome de cada linha em cima e os três valores embaixo. A letra diminui para eles caberem lado a lado e, se nem assim
 * couberem, cada valor fica na sua linha, com o nome da coluna.
 */
@Composable
private fun QuadroDoFechamento(linhas: List<LinhaDoQuadro>, itens: ItensDoFechamento, onAbrir: (ValorDoQuadro) -> Unit) {
    val colunas = ColunaDoFechamento.entries.map { stringResource(it.nome) }
    val normal = MaterialTheme.typography.bodyMedium
    val menor = MaterialTheme.typography.bodySmall
    val medidor = rememberTextMeasurer(cacheSize = 0)
    BoxWithConstraints(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
        val largura = with(LocalDensity.current) { (maxWidth - ENTRE_AS_COLUNAS * 2).roundToPx() } / colunas.size
        // O negrito do saldo final é o mais largo.
        val estilo = remember(linhas, largura, medidor, normal, menor) {
            val textos = colunas + linhas.flatMap { it.valores.map(Dinheiro::formatar) }.distinct()
            listOf(normal, menor).firstOrNull { estilo ->
                textos.all { medidor.measure(it, estilo.copy(fontWeight = FontWeight.Bold), softWrap = false).size.width <= largura }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (estilo != null) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(ENTRE_AS_COLUNAS)) {
                    for (coluna in colunas) Text(coluna, Modifier.weight(1f), style = estilo, textAlign = TextAlign.End)
                }
            }
            for (linha in linhas) {
                val ehFinal = linha === linhas.last()
                val peso = FontWeight.Bold.takeIf { ehFinal }
                if (ehFinal) HorizontalDivider()
                val nome = stringResource(linha.nome)
                val celula: @Composable (ColunaDoFechamento, Modifier) -> Unit = { coluna, modifier ->
                    val centavos = linha.valores[coluna.ordinal]
                    val titulo = colunas[coluna.ordinal]
                    val valor = linha.linha?.let { ValorDoQuadro(it, coluna) }
                    Celula(
                        Dinheiro.formatar(centavos),
                        leitura = "$nome, $titulo ${Dinheiro.formatar(centavos)}",
                        // Só o realizado é saldo real: as outras colunas têm previsto dentro.
                        cor = if (valor == null) corDoSaldo(centavos, projecao = coluna != ColunaDoFechamento.REALIZADO) else corDoValor(centavos),
                        estilo = (estilo ?: normal).copy(fontWeight = peso),
                        titulo = titulo.takeIf { estilo == null },
                        onAbrir = valor?.takeIf { itens.de(it.linha, it.coluna).isNotEmpty() }?.let { { onAbrir(it) } },
                        modifier = modifier,
                    )
                }
                Column(Modifier.fillMaxWidth()) {
                    // O leitor de tela ouve o nome da linha em cada valor dela.
                    Text(nome, Modifier.clearAndSetSemantics {}, style = normal, fontWeight = peso)
                    if (estilo != null) {
                        Row(horizontalArrangement = Arrangement.spacedBy(ENTRE_AS_COLUNAS)) {
                            for (coluna in ColunaDoFechamento.entries) celula(coluna, Modifier.weight(1f))
                        }
                    } else {
                        for (coluna in ColunaDoFechamento.entries) celula(coluna, Modifier.fillMaxWidth())
                    }
                }
            }
        }
    }
}

/**
 * Um valor do quadro.
 *
 * @param leitura o que o leitor de tela diz dele.
 * @param titulo o nome da coluna, quando cada valor fica na sua linha.
 * @param onAbrir abre a lista do que forma o valor, ou `null` quando não há o que abrir.
 */
@Composable
private fun Celula(
    valor: String,
    leitura: String,
    cor: Color,
    estilo: TextStyle,
    titulo: String?,
    onAbrir: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val toque = if (onAbrir == null) Modifier else Modifier.clickable(role = Role.Button, onClick = onAbrir)
    Row(
        modifier
            .clip(MaterialTheme.shapes.extraSmall)
            .then(toque)
            .clearAndSetSemantics { contentDescription = leitura }
            .padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(ENTRE_AS_COLUNAS),
    ) {
        if (titulo != null) Text(titulo, style = estilo, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            valor,
            Modifier.weight(1f),
            cor,
            style = estilo,
            textAlign = TextAlign.End,
            textDecoration = TextDecoration.Underline.takeIf { onAbrir != null },
        )
    }
}

private val ENTRE_AS_COLUNAS = 8.dp

/** Um valor do quadro que se abre na lista do que o forma. */
internal data class ValorDoQuadro(val linha: LinhaDoFechamento, val coluna: ColunaDoFechamento) : Serializable

internal val LinhaDoFechamento.nome: Int
    @StringRes get() = when (this) {
        LinhaDoFechamento.RECEITAS -> R.string.relatorios_receitas
        LinhaDoFechamento.DESPESAS -> R.string.relatorios_despesas
        LinhaDoFechamento.TRANSFERENCIAS -> R.string.relatorios_transferencias
        LinhaDoFechamento.PRIMEIRA_CONFERENCIA -> R.string.fluxo_primeira_conferencia
        LinhaDoFechamento.SEM_LANCAMENTO -> R.string.fluxo_sem_lancamento
        LinhaDoFechamento.FORA_DO_SALDO -> R.string.relatorios_fora_do_saldo
    }

internal val ColunaDoFechamento.nome: Int
    @StringRes get() = when (this) {
        ColunaDoFechamento.REALIZADO -> R.string.relatorios_realizado
        ColunaDoFechamento.CONFIRMADO -> R.string.relatorios_confirmado
        ColunaDoFechamento.PROJETADO -> R.string.relatorios_projetado
    }

/** O que explica a lista do [valor]. */
@Composable
private fun notaDaLista(valor: ValorDoQuadro): String {
    val daColuna = stringResource(
        when (valor.coluna) {
            ColunaDoFechamento.REALIZADO -> R.string.relatorios_sobre_o_realizado
            ColunaDoFechamento.CONFIRMADO -> R.string.relatorios_sobre_o_confirmado
            ColunaDoFechamento.PROJETADO -> R.string.relatorios_sobre_o_projetado
        },
    )
    return when (valor.linha) {
        LinhaDoFechamento.RECEITAS, LinhaDoFechamento.DESPESAS -> daColuna
        LinhaDoFechamento.TRANSFERENCIAS -> "$daColuna ${stringResource(R.string.relatorios_sobre_as_transferencias)}"
        LinhaDoFechamento.PRIMEIRA_CONFERENCIA -> stringResource(R.string.relatorios_sobre_a_primeira_conferencia)
        LinhaDoFechamento.SEM_LANCAMENTO -> stringResource(R.string.relatorios_sobre_o_sem_lancamento)
        LinhaDoFechamento.FORA_DO_SALDO ->
            "${stringResource(R.string.relatorios_sobre_o_fora_do_saldo)} ${stringResource(R.string.relatorios_sobre_o_sinal)}"
    }
}

/**
 * Um valor do quadro por dentro: o que saiu direto das contas e, depois, cada fatura.
 *
 * @param onAbrir abre o lançamento ou a compra com o id.
 */
@Composable
internal fun ListaDoValor(pronto: EstadoRelatorios.Pronto, valor: ValorDoQuadro, onAbrir: (String) -> Unit) {
    // Fica vazia quando o que havia no valor saiu dele com a lista aberta.
    val grupos = pronto.itens.de(valor.linha, valor.coluna)
    val total = grupos.sumOf { it.valorCentavos }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
        item {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                NomeEValor(pronto.relatorio.mes.format(FORMATO_MES), total, FontWeight.Bold, corDoValor(total))
                Text(
                    notaDaLista(valor),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (grupos.isEmpty()) Text(stringResource(R.string.relatorios_lista_vazia), style = MaterialTheme.typography.bodyMedium)
            }
        }
        for (grupo in grupos) {
            val fatura = grupo.fatura
            item {
                HorizontalDivider()
                Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                    when {
                        fatura != null -> {
                            NomeEValor(fatura.lancamento.descricao, grupo.valorCentavos, FontWeight.Medium)
                            Rotulo(detalheDaFatura(fatura, grupo))
                        }
                        // Sem fatura nenhuma, o subtotal é o total, que já está em cima.
                        grupos.size == 1 -> Text(stringResource(R.string.relatorios_lancamentos), style = MaterialTheme.typography.titleSmall)
                        else -> NomeEValor(stringResource(R.string.relatorios_lancamentos), grupo.valorCentavos, FontWeight.Medium)
                    }
                }
            }
            items(grupo.itens) { DoValor(it, valor.linha, pronto.cadastros, onAbrir) }
        }
    }
}

@Composable
private fun DoValor(item: ItemDoFechamento, linha: LinhaDoFechamento, cadastros: Cadastros, onAbrir: (String) -> Unit) {
    val doRelatorio = item.item
    if (doRelatorio != null) {
        Item(doRelatorio, item.valorCentavos, cadastros, onAbrir, noQuadro = true)
        return
    }
    val primeira = linha == LinhaDoFechamento.PRIMEIRA_CONFERENCIA
    LinhaDoItem(
        stringResource(R.string.relatorios_conferencia_de, item.data.format(FORMATO_DATA)),
        stringResource(if (primeira) R.string.fluxo_sobre_a_primeira_conferencia else R.string.fluxo_sobre_o_sem_lancamento),
        item.valorCentavos,
        onAbrir = null,
    )
}

/** De que dia é a [fatura] na lista de um valor, e se o valor dela ainda pode mudar. */
@Composable
private fun detalheDaFatura(fatura: Fatura, grupo: GrupoDoFechamento): String {
    val dia = fatura.noFluxo.data.format(FORMATO_DATA)
    if (fatura.noFluxo.status == StatusLancamento.REALIZADO) return stringResource(R.string.relatorios_paga_em, dia)
    val certeza = if (grupo.itens.any { it.item?.podeMudar == true }) R.string.fluxo_pode_mudar else R.string.fluxo_confirmado
    return "${stringResource(R.string.relatorios_prevista_para, dia)} · ${stringResource(certeza)}"
}
