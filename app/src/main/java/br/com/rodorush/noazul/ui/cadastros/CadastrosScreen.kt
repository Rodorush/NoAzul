package br.com.rodorush.noazul.ui.cadastros

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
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
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Banco
import br.com.rodorush.noazul.cadastro.Cadastro
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.ErroCadastro
import br.com.rodorush.noazul.cadastro.Pessoa
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.cadastro.ValidacaoCadastro
import br.com.rodorush.noazul.cadastro.categoriasNaOrdem
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.fluxo.ContaNaConferencia
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.ui.comum.AcimaDoTeclado
import br.com.rodorush.noazul.ui.comum.CorpoDoFormulario
import br.com.rodorush.noazul.ui.comum.DialogoConferenciaDaConta
import br.com.rodorush.noazul.ui.comum.Mensagem
import br.com.rodorush.noazul.ui.comum.Rotulo
import br.com.rodorush.noazul.ui.comum.Seletor
import br.com.rodorush.noazul.ui.comum.ignorarToqueNoQueMudou
import br.com.rodorush.noazul.ui.theme.NoAzulTheme
import org.koin.compose.viewmodel.koinViewModel

enum class AbaCadastros(@param:StringRes val rotulo: Int) {
    PESSOAS(R.string.cadastros_aba_pessoas),
    CONTAS(R.string.cadastros_aba_contas),
    CARTOES(R.string.cadastros_aba_cartoes),
    CATEGORIAS(R.string.cadastros_aba_categorias),
}

/** A tela de cadastros ligada ao [CadastrosViewModel]. */
@Composable
fun CadastrosRota(onVoltar: () -> Unit, viewModel: CadastrosViewModel = koinViewModel()) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val aviso by viewModel.aviso.collectAsStateWithLifecycle()
    CadastrosScreen(
        estado = estado,
        aviso = aviso,
        onVoltar = onVoltar,
        onSalvar = viewModel::salvar,
        onConferir = { conta, saldo -> viewModel.conferir(conta, saldo) },
        onTentarDeNovo = viewModel::tentarDeNovo,
        onAvisoVisto = viewModel::avisoVisto,
    )
}

/**
 * Pessoas, contas, cartões e categorias da casa, uma aba para cada, com o formulário de criar,
 * editar e arquivar.
 *
 * @param onSalvar grava o cadastro e devolve o erro que impediu a gravação, ou `null`.
 * @param onConferir grava o saldo no banco da conta do id, fora do fluxo de caixa, em centavos, com sinal.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CadastrosScreen(
    estado: EstadoCadastros,
    aviso: AvisoCadastros?,
    onVoltar: () -> Unit,
    onSalvar: (Cadastro) -> ErroCadastro?,
    onConferir: (String, Long) -> Unit,
    onTentarDeNovo: () -> Unit,
    onAvisoVisto: () -> Unit,
) {
    var aba by rememberSaveable { mutableStateOf(AbaCadastros.PESSOAS) }
    // Id do cadastro aberto no formulário: vazio num cadastro novo, null sem formulário.
    var editando by rememberSaveable { mutableStateOf<String?>(null) }
    // Id da conta fora do fluxo de caixa que se confere, por cima do formulário dela.
    var conferindo by rememberSaveable { mutableStateOf<String?>(null) }
    var mostrarArquivados by rememberSaveable { mutableStateOf(false) }
    val snackbar = remember { SnackbarHostState() }
    val textoAviso = when (aviso) {
        AvisoCadastros.FALHA_AO_SALVAR -> stringResource(R.string.cadastros_falha_ao_salvar)
        AvisoCadastros.FALHA_AO_CONFERIR -> stringResource(R.string.lancamentos_falha_ao_conferir)
        null -> null
    }
    LaunchedEffect(aviso) {
        if (textoAviso != null) {
            snackbar.showSnackbar(textoAviso)
            onAvisoVisto()
        }
    }
    val cadastros = (estado as? EstadoCadastros.Pronto)?.cadastros

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.cadastros_titulo)) },
                navigationIcon = {
                    IconButton(onClick = onVoltar) {
                        Icon(painterResource(R.drawable.ic_voltar), stringResource(R.string.cadastros_voltar))
                    }
                },
            )
        },
        floatingActionButton = {
            if (cadastros != null && faltaParaAdicionar(aba, cadastros) == null) {
                FloatingActionButton(onClick = { editando = "" }) {
                    Icon(painterResource(R.drawable.ic_adicionar), stringResource(R.string.cadastros_adicionar))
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
                EstadoCadastros.Carregando -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
                EstadoCadastros.SemCasa -> Mensagem(stringResource(R.string.cadastros_sem_casa), onTentarDeNovo)
                EstadoCadastros.Erro -> Mensagem(stringResource(R.string.cadastros_erro), onTentarDeNovo)
                is EstadoCadastros.Pronto -> {
                    PrimaryTabRow(selectedTabIndex = aba.ordinal) {
                        AbaCadastros.entries.forEach { item ->
                            Tab(
                                selected = item == aba,
                                onClick = { aba = item },
                                text = { Text(stringResource(item.rotulo), maxLines = 1) },
                            )
                        }
                    }
                    ListaCadastros(
                        linhas = linhas(aba, estado, mostrarArquivados),
                        vazio = stringResource(vazio(aba)),
                        falta = faltaParaAdicionar(aba, estado.cadastros)?.let { stringResource(it) },
                        temArquivados = temArquivados(aba, estado.cadastros),
                        mostrarArquivados = mostrarArquivados,
                        onAlternarArquivados = { mostrarArquivados = it },
                        onEditar = { editando = it },
                    )
                }
            }
        }
    }

    val foraDoFluxo = (estado as? EstadoCadastros.Pronto)?.foraDoFluxo.orEmpty()
    val id = editando
    if (cadastros != null && id != null) {
        val fechar = { editando = null }
        when (aba) {
            AbaCadastros.PESSOAS -> ComOriginal(id, cadastros.pessoas) { DialogoPessoa(it, onSalvar, fechar) }
            AbaCadastros.CONTAS -> ComOriginal(id, cadastros.contas) {
                DialogoConta(it, cadastros, foraDoFluxo[id]?.contas?.single(), onSalvar, onConferir = { conferindo = id }, fechar)
            }
            AbaCadastros.CARTOES -> ComOriginal(id, cadastros.cartoes) { DialogoCartao(it, cadastros, onSalvar, fechar) }
            AbaCadastros.CATEGORIAS -> ComOriginal(id, cadastros.categorias) {
                DialogoCategoria(it, cadastros, onSalvar, fechar)
            }
        }
    }

    // A conta que entrou no fluxo de caixa se confere lá, e o diálogo some.
    val conta = conferindo?.let { foraDoFluxo[it] }?.contas?.single()
    if (cadastros != null && conta != null) {
        DialogoConferenciaDaConta(
            conta,
            nomesDasContas(cadastros.contas).getValue(conta.conta.id),
            semConta = emptyList(),
            onAbrir = {},
            onConferir = { saldo ->
                onConferir(conta.conta.id, saldo)
                conferindo = null
            },
            onFechar = { conferindo = null },
            noFluxo = false,
        )
    }
}

/**
 * Mostra o formulário do cadastro [id] da [lista], ou de um novo com o id vazio. O id que não está
 * mais na lista não mostra nada, para não virar um cadastro novo.
 */
