package br.com.rodorush.noazul.fluxo

import kotlinx.coroutines.flow.Flow

/** As âncoras do caixa todo da casa, uma por dia. */
interface AncoraRepository {

    /** A âncora mais recente da casa [hid], ou `null` antes da primeira. Emite de novo a cada mudança. */
    fun ultima(hid: String): Flow<Ancora?>

    /**
     * Grava [ancora], do caixa todo, na casa [hid]. A âncora do mesmo dia é trocada. Não espera o
     * servidor: sem rede, a gravação fica no cache e já aparece.
     *
     * @param aoFalhar chamado se o servidor recusar a gravação.
     */
    fun gravar(hid: String, ancora: Ancora, aoFalhar: () -> Unit)
}
