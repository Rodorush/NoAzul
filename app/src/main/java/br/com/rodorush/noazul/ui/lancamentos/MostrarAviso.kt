package br.com.rodorush.noazul.ui.lancamentos

import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.res.stringResource
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.ui.comum.LocalToqueDuplo

/** Mostra o [aviso] na barra de baixo, com o Desfazer no que apagou alguma coisa e na baixa. */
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
        is AvisoLancamentos.NaoConfirmado -> when (aviso.falha) {
            FalhaNoPrevisto.SEM_CONEXAO -> stringResource(R.string.confirmar_sem_conexao)
            FalhaNoPrevisto.MUDOU -> stringResource(R.string.confirmar_mudou)
            FalhaNoPrevisto.RECUSADA -> stringResource(R.string.lancamentos_falha_ao_salvar)
        }
        is AvisoLancamentos.NaoGravado -> mensagem(aviso.erro)
        null -> null
    }
    val desfazer = stringResource(R.string.lancamentos_desfazer)
    LaunchedEffect(aviso) {
        if (texto == null) return@LaunchedEffect
        val desfazivel = aviso is AvisoLancamentos.Apagado || aviso is AvisoLancamentos.CompraApagada ||
            aviso is AvisoLancamentos.VoltouAsCompras || aviso is AvisoLancamentos.BaixaDada
        val resultado = if (desfazivel) {
            barra.showSnackbar(texto, actionLabel = desfazer, duration = SnackbarDuration.Long)
        } else {
            barra.showSnackbar(texto)
        }
        if (resultado == SnackbarResult.ActionPerformed) {
            toque.mudou()
            onDesfazer()
        }
        onAvisoVisto()
    }
}