@Composable
private fun <T : Cadastro> ComOriginal(id: String, lista: List<T>, formulario: @Composable (T?) -> Unit) {
    if (id.isEmpty()) {
        formulario(null)
    } else {
        lista.firstOrNull { it.id == id }?.let { formulario(it) }
    }
}

/** Linha da lista. A subcategoria e a subconta vêm recuadas, logo abaixo da mãe. */
private data class Linha(
    val id: String,
    val titulo: String,
    val detalhe: String,
    val arquivada: Boolean,
    val sub: Boolean = false,
)

@Composable
private fun linhas(aba: AbaCadastros, pronto: EstadoCadastros.Pronto, mostrarArquivados: Boolean): List<Linha> {
    val c = pronto.cadastros
    val desconhecido = stringResource(R.string.cadastros_desconhecido)
    val nomePessoa = { id: String -> c.pessoas.firstOrNull { it.id == id }?.nome ?: desconhecido }
    val visivel = { item: Cadastro -> mostrarArquivados || !item.arquivada }
    return when (aba) {
        AbaCadastros.PESSOAS -> {
            val entrou = stringResource(R.string.cadastros_pessoa_entrou)
            val naoEntrou = stringResource(R.string.cadastros_pessoa_nao_entrou)
            val semContas = stringResource(R.string.cadastros_pessoa_sem_contas)
            c.pessoas.filter(visivel).map { pessoa ->
                val resumo = resumoDa(pessoa, c)
                // O cartão só aparece quando há; a conta sempre, para "conta" não ser lida como login.
                val partes = listOfNotNull(
                    if (resumo.contas == 0) {
                        semContas
                    } else {
                        pluralStringResource(R.plurals.cadastros_pessoa_contas, resumo.contas, resumo.contas)
                    },
                    resumo.cartoes.takeIf { it > 0 }?.let {
                        pluralStringResource(R.plurals.cadastros_pessoa_cartoes, it, it)
                    },
                    if (resumo.entrouNoApp) entrou else naoEntrou,
                )
                Linha(pessoa.id, pessoa.nome, partes.joinToString(" · "), pessoa.arquivada)
            }
        }
        AbaCadastros.CONTAS -> {
            val caixa = stringResource(R.string.cadastros_tipo_caixa)
            val investimento = stringResource(R.string.cadastros_tipo_investimento)
            val detalhe = stringResource(R.string.cadastros_conta_detalhe)
            val noFluxo = stringResource(R.string.cadastros_conta_no_fluxo)
            val sub = stringResource(R.string.cadastros_conta_sub)
            val saldo = stringResource(R.string.cadastros_conta_saldo)
            val chequeEspecial = stringResource(R.string.cadastros_conta_cheque_especial)
            // A mãe arquivada fica na lista enquanto tiver subconta ativa.
            val comSubconta = c.contas.filter(visivel).mapNotNull { it.mae }.toSet()
            c.contas.filter { visivel(it) || it.id in comSubconta }.map { conta ->
                val tipo = if (conta.tipo == TipoConta.CAIXA) caixa else investimento
                val partes = listOfNotNull(
                    conta.mae?.let { mae -> sub.format(c.contas.firstOrNull { it.id == mae }?.nome ?: desconhecido) },
                    detalhe.format(tipo, nomePessoa(conta.titular)),
                    conta.banco?.nome,
                    noFluxo.takeIf { conta.fluxoDeCaixa },
                    pronto.foraDoFluxo[conta.id]?.contas?.single()?.esperadoNoBanco?.let { saldo.format(Dinheiro.formatar(it)) },
                    conta.chequeEspecialCentavos?.let { chequeEspecial.format(Dinheiro.formatar(it)) },
                )
                Linha(conta.id, conta.nome, partes.joinToString(" · "), conta.arquivada, sub = conta.mae != null)
            }
        }
        AbaCadastros.CARTOES -> {
            val detalhe = stringResource(R.string.cadastros_cartao_detalhe)
            val finais = stringResource(R.string.cadastros_cartao_finais)
            val limite = stringResource(R.string.cadastros_cartao_limite)
            c.cartoes.filter(visivel).map { k ->
                val conta = c.contas.firstOrNull { it.id == k.contaDebito }?.nome ?: desconhecido
                val partes = listOfNotNull(
                    k.banco?.nome,
                    detalhe.format(nomePessoa(k.titular), k.diaFechamento, k.diaVencimento, conta),
                    k.finais.takeIf { it.isNotEmpty() }?.let { finais.format(it.joinToString(", ")) },
                    k.limiteCentavos?.let { limite.format(Dinheiro.formatar(it)) },
                )
                Linha(k.id, k.nome, partes.joinToString(" · "), k.arquivada)
            }
        }
        AbaCadastros.CATEGORIAS -> {
            val primeiroNivel = stringResource(R.string.cadastros_categoria_primeiro_nivel)
            val sub = stringResource(R.string.cadastros_categoria_sub)
            val maes = c.categorias.filter { it.mae == null }
            val filhas = c.categorias.filter { it.mae != null }.groupBy { it.mae }
            buildList {
                maes.forEach { mae ->
                    val dela = filhas[mae.id].orEmpty().filter(visivel)
                    // A categoria arquivada fica na lista enquanto tiver subcategoria ativa.
                    if (visivel(mae) || dela.isNotEmpty()) add(Linha(mae.id, mae.nome, primeiroNivel, mae.arquivada))
                    dela.forEach { add(Linha(it.id, it.nome, sub.format(mae.nome), it.arquivada, sub = true)) }
                }
                // Sem apagar, a mãe não some. Se sumir, a subcategoria continua à vista.
                val idsMaes = maes.map { it.id }.toSet()
                filhas.filterKeys { it !in idsMaes }.values.flatten().filter(visivel).forEach {
                    add(Linha(it.id, it.nome, sub.format(desconhecido), it.arquivada, sub = true))
                }
            }
        }
    }
}

