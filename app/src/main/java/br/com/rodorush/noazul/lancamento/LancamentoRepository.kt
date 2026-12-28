package br.com.rodorush.noazul.lancamento

import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.flow.Flow

/** Os lançamentos da casa. */
interface LancamentoRepository {

    /** Os lançamentos da casa [hid] com data em [mes], em ordem de data. Emite de novo a cada mudança. */
    fun doMes(hid: String, mes: YearMonth): Flow<List<Lancamento>>

    /** Os lançamentos da casa [hid] com data depois de [data], em ordem de data. Emite de novo a cada mudança. */
    fun depoisDe(hid: String, data: LocalDate): Flow<List<Lancamento>>

    /**
     * Os lançamentos previstos da casa [hid], de qualquer data, em ordem de data. O saldo projetado
     * conta o previsto atrasado, mesmo o de antes da âncora. Emite de novo a cada mudança.
     */
    fun previstos(hid: String): Flow<List<Lancamento>>

    /**
     * Todos os lançamentos da casa [hid], em ordem de data, para os relatórios. Emite de novo a cada mudança.
     */
    fun todos(hid: String): Flow<List<Lancamento>>

    /**
     * As faturas de cartão gravadas na casa [hid], de qualquer data: as que o casal pagou ou corrigiu
     * com o valor do banco. Ficam de fora a fatura importada, sem cartão, e a que ainda é só a soma das
     * compras, que não é gravada. Emite de novo a cada mudança.
     */
    fun faturas(hid: String): Flow<List<Lancamento>>

    /**
     * Os lançamentos da casa [hid] que têm categoria, de qualquer data e sem ordem certa: é com eles que o
     * app aprende a categoria de cada lugar. Emite de novo a cada mudança.
     */
    fun comCategoria(hid: String): Flow<List<Lancamento>>

    /**
     * Grava [lancamento] na casa [hid], criando um documento novo se o id estiver vazio. Do
     * importado grava só a categoria. O do push vai com merge, que troca só a categoria do que existe
     * e recria o apagado. Não espera o servidor: sem rede, a gravação fica no cache e já aparece na
     * lista.
     *
     * @param aoFalhar chamado se o servidor recusar a gravação. A lista então volta ao que era.
     */
    fun salvar(hid: String, lancamento: Lancamento, aoFalhar: () -> Unit)

    /**
     * Apaga o lançamento [id] da casa [hid]. As regras só deixam apagar o manual e o do push.
     *
     * @param aoFalhar chamado se o servidor recusar. O lançamento então volta à lista.
     */
    fun apagar(hid: String, id: String, aoFalhar: () -> Unit)

    /**
     * Grava inteiros os lançamentos [gravar] da casa [hid], que já têm id, e apaga os de id [apagar], tudo ou nada.
     * Serve à baixa do previsto e ao desfazer dela. Não espera o servidor, como [salvar].
     *
     * @param aoFalhar chamado se o servidor recusar. A lista então volta ao que era.
     */
    fun trocar(hid: String, gravar: List<Lancamento>, apagar: List<String>, aoFalhar: () -> Unit)
}
