package br.com.rodorush.noazul.recorrencia

import br.com.rodorush.noazul.cadastro.Conta
import java.time.LocalDate
import kotlinx.coroutines.flow.Flow

/** Por que salvar uma recorrência falhou. */
enum class FalhaAoSalvar {
    /** Sem rede: salvar a recorrência precisa do servidor, e nada foi gravado. */
    SEM_CONEXAO,

    /** O servidor recusou a gravação. */
    RECUSADA,
}

/** As recorrências da casa e o previsto que nasce delas. */
interface RecorrenciaRepository {

    /** As recorrências da casa [hid], arquivadas incluídas. Emite de novo a cada mudança. */
    fun todas(hid: String): Flow<List<Recorrencia>>

    /**
     * Grava a [recorrencia] na casa [hid], criando um documento novo se o id estiver vazio, com o
     * previsto já gerado que segue a mudança, numa transação: relê a recorrência e o previsto no
     * servidor e grava o que [Recorrencias.aoSalvar] calcula sobre eles. Assim o previsto que o outro
     * celular editou ou realizou não é sobrescrito, e o último mês gerado não volta atrás. Sem rede, a
     * transação falha, e nada é gravado.
     *
     * @param aoFalhar chamado com o motivo se nada foi gravado.
     */
    fun salvar(hid: String, recorrencia: Recorrencia, hoje: LocalDate, aoFalhar: (FalhaAoSalvar) -> Unit)

    /**
     * Gera o previsto que falta da recorrência [id], numa transação: relê a recorrência, calcula
     * com [Recorrencias.aGerar], cria só o previsto que ainda não existe e grava o novo último mês
     * gerado. Assim o mesmo mês gerado nos dois celulares não sobrescreve o previsto editado nem o
     * realizado. Sem rede, a transação falha, e o previsto espera a próxima geração.
     *
     * @param contas as contas da casa, para [Recorrencias.aGerar].
     * @param aoTerminar chamado quando a transação termina, com sucesso ou não.
     */
    fun gerar(hid: String, id: String, contas: List<Conta>, hoje: LocalDate, aoTerminar: () -> Unit)
}