@StringRes
private fun vazio(aba: AbaCadastros): Int = when (aba) {
    AbaCadastros.PESSOAS -> R.string.cadastros_vazio_pessoas
    AbaCadastros.CONTAS -> R.string.cadastros_vazio_contas
    AbaCadastros.CARTOES -> R.string.cadastros_vazio_cartoes
    AbaCadastros.CATEGORIAS -> R.string.cadastros_vazio_categorias
}

/** O cadastro que falta antes de criar um item na [aba], ou `null` se nada falta. */
@StringRes
private fun faltaParaAdicionar(aba: AbaCadastros, c: Cadastros): Int? {
    val semPessoa = c.pessoas.all { it.arquivada }
    val semContaCorrente = c.contas.none { it.tipo == TipoConta.CAIXA && it.fluxoDeCaixa && !it.arquivada }
    return when {
        aba == AbaCadastros.CONTAS && semPessoa -> R.string.cadastros_falta_pessoa
        aba == AbaCadastros.CARTOES && semPessoa -> R.string.cadastros_falta_pessoa
        aba == AbaCadastros.CARTOES && semContaCorrente -> R.string.cadastros_falta_conta_corrente
        else -> null
    }
}

private fun temArquivados(aba: AbaCadastros, c: Cadastros): Boolean = when (aba) {
    AbaCadastros.PESSOAS -> c.pessoas.any { it.arquivada }
    AbaCadastros.CONTAS -> c.contas.any { it.arquivada }
    AbaCadastros.CARTOES -> c.cartoes.any { it.arquivada }
    AbaCadastros.CATEGORIAS -> c.categorias.any { it.arquivada }
}

