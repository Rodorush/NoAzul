package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import kotlinx.coroutines.flow.Flow

/** As compras no cartão da casa. */
interface CompraRepository {

    /** As compras da casa [hid], de qualquer data. Emite de novo a cada mudança. */
    fun todas(hid: String): Flow<List<Compra>>

    /**
     * Grava [compra] na casa [hid], criando um documento novo se o id estiver vazio. A do push vai com
     * merge, que troca só a categoria, o estorno e a marca da média da que existe e recria a apagada. Não espera o
     * servidor: sem rede, a gravação fica no cache e já aparece na fatura.
     *
     * @param manterEstorno o casal não mexeu no estorno da compra que já existe, e fica o que está no servidor. O
     * aviso do banco pode tê-lo marcado agora mesmo, e nada o marcaria de novo.
     * @param aoFalhar chamado se o servidor recusar a gravação. A fatura então volta ao que era.
     */
    fun salvar(hid: String, compra: Compra, manterEstorno: Boolean = false, aoFalhar: () -> Unit)

    /**
     * Apaga a compra [id] da casa [hid]. As regras só deixam apagar a manual e a do push.
     *
     * @param aoFalhar chamado se o servidor recusar. A compra então volta à fatura.
     */
    fun apagar(hid: String, id: String, aoFalhar: () -> Unit)

    /**
     * Confirma a compra [prevista] com a compra [doBanco], que veio do aviso, na casa [hid]: a do banco fica, com o que o
     * casal tinha dito na prevista ([comPrevista]), e a prevista sai. Precisa do servidor, que grava as duas coisas ou
     * nenhuma.
     *
     * @param aoTerminar chamado com `null` quando ela está confirmada, ou com a falha, e aí nada foi gravado.
     */
    fun confirmarPrevista(hid: String, prevista: Compra, doBanco: Compra, aoTerminar: (FalhaNoPrevisto?) -> Unit)

    /**
     * Desfaz a confirmação: a [prevista] volta à fatura, e a compra [doBanco] volta a ser como era. A do aviso que foi
     * apagada nesse meio não volta.
     *
     * @param aoFalhar chamado se o servidor não gravar.
     */
    fun desfazerPrevista(hid: String, prevista: Compra, doBanco: Compra, aoFalhar: () -> Unit)
}
