package br.com.rodorush.noazul.cadastro

import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import kotlinx.coroutines.flow.Flow

/** Os cadastros da casa: pessoas, contas, cartões e categorias, e os nomes que o casal deu aos lugares. */
interface CadastroRepository {

    /** As pessoas da casa [hid], arquivadas incluídas. Emite de novo a cada mudança. */
    fun pessoas(hid: String): Flow<List<Pessoa>>

    fun contas(hid: String): Flow<List<Conta>>

    fun cartoes(hid: String): Flow<List<Cartao>>

    fun categorias(hid: String): Flow<List<Categoria>>

    /** Os nomes dados aos lugares. A leitura que falha dá nenhum, e a tela mostra o texto do banco. */
    fun nomesDosLugares(hid: String): Flow<NomesDosLugares>

    /**
     * Grava [cadastro] na casa [hid], criando um documento novo se o id estiver vazio. Não espera o
     * servidor: sem rede, a gravação fica no cache e já aparece nas listas.
     *
     * @param aoFalhar chamado se o servidor recusar a gravação. A lista então volta ao que era.
     * @return o id do documento, que no cadastro novo nasce aqui.
     */
    fun salvar(hid: String, cadastro: Cadastro, aoFalhar: () -> Unit): String

    /** Dá, troca ou tira o nome de um lugar na casa [hid], como diz a [mudanca]. Como o [salvar], não espera o servidor. */
    fun darNome(hid: String, mudanca: MudancaDeNome, aoFalhar: () -> Unit)
}