@Composable
private fun ListaCadastros(
    linhas: List<Linha>,
    vazio: String,
    falta: String?,
    temArquivados: Boolean,
    mostrarArquivados: Boolean,
    onAlternarArquivados: (Boolean) -> Unit,
    onEditar: (String) -> Unit,
) {
    val arquivado = stringResource(R.string.cadastros_arquivado)
    // A margem de baixo deixa o último item livre do botão de adicionar.
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 88.dp)) {
        if (falta != null) {
            item { Aviso(falta) }
        } else if (linhas.isEmpty()) {
            item { Aviso(vazio) }
        }
        if (temArquivados) {
            item {
                Row(
                    Modifier
                        .fillMaxWidth()
                        .toggleable(value = mostrarArquivados, role = Role.Switch, onValueChange = onAlternarArquivados)
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(stringResource(R.string.cadastros_mostrar_arquivados), Modifier.weight(1f))
                    Switch(checked = mostrarArquivados, onCheckedChange = null)
                }
            }
        }
        items(linhas, key = { it.id }) { linha ->
            ListItem(
                headlineContent = { Text(linha.titulo) },
                supportingContent = { Text(if (linha.arquivada) "$arquivado · ${linha.detalhe}" else linha.detalhe) },
                modifier = Modifier
                    .clickable { onEditar(linha.id) }
                    .padding(start = if (linha.sub) 24.dp else 0.dp)
                    .alpha(if (linha.arquivada) 0.6f else 1f),
            )
        }
    }
}

