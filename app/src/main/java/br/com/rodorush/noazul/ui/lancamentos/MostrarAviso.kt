package br.com.rodorush.noazul.ui.lancamentos

import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.res.stringResource
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.fatura.OndeCaiu
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.ui.comum.LocalToqueDuplo
import java.time.format.DateTimeFormatter
import java.util.Locale

private val FORMATO_DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.forLanguageTag("pt-BR"))

/** Mostra o [aviso] na barra de baixo, com o Desfazer no que apagou alguma coisa, na baixa e na prevista confirmada. */
@Composable
internal fun MostrarAviso(aviso: AvisoLancamentos?, barra: SnackbarHostState, onDesfazer: () -> Unit, onAvisoVisto: () -> Unit) {
    val toque = LocalToqueDuplo.current
    val texto = when (aviso) {
        AvisoLancamentos.FalhaAoSalvar -> stringResource(R.string.lancamentos_falha_ao_salvar)
        AvisoLancamentos.FalhaAoApagar -> stringResource(R.string.lancamentos_falha_ao_apagar)
        AvisoLancamentos.FalhaAoConferir -> stringResource(R.string.lancamentos_falha_ao_conferir)
        AvisoLancamentos.FalhaAoCadastrar -> stringResource(R.string.cadastros_falha_ao_salvar)
        is AvisoLancamentos.Apagado -> stringResource(R.string.lancamentos_apagado)
        is AvisoLancamentos.CompraApagada -> stringResource(R.string.lancamentos_compra_apagada)
        is AvisoLancamentos.VoltouAsCompras -> stringResource(R.string.faturas_voltou_as_compras)
        is AvisoLancamentos.BaixaDada -> stringResource(R.string.baixa_dada, aviso.previsto.descricao)
        is AvisoLancamentos.BaixaNaoDada -> when (aviso.falha) {
            FalhaNoPrevisto.SEM_CONEXAO -> stringResource(R.string.baixa_sem_conexao)
            FalhaNoPrevisto.MUDOU -> stringResource(R.string.baixa_mudou)
            FalhaNoPrevisto.RECUSADA -> stringResource(R.string.lancamentos_falha_ao_salvar)
        }
        is AvisoLancamentos.PrevistoNaoSalvo -> mensagemDoPrevisto(aviso.falha)
        is AvisoLancamentos.NaoConfirmado -> when (aviso.falha) {
            FalhaNoPrevisto.SEM_CONEXAO -> stringResource(R.string.confirmar_sem_conexao)
            FalhaNoPrevisto.MUDOU -> stringResource(R.string.confirmar_mudou)
            FalhaNoPrevisto.RECUSADA -> stringResource(R.string.lancamentos_falha_ao_salvar)
        }
        is AvisoLancamentos.NaoGravado -> mensagem(aviso.erro)
        is AvisoLancamentos.CompraEmOutraFatura -> textoDe(aviso.ondeCaiu)
        is AvisoLancamentos.PrevistaConfirmada -> stringResource(R.string.prevista_confirmada, aviso.prevista.descricao)
        is AvisoLancamentos.PrevistaNaoConfirmada -> when (aviso.falha) {
            FalhaNoPrevisto.SEM_CONEXAO -> stringResource(R.string.prevista_sem_conexao)
            FalhaNoPrevisto.MUDOU -> stringResource(R.string.prevista_mudou)
            FalhaNoPrevisto.RECUSADA -> stringResource(R.string.lancamentos_falha_ao_salvar)
        }
        null -> null
    }
    val desfazer = stringResource(R.string.lancamentos_desfazer)
    LaunchedEffect(aviso) {
        if (texto == null) return@LaunchedEffect
        val desfazivel = aviso is AvisoLancamentos.Apagado || aviso is AvisoLancamentos.CompraApagada ||
            aviso is AvisoLancamentos.VoltouAsCompras || aviso is AvisoLancamentos.BaixaDada ||
            aviso is AvisoLancamentos.PrevistaConfirmada
        val resultado = when {
            desfazivel -> barra.showSnackbar(texto, actionLabel = desfazer, duration = SnackbarDuration.Long)
            // O único que traz uma notícia, e não uma falha: tem mais o que ler.
            aviso is AvisoLancamentos.CompraEmOutraFatura -> barra.showSnackbar(texto, duration = SnackbarDuration.Long)
            else -> barra.showSnackbar(texto)
        }
        if (resultado == SnackbarResult.ActionPerformed) {
            toque.mudou()
            onDesfazer()
        }
        onAvisoVisto()
    }
}

/** "A compra está na fatura Azul que vence em 10/02/2027.", com o que ela é. */
@Composable
internal fun textoDe(ondeCaiu: OndeCaiu): String {
    val texto = when {
        ondeCaiu.parcelada -> R.string.compras_primeira_parcela_na_fatura
        ondeCaiu.prevista -> R.string.compras_prevista_na_fatura
        else -> R.string.compras_na_fatura
    }
    return stringResource(texto, ondeCaiu.cartao, ondeCaiu.vencimento.format(FORMATO_DATA))
}
