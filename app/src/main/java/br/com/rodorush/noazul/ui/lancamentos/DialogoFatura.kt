package br.com.rodorush.noazul.ui.lancamentos

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fatura.FaturasVizinhas
import br.com.rodorush.noazul.fatura.FinalDoCartao
import br.com.rodorush.noazul.fatura.GrupoDoFinal
import br.com.rodorush.noazul.fatura.ItemDaFatura
import br.com.rodorush.noazul.fatura.ProjecaoDaFatura
import br.com.rodorush.noazul.fatura.SituacaoDoItem
import br.com.rodorush.noazul.fatura.UsoDoLimite
import br.com.rodorush.noazul.fatura.ValidacaoCompra
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import br.com.rodorush.noazul.sugestao.SugestaoDeCategoria
import br.com.rodorush.noazul.ui.comum.AcimaDoTeclado
import br.com.rodorush.noazul.ui.comum.BotaoPrevista
import br.com.rodorush.noazul.ui.comum.BotaoSugestao
import br.com.rodorush.noazul.ui.comum.CampoData
import br.com.rodorush.noazul.ui.comum.CorpoDoFormulario
import br.com.rodorush.noazul.ui.comum.FORMATO_DIA
import br.com.rodorush.noazul.ui.comum.FaixaSugestoes
import br.com.rodorush.noazul.ui.comum.MesEntreSetas
import br.com.rodorush.noazul.ui.comum.Opcoes
import br.com.rodorush.noazul.ui.comum.Rotulo
import br.com.rodorush.noazul.ui.comum.SUGESTOES_PARA_A_FAIXA
import br.com.rodorush.noazul.ui.comum.Seletor
import br.com.rodorush.noazul.ui.comum.ignorarToqueNoQueMudou
import br.com.rodorush.noazul.ui.comum.marcaDoPush
import br.com.rodorush.noazul.ui.comum.nomesDasCategorias
import br.com.rodorush.noazul.ui.comum.opcoesDeCartao
import br.com.rodorush.noazul.ui.comum.opcoesDeFinal
import br.com.rodorush.noazul.ui.theme.corDoSaldo
import br.com.rodorush.noazul.ui.theme.corDoValor
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

private val FORMATO_DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.forLanguageTag("pt-BR"))

/**
 * A fatura de um cartão: quando fecha e vence, a conta de débito, o valor, a data, o status e as compras do
 * ciclo. O valor começa na soma das compras, e trocá-lo pelo do banco grava a fatura, que daí em diante fica
 * com esse valor. Na projetada, a conta do que ela já tem mais as compras previstas e a estimativa até fechar vem no
 * alto, e as duas são também as últimas linhas das compras: a lista soma o mesmo que o "ao fechar" do fluxo de caixa, que
 * para no zero se o crédito de estorno passa de tudo. As compras de mais de um final do cartão vêm separadas por ele, com
 * a soma de cada um. A que veio do aviso do banco e pode ser uma das previstas pergunta se é, num botão. Tocar na
 * estimativa mostra as compras de onde a média vem. "Voltar às compras" apaga o valor gravado. A compra estornada aparece
 * riscada, e o crédito do estorno de uma fatura já fechada, numa linha própria. Tocar numa compra ou no crédito dela a abre por cima. A compra sem
 * categoria mostra a que o app sugere, num botão que a aceita, e com duas ou mais uma faixa abre a janela que
 * as mostra juntas.
 *
 * Marcar como realizada a fatura que ainda vai vencer passa a data para hoje, enquanto o casal não escolhe
 * outra.
 *
 * O formulário segue a fatura enquanto o casal não mexe nele: a compra editada por cima muda o valor à
 * vista.
 *
 * As setas levam à fatura anterior e à seguinte do cartão, no mesmo diálogo. Com uma mudança por salvar elas
 * travam, para não a perder.
 *
 * @param vizinhas as faturas do mesmo cartão a que as setas levam.
 * @param uso quanto do limite do cartão está usado, ou `null` se ele não tem limite.
 * @param onTrocar mostra outra fatura no lugar desta.
 * @param onSalvar grava a fatura e devolve o erro que impediu a gravação, ou `null`. O `true` diz que a soma das
 * compras é o valor do banco.
 * @param onAbrirCompra abre a compra do id.
 * @param onAceitarSugestoes grava em cada compra a categoria que a [sugestao] tem para ela.
 * @param previstas a prevista que a compra do aviso do banco pode confirmar, pelo id da do aviso.
 * @param aCaminho os ids das compras que esperam o servidor com a prevista confirmada.
 * @param onConfirmarPrevista confirma a prevista com a compra do aviso.
 * @param barra a dos avisos da tela, que com a fatura aberta aparecem nela.
 */