@Composable
private fun Aviso(texto: String) {
    Text(
        texto,
        Modifier.padding(16.dp),
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

/**
 * Moldura comum dos formulários. Arquivar e restaurar gravam só a troca do arquivamento do
 * [original], sem o que foi digitado.
 */
@Composable
private fun DialogoCadastro(
    titulo: String,
    original: Cadastro?,
    podeSalvar: Boolean,
    erro: ErroCadastro?,
    onSalvar: () -> Unit,
    onArquivar: () -> Unit,
    onFechar: () -> Unit,
    campos: @Composable ColumnScope.() -> Unit,
) {
    AlertDialog(
        onDismissRequest = onFechar,
        modifier = Modifier.safeDrawingPadding().ignorarToqueNoQueMudou(),
        properties = AcimaDoTeclado,
        title = { Text(titulo) },
        text = { CorpoDoFormulario(erro?.let { mensagem(it) }, campos = campos) },
        confirmButton = {
            TextButton(onClick = onSalvar, enabled = podeSalvar) { Text(stringResource(R.string.cadastros_salvar)) }
        },
        dismissButton = {
            Row {
                if (original != null) {
                    TextButton(onClick = onArquivar) {
                        Text(stringResource(if (original.arquivada) R.string.cadastros_restaurar else R.string.cadastros_arquivar))
                    }
                }
                TextButton(onClick = onFechar) { Text(stringResource(R.string.cadastros_cancelar)) }
            }
        },
    )
}

/** Grava pelo [onSalvar] e fecha, ou devolve o erro para o formulário mostrar. */
private fun <T : Cadastro> gravar(cadastro: T, onSalvar: (T) -> ErroCadastro?, onFechar: () -> Unit): ErroCadastro? =
    onSalvar(cadastro).also { if (it == null) onFechar() }

@Composable
private fun DialogoPessoa(original: Pessoa?, onSalvar: (Cadastro) -> ErroCadastro?, onFechar: () -> Unit) {
    var nome by rememberSaveable { mutableStateOf(original?.nome.orEmpty()) }
    var nomeCompleto by rememberSaveable { mutableStateOf(original?.nomeCompleto.orEmpty()) }
    var erro by remember { mutableStateOf<ErroCadastro?>(null) }
    DialogoCadastro(
        titulo = original?.nome ?: stringResource(R.string.cadastros_nova_pessoa),
        original = original,
        podeSalvar = ValidacaoCadastro.nome(nome.trim()) == null &&
            nomeCompleto.trim().length <= ValidacaoCadastro.NOME_COMPLETO_MAX,
        erro = erro,
        onSalvar = {
            val pessoa = Pessoa(original?.id.orEmpty(), nome, original?.uid, original?.arquivada ?: false, nomeCompleto)
            erro = gravar(pessoa, onSalvar, onFechar)
        },
        onArquivar = { original?.let { erro = gravar(it.copy(arquivada = !it.arquivada), onSalvar, onFechar) } },
        onFechar = onFechar,
    ) {
        CampoNome(nome) { nome = it }
        CampoNomeCompleto(nomeCompleto) { nomeCompleto = it }
    }
}

/**
 * @param conferencia o saldo da conta [original], se ela está fora do fluxo de caixa. A do fluxo se confere lá.
 * @param onConferir abre a conferência dela por cima do formulário, que fica como está.
 */
@Composable
private fun DialogoConta(
    original: Conta?,
    cadastros: Cadastros,
    conferencia: ContaNaConferencia?,
    onSalvar: (Cadastro) -> ErroCadastro?,
    onConferir: () -> Unit,
    onFechar: () -> Unit,
) {
    val titulares = cadastros.pessoas.filter { !it.arquivada || it.id == original?.titular }
    var nome by rememberSaveable { mutableStateOf(original?.nome.orEmpty()) }
    var tipo by rememberSaveable { mutableStateOf(original?.tipo ?: TipoConta.CAIXA) }
    // Na conta nova, até ser tocada, a marca acompanha o tipo escolhido.
    var fluxo by rememberSaveable { mutableStateOf(original?.fluxoDeCaixa) }
    val noFluxo = fluxo ?: (tipo == TipoConta.CAIXA)
    var titular by rememberSaveable { mutableStateOf(original?.titular ?: titulares.singleOrNull()?.id) }
    // Vazio quando não há banco.
    var banco by rememberSaveable { mutableStateOf(original?.banco?.valor.orEmpty()) }
    // Vazio quando não é subconta.
    var mae by rememberSaveable { mutableStateOf(original?.mae.orEmpty()) }
    var cashback by rememberSaveable { mutableStateOf(original?.recebeCashback ?: false) }
    // Vazio sem cheque especial. A conta nova pode ter o valor digitado antes de virar investimento.
    var chequeEspecial by rememberSaveable { mutableStateOf(original?.chequeEspecialCentavos?.let(Dinheiro::paraEditar).orEmpty()) }
    // A conta nova pode ter escolhido a mãe antes de voltar a conta corrente.
    val maeEscolhida = mae.takeIf { it.isNotEmpty() && tipo == TipoConta.INVESTIMENTO }
    val maes = cadastros.contas.filter { it.tipo == TipoConta.CAIXA && (!it.arquivada || it.id == original?.mae) }
    var erro by remember { mutableStateOf<ErroCadastro?>(null) }
    DialogoCadastro(
        titulo = original?.nome ?: stringResource(R.string.cadastros_nova_conta),
        original = original,
        podeSalvar = ValidacaoCadastro.nome(nome.trim()) == null && titular != null &&
            (tipo != TipoConta.CAIXA || limiteValido(chequeEspecial)),
        erro = erro,
        onSalvar = {
            val conta = Conta(
                id = original?.id.orEmpty(),
                nome = nome,
                tipo = tipo,
                titular = titular.orEmpty(),
                arquivada = original?.arquivada ?: false,
                fluxoDeCaixa = noFluxo,
                banco = Banco.de(banco),
                mae = maeEscolhida,
                recebeCashback = maeEscolhida != null && cashback,
                chequeEspecialCentavos = Dinheiro.centavosDe(chequeEspecial).takeIf { tipo == TipoConta.CAIXA },
            )
            erro = gravar(conta, onSalvar, onFechar)
        },
        onArquivar = { original?.let { erro = gravar(it.copy(arquivada = !it.arquivada), onSalvar, onFechar) } },
        onFechar = onFechar,
    ) {
        CampoNome(nome) { nome = it }
        Column(Modifier.selectableGroup()) {
            Rotulo(stringResource(R.string.cadastros_tipo))
            TipoConta.entries.forEach { opcao ->
                Row(
                    Modifier
                        .fillMaxWidth()
                        .selectable(
                            selected = tipo == opcao,
                            enabled = original == null,
                            role = Role.RadioButton,
                            onClick = { tipo = opcao },
                        )
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    RadioButton(selected = tipo == opcao, onClick = null, enabled = original == null)
                    Text(
                        stringResource(if (opcao == TipoConta.CAIXA) R.string.cadastros_tipo_caixa else R.string.cadastros_tipo_investimento),
                        Modifier.padding(start = 8.dp),
                    )
                }
            }
            if (original != null) Rotulo(stringResource(R.string.cadastros_tipo_fixo))
        }
        if (tipo == TipoConta.INVESTIMENTO && maes.isNotEmpty()) {
            Column {
                Seletor(
                    stringResource(R.string.cadastros_subconta_de),
                    listOf("" to stringResource(R.string.cadastros_subconta_nenhuma)) + maes.map { it.id to it.nome },
                    mae,
                ) { mae = it }
                Rotulo(stringResource(R.string.cadastros_subconta_dica))
            }
        }
        if (maeEscolhida != null) {
            Marca(stringResource(R.string.cadastros_cashback), stringResource(R.string.cadastros_cashback_dica), cashback) { cashback = it }
        }
        Marca(stringResource(R.string.cadastros_fluxo_de_caixa), stringResource(R.string.cadastros_fluxo_de_caixa_dica), noFluxo) {
            fluxo = it
        }
        Seletor(stringResource(R.string.cadastros_titular), titulares.map { it.id to it.nome }, titular) { titular = it }
        SeletorBanco(banco) { banco = it }
        if (tipo == TipoConta.CAIXA) {
            CampoLimite(
                stringResource(R.string.cadastros_cheque_especial),
                stringResource(R.string.cadastros_cheque_especial_dica),
                chequeEspecial,
            ) { chequeEspecial = it }
        }
        if (conferencia != null) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    conferencia.esperadoNoBanco?.let { stringResource(R.string.cadastros_saldo, Dinheiro.formatar(it)) }
                        ?: stringResource(R.string.conferencia_nenhuma_na_conta),
                    Modifier.weight(1f),
                )
                TextButton(onClick = onConferir) { Text(stringResource(R.string.cadastros_conferir_saldo)) }
            }
        }
    }
}

