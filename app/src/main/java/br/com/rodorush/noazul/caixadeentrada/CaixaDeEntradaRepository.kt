package br.com.rodorush.noazul.caixadeentrada

import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.lancamento.Lancamento
import kotlinx.coroutines.flow.Flow

/**
 * As capturas pendentes da casa e o que o casal faz com elas na caixa de entrada. Nenhuma escrita espera
 * o servidor: sem rede, ela fica no cache e já aparece na lista.
 */
interface CaixaDeEntradaRepository {

    /** As capturas pendentes da casa [hid], a mais nova primeiro. Emite de novo a cada mudança. */
    fun pendentes(hid: String): Flow<List<Pendente>>

    /**
     * Grava [lancamento] com o id [Pendente.idDoLancamento] e marca a [captura] como lançada, apontando
     * para ele, num lote só: os dois sobem juntos ou nenhum sobe.
     *
     * @param aoFalhar chamado se o servidor recusar o lote. A captura então volta à caixa.
     */
    fun lancar(hid: String, captura: Pendente, lancamento: Lancamento, aoFalhar: () -> Unit)

    /** Como [lancar], para a compra no cartão. */
    fun lancarCompra(hid: String, captura: Pendente, compra: Compra, aoFalhar: () -> Unit)

    /**
     * Descarta a [captura]: ela vira ignorada, com o motivo `descartada`, e o TTL do Firestore a apaga em
     * [Pendente.VIDA_DA_DESCARTADA] depois do aviso.
     */
    fun descartar(hid: String, captura: Pendente, aoFalhar: () -> Unit)

    /**
     * Desfaz o descarte da [captura], que volta à caixa com o status e o motivo que ela tem. A Cloud
     * Function não a lê de novo.
     */
    fun devolver(hid: String, captura: Pendente, aoFalhar: () -> Unit)

    /**
     * Volta a captura [id], semCadastro, a `nova`, e a Cloud Function a lê de novo. É para depois de o
     * casal cadastrar o que faltava.
     */
    fun lerDeNovo(hid: String, id: String, aoFalhar: () -> Unit)
}
