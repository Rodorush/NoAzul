package br.com.rodorush.noazul.ui.patrimonio

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.fluxo.ContaNaConferencia
import br.com.rodorush.noazul.fluxo.Patrimonio
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.ui.comum.DialogoConferenciaDaConta
import br.com.rodorush.noazul.ui.comum.FORMATO_DIA
import br.com.rodorush.noazul.ui.comum.Mensagem
import br.com.rodorush.noazul.ui.theme.corDoSaldo
import org.koin.compose.viewmodel.koinViewModel

/** A tela de patrimônio ligada ao [PatrimonioViewModel]. */
@Composable
fun PatrimonioRota(onVoltar: () -> Unit, viewModel: PatrimonioViewModel = koinViewModel()) {
    val estado by viewModel.estado.collectAsStateWithLifecycle()
    val falhaAoConferir by viewModel.falhaAoConferir.collectAsStateWithLifecycle()
    PatrimonioScreen(
        estado = estado,
        falhaAoConferir = falhaAoConferir,
        onVoltar = onVoltar,
        onConferir = { conta, saldo -> viewModel.conferir(conta, saldo) },
        onTentarDeNovo = viewModel::tentarDeNovo,
        onFalhaVista = viewModel::falhaVista,
    )
}

/**
 * O saldo de hoje de todas as contas da casa, as correntes e os investimentos, com o que está no fluxo de caixa e o que
 * está fora dele. A conta de fora se confere aqui, e a do fluxo, no fluxo de caixa.
 *
 * @param onConferir grava o saldo no banco da conta do id, fora do fluxo de caixa, em centavos, com sinal.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PatrimonioScreen(
    estado: EstadoPatrimonio,
    falhaAoConferir: Boolean,
    onVoltar: () -> Unit,
    onConferir: (String, Long) -> Unit,
    onTentarDeNovo: () -> Unit,
    onFalhaVista: () -> Unit,
) {
    var conferindo by rememberSaveable { mutableStateOf<String?>(null) }
    val snackbar = remember { SnackbarHostState() }
    val textoDaFalha = stringResource(R.string.lancamentos_falha_ao_conferir)
    LaunchedEffect(falhaAoConferir) {
        if (falhaAoConferir) {
            snackbar.showSnackbar(textoDaFalha)
            onFalhaVista()
        }
    }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.patrimonio_titulo)) },
                navigationIcon = {
                    IconButton(onClick = onVoltar) {
                        Icon(painterResource(R.drawable.ic_voltar), stringResource(R.string.cadastros_voltar))
                    }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { margens ->
        Box(Modifier.fillMaxSize().padding(margens), contentAlignment = Alignment.Center) {
            when (estado) {
                EstadoPatrimonio.Carregando -> CircularProgressIndicator()
                EstadoPatrimonio.SemCasa -> Mensagem(stringResource(R.string.cadastros_sem_casa), onTentarDeNovo)
                EstadoPatrimonio.Erro -> Mensagem(stringResource(R.string.patrimonio_erro), onTentarDeNovo)
                is EstadoPatrimonio.Pronto -> Contas(estado.patrimonio, estado.nomes, onConferir = { conferindo = it })
            }
        }
    }

    // A conta que entrou no fluxo de caixa se confere lá, e o diálogo some.
    val pronto = estado as? EstadoPatrimonio.Pronto ?: return
    val conta = pronto.patrimonio.contas.firstOrNull { it.conta.id == conferindo && !it.conta.fluxoDeCaixa } ?: return
    DialogoConferenciaDaConta(
        conta,
        pronto.nomes.getValue(conta.conta.id),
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

@Composable
private fun Contas(patrimonio: Patrimonio, nomes: Map<String, String>, onConferir: (String) -> Unit) {
    val temDeFora = patrimonio.contas.any { !it.conta.fluxoDeCaixa }
    val (correntes, investimentos) = patrimonio.contas.partition { it.conta.tipo == TipoConta.CAIXA }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
        item { Resumo(patrimonio, temDeFora) }
        if (patrimonio.contas.isEmpty()) item { Dica(stringResource(R.string.cadastros_vazio_contas)) }
        grupo(R.string.patrimonio_correntes, correntes, nomes, onConferir)
        grupo(R.string.patrimonio_investimentos, investimentos, nomes, onConferir)
        if (patrimonio.semConta != 0L) {
            item {
                HorizontalDivider()
                ListItem(
                    headlineContent = { Text(stringResource(R.string.patrimonio_sem_conta)) },
                    supportingContent = { Text(stringResource(R.string.patrimonio_sem_conta_detalhe)) },
                    trailingContent = { Saldo(patrimonio.semConta) },
                )
            }
        }
        if (temDeFora) item { Dica(stringResource(R.string.patrimonio_dica)) }
    }
}

/** O total, com o que está no fluxo de caixa e fora dele, e quantas contas ficaram fora da soma. */
@Composable
private fun Resumo(patrimonio: Patrimonio, temDeFora: Boolean) {
    Card(Modifier.fillMaxWidth().padding(16.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            val total = patrimonio.total
            if (total == null) {
                Text(stringResource(R.string.conferencia_nenhuma), style = MaterialTheme.typography.titleMedium)
            } else {
                LinhaDoResumo(stringResource(R.string.patrimonio_total), total, MaterialTheme.typography.titleLarge)
            }
            if (temDeFora) {
                LinhaDoResumo(stringResource(R.string.patrimonio_no_fluxo), patrimonio.noFluxo)
                LinhaDoResumo(stringResource(R.string.patrimonio_fora_do_fluxo), patrimonio.foraDoFluxo)
            }
            val semConferencia = patrimonio.semConferencia
            if (semConferencia > 0) {
                Spacer(Modifier.height(4.dp))
                Text(
                    pluralStringResource(R.plurals.patrimonio_sem_conferencia, semConferencia, semConferencia),
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

@Composable
private fun LinhaDoResumo(rotulo: String, centavos: Long?, estilo: TextStyle = MaterialTheme.typography.bodyLarge) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(rotulo, Modifier.weight(1f), style = estilo)
        Saldo(centavos, estilo)
    }
}

/** As [contas] de um tipo, com a soma delas no título. Sem nenhuma, nada aparece. */
private fun LazyListScope.grupo(
    titulo: Int,
    contas: List<ContaNaConferencia>,
    nomes: Map<String, String>,
    onConferir: (String) -> Unit,
) {
    if (contas.isEmpty()) return
    item {
        Box(Modifier.padding(start = 16.dp, top = 16.dp, end = 16.dp, bottom = 4.dp)) {
            LinhaDoResumo(stringResource(titulo), Patrimonio.somaDe(contas), MaterialTheme.typography.titleMedium)
        }
    }
    items(contas, key = { it.conta.id }) { naConferencia ->
        val conta = naConferencia.conta
        ListItem(
            headlineContent = { Text(nomes.getValue(conta.id)) },
            supportingContent = { Text(detalhe(naConferencia)) },
            trailingContent = { Saldo(naConferencia.esperadoNoBanco) },
            modifier = if (conta.fluxoDeCaixa) Modifier else Modifier.clickable { onConferir(conta.id) },
        )
    }
}

/** "no fluxo de caixa · conferida em 05/12", embaixo do nome da conta. */
@Composable
private fun detalhe(conta: ContaNaConferencia): String = listOfNotNull(
    stringResource(R.string.patrimonio_conta_no_fluxo).takeIf { conta.conta.fluxoDeCaixa },
    stringResource(R.string.patrimonio_conta_arquivada).takeIf { conta.conta.arquivada },
    conta.conferidaEm?.let { stringResource(R.string.patrimonio_conferida_em, it.format(FORMATO_DIA)) }
        ?: stringResource(R.string.patrimonio_conta_sem_conferencia),
).joinToString(" · ")

/** Um saldo real, na cor dele, ou um traço com `null`. */
@Composable
private fun Saldo(centavos: Long?, estilo: TextStyle = MaterialTheme.typography.bodyLarge) {
    Text(centavos?.let(Dinheiro::formatar) ?: "—", color = corDoSaldo(centavos ?: 0L, projecao = false), style = estilo, maxLines = 1)
}

@Composable
private fun Dica(texto: String) {
    Text(
        texto,
        Modifier.padding(16.dp),
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}