@Composable
internal fun DialogoFatura(
    fatura: Fatura,
    vizinhas: FaturasVizinhas,
    uso: UsoDoLimite?,
    cadastros: Cadastros,
    hoje: LocalDate,
    onTrocar: (Fatura) -> Unit,
    onSalvar: (Lancamento, Boolean) -> ErroLancamento?,
    onVoltarAsCompras: (Fatura) -> Unit,
    onAbrirCompra: (String) -> Unit,
    onFechar: () -> Unit,
    sugestao: SugestaoDeCategoria,
    onAceitarSugestoes: (List<Compra>) -> Unit,
    previstas: Map<String, Compra>,
    aCaminho: Set<String>,
    onConfirmarPrevista: (Compra) -> Unit,
    barra: SnackbarHostState,
) {
    val atual = fatura.lancamento
    // O que o casal mudou, ou null para seguir a fatura. Recomeça a cada fatura que a seta traz.
    var valorEditado by rememberSaveable(fatura.id) { mutableStateOf<String?>(null) }
    var dataEditada by rememberSaveable(fatura.id) { mutableStateOf<String?>(null) }
    var statusEscolhido by rememberSaveable(fatura.id) { mutableStateOf<StatusLancamento?>(null) }
    var marcadoDoBanco by rememberSaveable(fatura.id) { mutableStateOf(false) }
    var erro by remember(fatura.id) { mutableStateOf<ErroLancamento?>(null) }
    val rolagem = rememberSaveable(fatura.id, saver = ScrollState.Saver) { ScrollState(0) }

    val valor = valorEditado ?: Dinheiro.paraEditar(atual.valorCentavos)
    val status = statusEscolhido ?: atual.status
    // Paga antes do vencimento, ela sai hoje, como no ✓ da lista.
    val dia = dataEditada?.let(LocalDate::parse)
        ?: if (status == StatusLancamento.REALIZADO) minOf(atual.data, hoje) else atual.data
    val centavos = Dinheiro.centavosDe(valor)
    val valorInvalido = valor.isNotBlank() && centavos == null
    // O valor trocado já grava a fatura, e a gravada já tem o do banco.
    val confirma = fatura.gravada == null && status == StatusLancamento.PREVISTO && centavos != null && centavos > 0 &&
        -centavos == atual.valorCentavos
    val porSalvar = valor != Dinheiro.paraEditar(atual.valorCentavos) || dia != atual.data || status != atual.status ||
        (confirma && marcadoDoBanco)
    val temVizinha = vizinhas.anterior != null || vizinhas.seguinte != null
    val nomeDaConta = nomesDasContas(cadastros.contas)[atual.conta] ?: stringResource(R.string.lancamentos_desconhecido)
    val nomes = nomesDasCategorias(cadastros.categorias)
    // O crédito é de uma compra que está noutra fatura, e a sugestão aparece lá.
    val sugestoes = (fatura.itens + fatura.previstas).filter { it.situacao != SituacaoDoItem.CREDITO }.mapNotNull { item ->
        val categoria = sugestao.para(item.compra) ?: return@mapNotNull null
        val nome = nomes[categoria] ?: return@mapNotNull null
        val doBanco = item.compra.descricao.takeIf { cadastros.nomes.dado(item.compra) != null }
        SugestaoNaLista(item.compra.id, item.data, nomeDoItemDaFatura(item, cadastros.nomes), item.valorCentavos, categoria, nome, doBanco)
    }
    var vendoSugestoes by rememberSaveable { mutableStateOf(false) }
    var vendoMedia by rememberSaveable(fatura.id) { mutableStateOf(false) }
    // A última compra que sai da média fecha a lista dela.
    LaunchedEffect(fatura.projecao == null) { if (fatura.projecao == null) vendoMedia = false }

    AlertDialog(
        onDismissRequest = onFechar,
        modifier = Modifier.safeDrawingPadding().ignorarToqueNoQueMudou(),
        properties = AcimaDoTeclado,
        title = { Text(Faturas.descricao(fatura.cartao)) },
        text = {
            // Na altura toda, o diálogo não encolhe na fatura curta, e as setas ficam no mesmo lugar.
            CorpoDoFormulario(erro?.let { mensagem(it) }, rolagem, alturaToda = temVizinha, barra = barra) {
                MesEntreSetas(
                    fatura.mes,
                    stringResource(R.string.faturas_anterior),
                    stringResource(R.string.faturas_proxima),
                    vizinhas.anterior?.takeUnless { porSalvar }?.let { { onTrocar(it) } },
                    vizinhas.seguinte?.takeUnless { porSalvar }?.let { { onTrocar(it) } },
                )
                if (porSalvar && temVizinha) Rotulo(stringResource(R.string.faturas_por_salvar))
                Text(
                    stringResource(
                        R.string.faturas_datas,
                        textoFechamento(fatura, hoje),
                        fatura.vencimento.format(FORMATO_DATA),
                        nomeDaConta,
                    ),
                    style = MaterialTheme.typography.bodyMedium,
                )
                uso?.let {
                    Text(
                        stringResource(
                            R.string.faturas_limite,
                            Dinheiro.formatar(it.limiteCentavos),
                            Dinheiro.formatar(it.usadoCentavos),
                            Dinheiro.formatar(it.disponivelCentavos),
                        ),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                if (fatura.projetada) ContaAoFechar(fatura) { vendoMedia = true }
                OutlinedTextField(
                    value = valor,
                    onValueChange = { valorEditado = it },
                    label = { Text(stringResource(R.string.lancamentos_valor)) },
                    singleLine = true,
                    isError = valorInvalido,
                    supportingText = {
                        Text(
                            when {
                                valorInvalido -> stringResource(R.string.lancamentos_valor_exemplo)
                                fatura.gravada == null -> stringResource(R.string.faturas_valor_dica)
                                // Sem sinal, como o campo Valor ao lado.
                                else -> stringResource(R.string.faturas_valor_gravado, Dinheiro.formatar(-fatura.somaCentavos))
                            },
                        )
                    },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
                if (confirma) {
                    LinhaDeMarca(
                        stringResource(R.string.faturas_valor_do_banco),
                        stringResource(R.string.faturas_valor_do_banco_dica),
                        marcadoDoBanco,
                    ) { marcadoDoBanco = it }
                }
                CampoData(dia) { dataEditada = it.toString() }
                Opcoes(
                    rotulo = stringResource(R.string.lancamentos_status),
                    opcoes = StatusLancamento.entries,
                    escolhida = status,
                    texto = {
                        stringResource(if (it == StatusLancamento.PREVISTO) R.string.lancamentos_previsto else R.string.lancamentos_realizado)
                    },
                ) { statusEscolhido = it }
                Rotulo(stringResource(R.string.faturas_compras))
                if (fatura.itens.isEmpty() && fatura.previstas.isEmpty()) {
                    Text(stringResource(R.string.faturas_sem_compras), style = MaterialTheme.typography.bodyMedium)
                }
                if (sugestoes.size >= SUGESTOES_PARA_A_FAIXA) FaixaSugestoes(sugestoes.size) { vendoSugestoes = true }
                val linha: @Composable (ItemDaFatura) -> Unit = { item ->
                    val compra = item.compra
                    val credito = item.situacao == SituacaoDoItem.CREDITO
                    val sugerida = if (credito) null else sugestao.para(compra)?.let { nomes[it] }
                    LinhaDaCompra(item, cadastros.nomes, nomes, onAbrir = { onAbrirCompra(compra.id) }) {
                        previstas[compra.id].takeUnless { credito }?.let {
                            BotaoPrevista(it, enabled = compra.id !in aCaminho) { onConfirmarPrevista(compra) }
                        }
                        sugerida?.let { BotaoSugestao(it) { onAceitarSugestoes(listOf(compra)) } }
                    }
                }
                val finais = fatura.porFinal
                finais.forEach { doFinal ->
                    if (finais.size > 1) {
                        val nome = doFinal.final?.let { stringResource(R.string.faturas_final, it) } ?: stringResource(R.string.faturas_sem_final)
                        SomaDoGrupo(nome, doFinal.somaCentavos)
                    }
                    doFinal.itens.forEach { linha(it) }
                }
                if (fatura.previstas.isNotEmpty()) {
                    SomaDoGrupo(stringResource(R.string.faturas_previstas), fatura.previstasCentavos, corDoSaldo(fatura.previstasCentavos, projecao = true))
                    fatura.previstas.forEach { linha(it) }
                }
                fatura.projecao?.let {
                    ListItem(
                        headlineContent = { Text(nomeDaEstimativa(fatura)) },
                        supportingContent = { Text(textoDaEstimativa(it)) },
                        trailingContent = {
                            Text(Dinheiro.formatar(it.aEntrarCentavos), color = corDoSaldo(it.aEntrarCentavos, projecao = true))
                        },
                        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
                        modifier = Modifier.clickable { vendoMedia = true },
                    )
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    val novo = atual.copy(valorCentavos = -(centavos ?: 0), data = dia, status = status)
                    val valorDoBanco = confirma && marcadoDoBanco
                    erro = if (novo == atual && !valorDoBanco) null else onSalvar(novo, valorDoBanco)
                    if (erro == null) onFechar()
                },
                enabled = centavos != null && centavos > 0,
            ) { Text(stringResource(R.string.lancamentos_salvar)) }
        },
        dismissButton = {
            Row {
                if (fatura.gravada != null) {
                    TextButton(onClick = {
                        onVoltarAsCompras(fatura)
                        onFechar()
                    }) { Text(stringResource(R.string.faturas_voltar_as_compras)) }
                }
                TextButton(onClick = onFechar) { Text(stringResource(R.string.lancamentos_cancelar)) }
            }
        },
    )
    if (vendoSugestoes) {
        DialogoSugestoes(
            sugestoes,
            onAceitar = { ids -> onAceitarSugestoes((fatura.itens + fatura.previstas).map { it.compra }.distinct().filter { it.id in ids }) },
            onFechar = { vendoSugestoes = false },
        )
    }
    if (vendoMedia) {
        fatura.projecao?.let { DialogoDaMedia(it, cadastros.nomes, nomes, onAbrirCompra) { vendoMedia = false } }
    }
}

/**
 * Quanto a [fatura] deve somar no fechamento: o que ela já tem mais as compras previstas e a estimativa, sem sinal e com as
 * cores do topo do fluxo de caixa. O crédito de estorno que passa das compras aparece negativo. Tocar na estimativa mostra
 * de onde ela vem.
 */
@Composable
private fun ContaAoFechar(fatura: Fatura, onVerMedia: () -> Unit) {
    val aoFechar = fatura.noFluxo.valorCentavos
    Column(
        Modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, MaterialTheme.shapes.medium),
    ) {
        LinhaDaConta(stringResource(R.string.faturas_ate_agora), fatura.somaCentavos, corDoValor(fatura.somaCentavos))
        if (fatura.previstas.isNotEmpty()) {
            LinhaDaConta(
                stringResource(R.string.faturas_compras_previstas),
                fatura.previstasCentavos,
                corDoSaldo(fatura.previstasCentavos, projecao = true),
            )
        }
        fatura.projecao?.let {
            LinhaDaConta(
                nomeDaEstimativa(fatura),
                it.aEntrarCentavos,
                corDoSaldo(it.aEntrarCentavos, projecao = true),
                Modifier.clickable(role = Role.Button, onClick = onVerMedia),
                detalhe = textoDaEstimativa(it),
            )
        }
        HorizontalDivider()
        LinhaDaConta(stringResource(R.string.faturas_ao_fechar), aoFechar, corDoSaldo(aoFechar, projecao = true))
    }
}

/**
 * Uma linha da [ContaAoFechar], com o [centavos] da despesa sem o sinal.
 *
 * @param detalhe o que vem embaixo do [rotulo], na linha que se abre, ou `null` nas outras.
 */
@Composable
private fun LinhaDaConta(rotulo: String, centavos: Long, cor: Color, modifier: Modifier = Modifier, detalhe: String? = null) {
    Row(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(rotulo, style = MaterialTheme.typography.bodyMedium, textDecoration = detalhe?.let { TextDecoration.Underline })
            detalhe?.let { Rotulo(it) }
        }
        Text(Dinheiro.formatar(-centavos), color = cor, style = MaterialTheme.typography.titleMedium)
    }
}

/** O [nome] de um grupo de compras da fatura, um final do cartão ou as previstas, e o que elas somam, em cima delas. */
@Composable
private fun SomaDoGrupo(nome: String, somaCentavos: Long, cor: Color = Color.Unspecified) {
    Column {
        HorizontalDivider()
        Row(
            Modifier
                .fillMaxWidth()
                .padding(start = 16.dp, end = 16.dp, top = 12.dp)
                .semantics(mergeDescendants = true) { heading() },
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(nome, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
            Text(Dinheiro.formatar(somaCentavos), color = cor, style = MaterialTheme.typography.titleSmall)
        }
    }
}

/** "Estimativa até 19/12", com o último dia em que uma compra entra na [fatura]. */
@Composable
private fun nomeDaEstimativa(fatura: Fatura): String =
    stringResource(R.string.faturas_estimativa, fatura.fechamento.minusDays(1).format(FORMATO_DIA))

/** A média por dia e os dias em que a estimativa a conta, e se ela parou no limite do cartão. */
@Composable
private fun textoDaEstimativa(projecao: ProjecaoDaFatura): String {
    val media = pluralStringResource(
        if (projecao.cicloInteiro) R.plurals.faturas_por_dia_ciclo else R.plurals.faturas_por_dia,
        projecao.dias,
        Dinheiro.formatar(-projecao.porDiaCentavos),
        projecao.dias,
    )
    return if (projecao.noLimite) stringResource(R.string.faturas_ate_o_limite, media) else media
}

/**
 * As compras de onde vem a média por dia da [projecao], da maior para a menor. A que se marca para não contar sai daqui.
 *
 * @param categorias o nome de cada categoria, pelo id.
 */
@Composable
private fun DialogoDaMedia(
    projecao: ProjecaoDaFatura,
    nomes: NomesDosLugares,
    categorias: Map<String, String>,
    onAbrirCompra: (String) -> Unit,
    onFechar: () -> Unit,
) {
    val media = projecao.media
    AlertDialog(
        onDismissRequest = onFechar,
        modifier = Modifier.ignorarToqueNoQueMudou(),
        title = { Text(stringResource(R.string.faturas_media)) },
        text = {
            LazyColumn {
                item {
                    Text(
                        pluralStringResource(
                            R.plurals.faturas_media_resumo,
                            media.compras.size,
                            Dinheiro.formatar(-projecao.porDiaCentavos),
                            Dinheiro.formatar(-media.gastoCentavos),
                            media.compras.size,
                            media.desde.format(FORMATO_DIA),
                            media.desde.plusDays(media.dias - 1L).format(FORMATO_DIA),
                            media.dias,
                        ),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Rotulo(stringResource(R.string.faturas_media_dica))
                }
                items(media.compras, key = { it.id }) { compra ->
                    LinhaDaCompra(ItemDaFatura(compra, 1, compra.valorCentavos), nomes, categorias, onAbrir = { onAbrirCompra(compra.id) })
                }
            }
        },
        confirmButton = { TextButton(onClick = onFechar) { Text(stringResource(R.string.comum_fechar)) } },
    )
}

/**
 * Uma compra na lista da fatura ou da média, riscada quando o estorno a tirou da soma, ou o crédito do estorno dela.
 *
 * @param categorias o nome de cada categoria, pelo id.
 * @param embaixo o que vem depois do detalhe, como o botão da categoria sugerida.
 */
@Composable
private fun LinhaDaCompra(
    item: ItemDaFatura,
    nomes: NomesDosLugares,
    categorias: Map<String, String>,
    onAbrir: () -> Unit,
    embaixo: @Composable () -> Unit = {},
) {
    val compra = item.compra
    val credito = item.situacao == SituacaoDoItem.CREDITO
    val risco = if (item.situacao == SituacaoDoItem.RISCADO) TextDecoration.LineThrough else null
    val doPush = marcaDoPush(compra.descricao.takeIf { nomes.dado(compra) != null })
    val estornada = stringResource(R.string.faturas_estornada_em, compra.estornadaEm?.format(FORMATO_DATA).orEmpty())
    val foraDaMedia = stringResource(R.string.faturas_fora_da_media)
    val dia = item.data.format(FORMATO_DATA)
    val doFinal = stringResource(R.string.faturas_do_final, compra.final.orEmpty())
    val detalhe = listOfNotNull(
        if (compra.prevista) stringResource(R.string.faturas_prevista_para, dia) else dia,
        // As previstas não se separam pelo final na fatura.
        doFinal.takeIf { compra.prevista && compra.final != null },
        // No crédito, só com o nome dado: sem ele, o texto do banco já está no título.
        doPush.takeIf { compra.origem == Origem.CAPTURA && (!credito || nomes.dado(compra) != null) },
        // Também na que a fatura fechada cobrou: o crédito dela está em outra fatura.
        estornada.takeIf { compra.estornadaEm != null && !credito },
        foraDaMedia.takeIf { compra.foraDaMedia && !credito },
        compra.categoria?.let { categorias[it] }.takeIf { !credito },
    )
    ListItem(
        headlineContent = { Text(nomeDoItemDaFatura(item, nomes), textDecoration = risco) },
        supportingContent = {
            Column {
                Text(detalhe.joinToString(" · "))
                embaixo()
            }
        },
        trailingContent = { Text(Dinheiro.formatar(item.valorCentavos), textDecoration = risco) },
        colors = ListItemDefaults.colors(containerColor = Color.Transparent),
        modifier = Modifier.clickable(onClick = onAbrir),
    )
}

/**
 * Os campos que a compra tem a mais que o lançamento: o cartão, o final dele e as parcelas. O final só se escolhe no
 * cartão que tem mais de um. Embaixo das parcelas, a fatura em que a compra cai, ou as faturas da primeira e da última
 * parcela.
 *
 * @param finais os finais entre os quais se escolhe ([FinalDoCartao.paraEscolher]). Vazio esconde o campo.
 * @param final a escolha do campo, ou vazio antes dela.
 * @param numeroDeParcelas as [parcelas] já lidas, ou `null` se o texto não vale.
 * @param dia o que põe a compra numa fatura ([Faturas.diaNaFatura]).
 */
@Composable
internal fun CamposDaCompra(
    cadastros: Cadastros,
    original: Compra?,
    cartao: String,
    finais: List<String>,
    final: String,
    parcelas: String,
    numeroDeParcelas: Int?,
    dia: LocalDate,
    enabled: Boolean,
    onCartao: (String) -> Unit,
    onFinal: (String) -> Unit,
    onParcelas: (String) -> Unit,
) {
    Seletor(
        stringResource(R.string.lancamentos_cartao),
        opcoesDeCartao(cadastros.cartoes, original?.cartao),
        cartao.ifEmpty { null },
        enabled = enabled,
    ) { onCartao(it) }
    if (finais.isNotEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Seletor(stringResource(R.string.lancamentos_final), opcoesDeFinal(finais), final, enabled = enabled, onEscolher = onFinal)
            if (enabled) Rotulo(stringResource(R.string.lancamentos_final_dica))
        }
    }
    val doCartao = cadastros.cartoes.firstOrNull { it.id == cartao }
    val invalidas = parcelas.isNotBlank() && numeroDeParcelas == null
    val dica = when {
        invalidas -> stringResource(R.string.lancamentos_parcelas_dica, ValidacaoCompra.PARCELAS_MAX)
        doCartao == null || numeroDeParcelas == null -> null
        else -> {
            val primeira = Faturas.mesDaCompra(doCartao, dia)
            val vencimento = { mes: YearMonth -> Faturas.vencimento(doCartao, mes).format(FORMATO_DATA) }
            if (numeroDeParcelas == 1) {
                stringResource(R.string.lancamentos_compra_na_fatura, vencimento(primeira))
            } else {
                stringResource(R.string.lancamentos_compra_nas_faturas, vencimento(primeira), vencimento(primeira.plusMonths(numeroDeParcelas - 1L)))
            }
        }
    }
    OutlinedTextField(
        value = parcelas,
        onValueChange = onParcelas,
        label = { Text(stringResource(R.string.lancamentos_parcelas)) },
        singleLine = true,
        enabled = enabled,
        isError = invalidas,
        supportingText = dica?.let { { Text(it) } },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        modifier = Modifier.fillMaxWidth(),
    )
}

/**
 * A chave que marca a compra como estornada, com o dia do estorno e o que ele faz nas faturas. Ligada, ela
 * começa em [hoje], ou no dia da compra, se ela é de depois.
 *
 * @param compra a compra como está no formulário, sem o estorno.
 * @param cartao o cartão escolhido, ou `null` se ele não está nos cadastros.
 * @param dia o dia do estorno, ou `null` com a chave desligada.
 */
@Composable
internal fun CampoEstorno(compra: Compra, cartao: Cartao?, hoje: LocalDate, dia: LocalDate?, onDia: (LocalDate?) -> Unit) {
    LinhaDeMarca(stringResource(R.string.compras_estornada), stringResource(R.string.compras_estornada_dica), dia != null) {
        onDia(if (it) maxOf(hoje, compra.data) else null)
    }
    if (dia == null) return
    CampoData(dia, rotulo = stringResource(R.string.compras_estorno_data), onDia = onDia)
    if (cartao == null || dia.isBefore(compra.data)) return
    val credito = Faturas.itens(compra.copy(estornadaEm = dia), cartao).firstOrNull { it.second.situacao == SituacaoDoItem.CREDITO }
    Rotulo(
        if (credito == null) {
            stringResource(R.string.compras_estorno_riscada)
        } else {
            val (mes, item) = credito
            stringResource(
                R.string.compras_estorno_credito,
                Dinheiro.formatar(item.valorCentavos),
                Faturas.vencimento(cartao, mes).format(FORMATO_DATA),
            )
        },
    )
}

/** Uma marca de sim ou não, com a [dica] embaixo do nome dela. */
@Composable
internal fun LinhaDeMarca(rotulo: String, dica: String, marcada: Boolean, onMarcar: (Boolean) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(value = marcada, role = Role.Switch, onValueChange = onMarcar)
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(rotulo)
            Rotulo(dica)
        }
        Switch(checked = marcada, onCheckedChange = null)
    }
}