/** Uma marca de sim ou não da conta, com a [dica] do que ela faz. */
@Composable
private fun Marca(rotulo: String, dica: String, valor: Boolean, onValor: (Boolean) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(value = valor, role = Role.Switch, onValueChange = onValor)
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(rotulo)
            Rotulo(dica)
        }
        Switch(checked = valor, onCheckedChange = null)
    }
}

@Composable
private fun DialogoCartao(
    original: Cartao?,
    cadastros: Cadastros,
    onSalvar: (Cadastro) -> ErroCadastro?,
    onFechar: () -> Unit,
) {
    val titulares = cadastros.pessoas.filter { !it.arquivada || it.id == original?.titular }
    val contasCorrentes = cadastros.contas.filter {
        it.tipo == TipoConta.CAIXA && it.fluxoDeCaixa && (!it.arquivada || it.id == original?.contaDebito)
    }
    var nome by rememberSaveable { mutableStateOf(original?.nome.orEmpty()) }
    var titular by rememberSaveable { mutableStateOf(original?.titular ?: titulares.singleOrNull()?.id) }
    var contaDebito by rememberSaveable { mutableStateOf(original?.contaDebito ?: contasCorrentes.singleOrNull()?.id) }
    var fechamento by rememberSaveable { mutableStateOf(original?.diaFechamento?.toString().orEmpty()) }
    var vencimento by rememberSaveable { mutableStateOf(original?.diaVencimento?.toString().orEmpty()) }
    // No cartão novo, até ser tocado, o banco é o da conta de débito. Vazio é sem banco.
    var bancoEscolhido by rememberSaveable { mutableStateOf(original?.let { it.banco?.valor.orEmpty() }) }
    val banco = bancoEscolhido ?: cadastros.contas.firstOrNull { it.id == contaDebito }?.banco?.valor.orEmpty()
    var finais by rememberSaveable { mutableStateOf(original?.finais?.joinToString(", ").orEmpty()) }
    val listaDeFinais = ValidacaoCadastro.finais(finais)
    // Vazio sem limite.
    var limite by rememberSaveable { mutableStateOf(original?.limiteCentavos?.let(Dinheiro::paraEditar).orEmpty()) }
    var erro by remember { mutableStateOf<ErroCadastro?>(null) }
    DialogoCadastro(
        titulo = original?.nome ?: stringResource(R.string.cadastros_novo_cartao),
        original = original,
        podeSalvar = ValidacaoCadastro.nome(nome.trim()) == null && titular != null && contaDebito != null &&
            diaValido(fechamento) && diaValido(vencimento) && listaDeFinais != null && limiteValido(limite),
        erro = erro,
        onSalvar = {
            val cartao = Cartao(
                id = original?.id.orEmpty(),
                nome = nome,
                titular = titular.orEmpty(),
                contaDebito = contaDebito.orEmpty(),
                diaFechamento = fechamento.toIntOrNull() ?: 0,
                diaVencimento = vencimento.toIntOrNull() ?: 0,
                arquivada = original?.arquivada ?: false,
                banco = Banco.de(banco),
                finais = listaDeFinais.orEmpty(),
                limiteCentavos = Dinheiro.centavosDe(limite),
            )
            erro = gravar(cartao, onSalvar, onFechar)
        },
        onArquivar = { original?.let { erro = gravar(it.copy(arquivada = !it.arquivada), onSalvar, onFechar) } },
        onFechar = onFechar,
    ) {
        CampoNome(nome) { nome = it }
        Seletor(stringResource(R.string.cadastros_titular), titulares.map { it.id to it.nome }, titular) { titular = it }
        Seletor(stringResource(R.string.cadastros_conta_debito), contasCorrentes.map { it.id to it.nome }, contaDebito) {
            contaDebito = it
        }
        CampoDia(stringResource(R.string.cadastros_dia_fechamento), fechamento) { fechamento = it }
        CampoDia(stringResource(R.string.cadastros_dia_vencimento), vencimento) { vencimento = it }
        // A fatura de cada compra sai dos dias e do banco de agora do cartão, e não dos que valiam no dia dela.
        val fechaEmDiaUtil = Banco.de(banco)?.fechaEmDiaUtil == true
        val mudaAFatura = original != null && diaValido(fechamento) && diaValido(vencimento) &&
            (
                fechamento.toInt() != original.diaFechamento || vencimento.toInt() != original.diaVencimento ||
                    fechaEmDiaUtil != (original.banco?.fechaEmDiaUtil == true)
                )
        if (mudaAFatura) {
            Text(
                stringResource(R.string.cadastros_fatura_aviso),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.error,
            )
        }
        SeletorBanco(banco, if (fechaEmDiaUtil) R.string.cadastros_banco_dica_dia_util else R.string.cadastros_banco_dica) {
            bancoEscolhido = it
        }
        CampoFinais(finais, invalido = listaDeFinais == null) { finais = it }
        CampoLimite(stringResource(R.string.cadastros_limite), stringResource(R.string.cadastros_limite_dica), limite) { limite = it }
    }
}

