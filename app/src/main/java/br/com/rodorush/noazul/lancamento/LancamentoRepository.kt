package br.com.rodorush.noazul.lancamento

import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.flow.Flow

/** Por que a baixa no previsto não foi dada, ou por que o valor dele não foi confirmado. */
enum class FalhaNoPrevisto {
    /** Sem rede: as duas precisam do servidor. */
    SEM_CONEXAO,

    /** O previsto já foi pago, apagado ou, ao confirmar, está com outro valor. Na baixa, o lançamento do aviso já saiu. */
    MUDOU,

    /** O servidor recusou a gravação. */
    RECUSADA,
}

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
     * Todos os lançamentos da casa [hid], em ordem de data, para os relatórios e a caixa de entrada. Emite de novo a cada mudança.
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
     * As receitas da casa [hid], previstas e realizadas, de qualquer data e sem ordem certa: delas o fluxo de caixa
     * conta as que ainda não têm categoria. Emite de novo a cada mudança.
     */
    fun receitas(hid: String): Flow<List<Lancamento>>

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
     * Grava a edição do [previsto] da casa [hid], que continua previsto, numa transação: o que já foi pago ou apagado no
     * servidor fica como está ([aindaPrevisto]). Sem rede, a transação falha, e nada é gravado. Na fila do cache, como em
     * [salvar], ela subiria depois do aviso do banco que o pagou e o desfaria.
     *
     * @param aoTerminar chamado com o motivo se a edição não foi gravada, ou com `null` se foi.
     */
    fun editarPrevisto(hid: String, previsto: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit)

    /**
     * Confirma o valor do [previsto] da casa [hid], numa transação: relê o que está no servidor e grava só a marca ou, na
     * fatura, a soma das compras. O que já foi pago ou está com outro valor fica como está ([passoDoConfirmar]). Sem
     * rede, a transação falha, e nada é gravado.
     *
     * @param aoTerminar chamado com o motivo se o valor não foi confirmado, ou com `null` se foi.
     */
    fun confirmar(hid: String, previsto: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit)

    /**
     * Apaga o lançamento [id] da casa [hid]. As regras só deixam apagar o manual e o do push.
     *
     * @param aoFalhar chamado se o servidor recusar. O lançamento então volta à lista.
     */
    fun apagar(hid: String, id: String, aoFalhar: () -> Unit)

    /**
     * Dá baixa no [previsto] da casa [hid] com o lançamento [doBanco], que veio do aviso ([comBaixa]), numa transação:
     * relê os dois no servidor, grava o previsto pago e apaga o do aviso, tudo ou nada. Assim o previsto que outro
     * aparelho ou outro aviso já pagou não é pago de novo por cima. Sem rede, a transação falha, e nada é gravado.
     *
     * @param aoTerminar chamado com o motivo se nada foi gravado, ou com `null` se a baixa foi dada.
     */
    fun darBaixa(hid: String, previsto: Lancamento, doBanco: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit)

    /**
     * Desfaz a baixa: o [previsto] volta a ser como era, e o lançamento [doBanco] volta à lista, tudo ou nada. Não
     * espera o servidor, como [salvar].
     *
     * @param aoFalhar chamado se o servidor recusar. A lista então volta ao que era.
     */
    fun desfazerBaixa(hid: String, previsto: Lancamento, doBanco: Lancamento, aoFalhar: () -> Unit)
}
