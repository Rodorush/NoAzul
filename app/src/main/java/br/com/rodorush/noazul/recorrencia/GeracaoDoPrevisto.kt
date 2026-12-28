package br.com.rodorush.noazul.recorrencia

import br.com.rodorush.noazul.cadastro.Conta
import java.time.LocalDate
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine

/**
 * Faz nascer o previsto das recorrências até o fim do mês seguinte ([Recorrencias.aGerar]) enquanto uma tela que
 * soma o previsto está à vista: o fluxo de caixa e os relatórios.
 *
 * @param hoje o dia de hoje.
 */
class GeracaoDoPrevisto(private val recorrencias: RecorrenciaRepository, private val hoje: () -> LocalDate) {

    /** As recorrências com a geração em andamento, pelo id, para a mesma não ir duas vezes ao servidor. */
    private val gerando = mutableSetOf<String>()

    /** Gera o previsto da casa [hid] a cada mudança das recorrências ou das [contas], até ser cancelada. */
    suspend fun manter(hid: String, contas: Flow<List<Conta>>) =
        combine(recorrencias.todas(hid), contas) { lista, daCasa -> lista to daCasa }
            // O repositório registra a falha. Sem a geração, a tela continua.
            .catch { }
            .collect { (lista, daCasa) -> pedir(hid, lista, daCasa) }

    /** Pede a geração de cada recorrência com previsto por nascer que ainda não está em andamento. */
    private fun pedir(hid: String, lista: List<Recorrencia>, contas: List<Conta>) {
        val dia = hoje()
        for (r in lista) {
            if (r.id in gerando || Recorrencias.aGerar(r, contas, dia) == null) continue
            gerando += r.id
            recorrencias.gerar(hid, r.id, contas, dia) { gerando -= r.id }
        }
    }
}