/** O banco da conta ou do cartão, com "Nenhum" no id vazio. */
@Composable
private fun SeletorBanco(banco: String, @StringRes dica: Int = R.string.cadastros_banco_dica, onBanco: (String) -> Unit) {
    Column {
        Seletor(
            stringResource(R.string.cadastros_banco),
            listOf("" to stringResource(R.string.cadastros_banco_nenhum)) + Banco.entries.map { it.valor to it.nome },
            banco,
            onEscolher = onBanco,
        )
        Rotulo(stringResource(dica))
    }
}

@Composable
private fun CampoFinais(finais: String, invalido: Boolean, onFinais: (String) -> Unit) {
    OutlinedTextField(
        value = finais,
        onValueChange = { novo -> if (novo.all { it.isDigit() || it == ',' || it == ' ' }) onFinais(novo) },
        label = { Text(stringResource(R.string.cadastros_finais)) },
        placeholder = { Text(stringResource(R.string.cadastros_finais_exemplo)) },
        singleLine = true,
        isError = invalido,
        supportingText = {
            Text(stringResource(if (invalido) R.string.cadastros_erro_finais else R.string.cadastros_finais_dica))
        },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        modifier = Modifier.fillMaxWidth(),
    )
}

/**
 * O cadastro de uma categoria ou de uma subcategoria. O formulário do lançamento abre o mesmo, por cima dele.
 *
 * @param original a categoria como está gravada, ou `null` numa nova.
 * @param onSalvar grava a categoria e devolve o erro que impediu a gravação, ou `null`.
 */
@Composable
internal fun DialogoCategoria(
    original: Categoria?,
    cadastros: Cadastros,
    onSalvar: (Categoria) -> ErroCadastro?,
    onFechar: () -> Unit,
) {
    val maes = categoriasNaOrdem(cadastros.categorias).filter {
        it.mae == null && it.id != original?.id && (!it.arquivada || it.id == original?.mae)
    }
    var nome by rememberSaveable { mutableStateOf(original?.nome.orEmpty()) }
    // Vazio quando é categoria de primeiro nível.
    var mae by rememberSaveable { mutableStateOf(original?.mae.orEmpty()) }
    var erro by remember { mutableStateOf<ErroCadastro?>(null) }
    DialogoCadastro(
        titulo = original?.nome ?: stringResource(R.string.cadastros_nova_categoria),
        original = original,
        podeSalvar = ValidacaoCadastro.nome(nome.trim()) == null,
        erro = erro,
        onSalvar = {
            val categoria = Categoria(original?.id.orEmpty(), nome, mae.ifEmpty { null }, original?.arquivada ?: false)
            erro = gravar(categoria, onSalvar, onFechar)
        },
        onArquivar = { original?.let { erro = gravar(it.copy(arquivada = !it.arquivada), onSalvar, onFechar) } },
        onFechar = onFechar,
    ) {
        CampoNome(nome) { nome = it }
        // A categoria muda de nível quando o casal quiser: o que aponta para ela vai junto.
        val nenhuma = "" to stringResource(R.string.cadastros_mae_nenhuma)
        Seletor(stringResource(R.string.cadastros_mae), listOf(nenhuma) + maes.map { it.id to it.nome }, mae) { mae = it }
    }
}

@Composable
private fun CampoNome(nome: String, onNome: (String) -> Unit) {
    val tamanho = nome.trim().length
    val longo = tamanho > ValidacaoCadastro.NOME_MAX
    OutlinedTextField(
        value = nome,
        onValueChange = onNome,
        label = { Text(stringResource(R.string.cadastros_nome)) },
        singleLine = true,
        isError = longo,
        supportingText = {
            Text(
                if (longo) {
                    stringResource(R.string.cadastros_erro_nome_longo, ValidacaoCadastro.NOME_MAX)
                } else {
                    stringResource(R.string.cadastros_contador, tamanho, ValidacaoCadastro.NOME_MAX)
                },
            )
        },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        modifier = Modifier.fillMaxWidth(),
    )
}

/** O nome da pessoa como o banco o escreve, opcional. */
@Composable
private fun CampoNomeCompleto(nome: String, onNome: (String) -> Unit) {
    val longo = nome.trim().length > ValidacaoCadastro.NOME_COMPLETO_MAX
    OutlinedTextField(
        value = nome,
        onValueChange = onNome,
        label = { Text(stringResource(R.string.cadastros_nome_completo)) },
        singleLine = true,
        isError = longo,
        supportingText = {
            Text(
                if (longo) {
                    stringResource(R.string.cadastros_erro_nome_longo, ValidacaoCadastro.NOME_COMPLETO_MAX)
                } else {
                    stringResource(R.string.cadastros_nome_completo_dica)
                },
            )
        },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
        modifier = Modifier.fillMaxWidth(),
    )
}

