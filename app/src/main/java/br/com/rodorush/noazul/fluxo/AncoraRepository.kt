package br.com.rodorush.noazul.fluxo

import kotlinx.coroutines.flow.Flow

/** As âncoras da casa: uma por conta por dia, e a do caixa todo. */
interface AncoraRepository {

    /** Todas as âncoras da casa [hid], de qualquer data e conta. Emite de novo a cada mudança. */
    fun todas(hid: String): Flow<List<Ancora>>

    /**
     * Grava as [ancoras] de uma conferência na casa [hid], num lote só: o servidor aceita todas ou
     * nenhuma. A âncora da mesma conta no mesmo dia é trocada. Não espera o servidor: sem rede, a
     * gravação fica no cache e já aparece.
     *
     * @param aoFalhar chamado se o servidor recusar a gravação.
     */
    fun gravar(hid: String, ancoras: List<Ancora>, aoFalhar: () -> Unit)
}