@Composable
internal fun mensagemCompra(erro: ErroCompra): String = when (erro) {
    ErroCompra.DESCRICAO_VAZIA -> stringResource(R.string.lancamentos_erro_descricao_vazia)
    ErroCompra.DESCRICAO_LONGA -> stringResource(R.string.lancamentos_erro_descricao_longa, ValidacaoLancamento.DESCRICAO_MAX)
    ErroCompra.VALOR_INVALIDO -> stringResource(R.string.lancamentos_erro_valor)
    ErroCompra.PARCELAS_INVALIDAS -> stringResource(R.string.compras_erro_parcelas, ValidacaoCompra.PARCELAS_MAX)
    ErroCompra.CARTAO_INVALIDO -> stringResource(R.string.compras_erro_cartao)
    ErroCompra.FINAL_INVALIDO -> stringResource(R.string.compras_erro_final)
    ErroCompra.CATEGORIA_INVALIDA -> stringResource(R.string.lancamentos_erro_categoria)
    ErroCompra.ORIGEM_INVALIDA -> stringResource(R.string.compras_erro_origem)
    ErroCompra.ESTORNO_ANTES_DA_COMPRA -> stringResource(R.string.compras_erro_estorno)
    ErroCompra.REALIZADA_FUTURA -> stringResource(R.string.lancamentos_erro_realizado_futuro)
    ErroCompra.PREVISTA_ESTORNADA -> stringResource(R.string.compras_erro_prevista_estornada)
    ErroCompra.INDISPONIVEL -> stringResource(R.string.compras_erro_indisponivel)
}

/** O nome da compra, com a parcela, ou do estorno dela. O que o casal deu ao lugar, em [nomes], vale mais. */
@Composable
internal fun nomeDoItemDaFatura(item: ItemDaFatura, nomes: NomesDosLugares): String {
    val compra = item.compra
    val nome = nomes.dado(compra) ?: compra.descricao
    return when {
        item.situacao == SituacaoDoItem.CREDITO -> stringResource(R.string.faturas_estorno, nome)
        compra.parcelas > 1 -> stringResource(R.string.faturas_parcela, nome, item.parcela, compra.parcelas)
        else -> nome
    }
}