/** Se o campo do limite está vazio, que é sem limite, ou tem um valor maior que zero. */
private fun limiteValido(texto: String) = texto.isBlank() || (Dinheiro.centavosDe(texto) ?: 0) > 0

/** Um valor em reais que pode ficar vazio. */
@Composable
private fun CampoLimite(rotulo: String, dica: String, valor: String, onValor: (String) -> Unit) {
    val invalido = !limiteValido(valor)
    OutlinedTextField(
        value = valor,
        onValueChange = onValor,
        label = { Text(rotulo) },
        singleLine = true,
        isError = invalido,
        supportingText = { Text(if (invalido) stringResource(R.string.cadastros_erro_limite) else dica) },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
        modifier = Modifier.fillMaxWidth(),
    )
}

private fun diaValido(texto: String) =
    texto.toIntOrNull()?.let { it in ValidacaoCadastro.DIA_MIN..ValidacaoCadastro.DIA_MAX } ?: false

@Composable
private fun CampoDia(rotulo: String, dia: String, onDia: (String) -> Unit) {
    val invalido = dia.isNotEmpty() && !diaValido(dia)
    OutlinedTextField(
        value = dia,
        onValueChange = { novo -> if (novo.length <= 2 && novo.all(Char::isDigit)) onDia(novo) },
        label = { Text(rotulo) },
        singleLine = true,
        isError = invalido,
        supportingText = if (invalido) {
            { Text(stringResource(R.string.cadastros_erro_dia, ValidacaoCadastro.DIA_MIN, ValidacaoCadastro.DIA_MAX)) }
        } else {
            null
        },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
private fun mensagem(erro: ErroCadastro): String = when (erro) {
    ErroCadastro.NOME_VAZIO -> stringResource(R.string.cadastros_erro_nome_vazio)
    ErroCadastro.NOME_LONGO -> stringResource(R.string.cadastros_erro_nome_longo, ValidacaoCadastro.NOME_MAX)
    ErroCadastro.NOME_COMPLETO_LONGO -> stringResource(R.string.cadastros_erro_nome_longo, ValidacaoCadastro.NOME_COMPLETO_MAX)
    ErroCadastro.TITULAR_INVALIDO -> stringResource(R.string.cadastros_erro_titular)
    ErroCadastro.CONTA_DEBITO_INVALIDA -> stringResource(R.string.cadastros_erro_conta_debito)
    ErroCadastro.CONTA_DEBITA_CARTAO -> stringResource(R.string.cadastros_erro_conta_debita_cartao)
    ErroCadastro.DIA_INVALIDO ->
        stringResource(R.string.cadastros_erro_dia, ValidacaoCadastro.DIA_MIN, ValidacaoCadastro.DIA_MAX)
    ErroCadastro.FINAIS_INVALIDOS -> stringResource(R.string.cadastros_erro_finais_max, ValidacaoCadastro.FINAIS_MAX)
    ErroCadastro.FINAL_REPETIDO -> stringResource(R.string.cadastros_erro_final_repetido)
    ErroCadastro.MAE_INVALIDA -> stringResource(R.string.cadastros_erro_mae)
    ErroCadastro.SUBCONTA_INVALIDA -> stringResource(R.string.cadastros_erro_subconta)
    ErroCadastro.CASHBACK_REPETIDO -> stringResource(R.string.cadastros_erro_cashback)
    ErroCadastro.CHEQUE_ESPECIAL_INVALIDO -> stringResource(R.string.cadastros_erro_cheque_especial)
    ErroCadastro.LIMITE_INVALIDO -> stringResource(R.string.cadastros_erro_limite_do_cartao)
    ErroCadastro.TIPO_IMUTAVEL -> stringResource(R.string.cadastros_erro_tipo)
    ErroCadastro.TEM_SUBCATEGORIA -> stringResource(R.string.cadastros_erro_tem_subcategoria)
    ErroCadastro.NOME_REPETIDO -> stringResource(R.string.cadastros_erro_nome_repetido)
    ErroCadastro.INDISPONIVEL -> stringResource(R.string.cadastros_erro_indisponivel)
}

@Preview(showBackground = true)
@Composable
private fun CadastrosScreenPreview() {
    val cadastros = Cadastros(
        pessoas = listOf(Pessoa("p1", "Fulano", uid = "u1"), Pessoa("p2", "Beltrana")),
        contas = listOf(Conta("c1", "Conta Exemplo", TipoConta.CAIXA, "p1")),
        categorias = listOf(Categoria("t", "Transporte"), Categoria("u", "Uber", mae = "t")),
    )
    NoAzulTheme {
        CadastrosScreen(
            estado = EstadoCadastros.Pronto("casa", cadastros),
            aviso = null,
            onVoltar = {},
            onSalvar = { null },
            onConferir = { _, _ -> },
            onTentarDeNovo = {},
            onAvisoVisto = {},
        )
    }
}
