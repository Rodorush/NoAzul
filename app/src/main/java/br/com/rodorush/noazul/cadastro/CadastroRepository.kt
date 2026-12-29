package br.com.rodorush.noazul.cadastro

import kotlinx.coroutines.flow.Flow

/** Os cadastros da casa: pessoas, contas, cartões e categorias. */
interface CadastroRepository {

    /** As pessoas da casa [hid], arquivadas incluídas. Emite de novo a cada mudança. */
    fun pessoas(hid: String): Flow<List<Pessoa>>

    fun contas(hid: String): Flow<List<Conta>>

    fun cartoes(hid: String): Flow<List<Cartao>>

    fun categorias(hid: String): Flow<List<Categoria>>

    /**
     * Grava [cadastro] na casa [hid], criando um documento novo se o id estiver vazio. Não espera o
     * servidor: sem rede, a gravação fica no cache e já aparece nas listas.
     *
     * @param aoFalhar chamado se o servidor recusar a gravação. A lista então volta ao que era.
     * @return o id do documento, que no cadastro novo nasce aqui.
     */
    fun salvar(hid: String, cadastro: Cadastro, aoFalhar: () -> Unit): String
}
