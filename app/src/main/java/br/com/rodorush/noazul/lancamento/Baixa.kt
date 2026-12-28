package br.com.rodorush.noazul.lancamento

import java.time.temporal.ChronoUnit
import kotlin.math.abs

/** A maior distância entre o dia do previsto e o do aviso. A Cloud Function usa a mesma (`functions/src/baixa.ts`). */
private const val DIAS_MAX = 10L

/** Quanto o aviso pode diferir do previsto que ainda pode mudar, em centésimos do valor previsto. */
private const val DIFERENCA_MAX = 30L

/**
 * O previsto em que cada lançamento do aviso do banco pode dar baixa, pelo id do lançamento. É o da mesma conta e
 * da mesma natureza, até 10 dias antes ou depois, com o valor igual ou, se ele ainda pode mudar, até 30% diferente.
 * Cada previsto serve a um lançamento só, na ordem do valor igual, do dia mais perto e do valor mais perto.
 *
 * O de valor igual, quando é um só, a Cloud Function já resolve ao ler o aviso. Aqui ele é o que nasceu depois, ou
 * um de dois à mesma distância.
 */
fun baixas(lancamentos: List<Lancamento>): Map<String, Lancamento> {
    val previstos = lancamentos.filter { it.status == StatusLancamento.PREVISTO && it.origem == Origem.MANUAL }
    val pares = lancamentos
        .filter { it.status == StatusLancamento.REALIZADO && it.origem == Origem.CAPTURA }
        .flatMap { doBanco -> previstos.mapNotNull { parDe(doBanco, it) } }
        .sortedWith(
            compareBy({ it.diferenca > 0 }, { it.dias }, { it.diferenca }, { it.previsto.id }, { it.doBanco.id }),
        )
    val achadas = mutableMapOf<String, Lancamento>()
    val usados = mutableSetOf<String>()
    for ((doBanco, previsto) in pares) {
        if (doBanco.id in achadas || !usados.add(previsto.id)) continue
        achadas[doBanco.id] = previsto
    }
    return achadas
}

/** O [previsto] pago, com o dia e o valor do lançamento [doBanco]. A categoria é a do previsto ou, sem ela, a do outro. */
fun comBaixa(previsto: Lancamento, doBanco: Lancamento): Lancamento = previsto.copy(
    status = StatusLancamento.REALIZADO,
    data = doBanco.data,
    valorCentavos = doBanco.valorCentavos,
    categoria = previsto.categoria ?: doBanco.categoria,
    valorConfirmado = false,
)

/** O que a baixa faz com o que está no servidor na hora dela. */
enum class PassoDaBaixa { GRAVAR, JA_FEITA, MUDOU }

/**
 * O passo da baixa que deixa o previsto como [pago]. Só o que ainda está previsto se paga.
 *
 * @param gravado o previsto como está no servidor, ou `null` se foi apagado.
 * @param avisoExiste se o lançamento do aviso ainda está lá. Sem ele, com o previsto já como [pago], uma tentativa
 * anterior gravou sem a resposta chegar.
 */
fun passoDaBaixa(gravado: Lancamento?, avisoExiste: Boolean, pago: Lancamento): PassoDaBaixa = when {
    !avisoExiste && gravado == pago -> PassoDaBaixa.JA_FEITA
    avisoExiste && gravado?.status == StatusLancamento.PREVISTO -> PassoDaBaixa.GRAVAR
    else -> PassoDaBaixa.MUDOU
}

private data class Par(val doBanco: Lancamento, val previsto: Lancamento, val dias: Long, val diferenca: Long)

private fun parDe(doBanco: Lancamento, previsto: Lancamento): Par? {
    if (doBanco.natureza != Natureza.RECEITA && doBanco.natureza != Natureza.DESPESA) return null
    if (previsto.natureza != doBanco.natureza || doBanco.conta == null || previsto.conta != doBanco.conta) return null
    val dias = abs(ChronoUnit.DAYS.between(previsto.data, doBanco.data))
    val diferenca = abs(doBanco.valorCentavos - previsto.valorCentavos)
    val valorServe = diferenca == 0L ||
        (podeMudar(previsto, fatura = null) && diferenca * 100 <= abs(previsto.valorCentavos) * DIFERENCA_MAX)
    return if (dias <= DIAS_MAX && valorServe) Par(doBanco, previsto, dias, diferenca) else null
}
