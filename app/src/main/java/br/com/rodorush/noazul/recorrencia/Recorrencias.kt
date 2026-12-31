package br.com.rodorush.noazul.recorrencia

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import java.time.YearMonth

/** O que a geração de uma recorrência grava: os previstos que nascem e o novo último mês gerado. */
data class Geracao(val lancamentos: List<Lancamento>, val geradoAte: YearMonth)

/**
 * O que salvar uma recorrência grava, de uma vez: a [recorrencia] e o previsto já gerado que segue a
 * mudança, trocado ([trocar]) ou apagado ([apagar], pelos ids).
 */
data class Salvamento(
    val recorrencia: Recorrencia,
    val trocar: List<Lancamento> = emptyList(),
    val apagar: List<String> = emptyList(),
)

/**
 * O previsto que nasce das recorrências. Ele nasce até o fim do mês seguinte ao de hoje, e só com data
 * de hoje em diante: o que já passou está no saldo do banco.
 */
object Recorrencias {

    /** O dia da recorrência [r] no [mes]. */
    fun dataEm(r: Recorrencia, mes: YearMonth): LocalDate = when (r.regra) {
        RegraDoDia.DIA_FIXO -> mes.atDay(minOf(r.dia, mes.lengthOfMonth()))
        RegraDoDia.DIA_UTIL -> DiasUteis.enesimo(mes, r.dia)
    }

    /**
     * O previsto que a recorrência [r] gera no [mes], sem olhar a data de hoje. O id é fixo, o da
     * recorrência com o mês, para o mesmo mês nunca nascer duas vezes.
     */
    fun ocorrencia(r: Recorrencia, mes: YearMonth): Lancamento = Lancamento(
        id = "${r.id}-$mes",
        data = dataEm(r, mes),
        descricao = r.descricao,
        valorCentavos = r.valorCentavos,
        status = StatusLancamento.PREVISTO,
        natureza = r.natureza,
        origem = Origem.MANUAL,
        conta = r.conta,
        contraConta = r.contraConta,
        categoria = r.categoria,
        recorrencia = r.id,
        valorConfirmado = r.valorConfirmado,
    )

    /** O último mês em que o previsto nasce: o seguinte ao de [hoje]. */
    fun horizonte(hoje: LocalDate): YearMonth = YearMonth.from(hoje).plusMonths(1)

    /**
     * O que falta gerar da recorrência [r]: os meses depois de [Recorrencia.geradoAte], ou desde o mês
     * de hoje na primeira vez, até o [horizonte], só com data de hoje em diante.
     *
     * @param contas as contas da casa: a recorrência cuja conta saiu do fluxo de caixa não gera, porque
     * a regra recusaria o previsto nela.
     * @return `null` se nada falta: a recorrência está arquivada, ainda não foi salva, já está em dia
     * ou tem a conta fora do fluxo de caixa.
     */
    fun aGerar(r: Recorrencia, contas: List<Conta>, hoje: LocalDate): Geracao? {
        if (r.arquivada || r.id.isEmpty() || !contaNoFluxo(r, contas)) return null
        val ate = horizonte(hoje)
        val desde = r.geradoAte?.plusMonths(1) ?: YearMonth.from(hoje)
        if (desde.isAfter(ate)) return null
        val lancamentos = generateSequence(desde) { it.plusMonths(1) }
            .takeWhile { !it.isAfter(ate) }
            .map { ocorrencia(r, it) }
            .filter { !it.data.isBefore(hoje) }
            .toList()
        return Geracao(lancamentos, ate)
    }

    /**
     * Os meses já gerados da recorrência [r] cujo previsto pode seguir uma mudança: do mês de [hoje]
     * até [Recorrencia.geradoAte]. Vazio sem mês gerado.
     */
    fun mesesGerados(r: Recorrencia?, hoje: LocalDate): List<YearMonth> {
        val ate = r?.geradoAte ?: return emptyList()
        return generateSequence(YearMonth.from(hoje)) { it.plusMonths(1) }.takeWhile { !it.isAfter(ate) }.toList()
    }

    /** Se a conta da recorrência [r], quando ela tem uma, está no fluxo de caixa. */
    fun contaNoFluxo(r: Recorrencia, contas: List<Conta>): Boolean =
        r.conta == null || contas.any { it.id == r.conta && it.fluxoDeCaixa }

    /**
     * O que salvar a [nova] versão da recorrência grava.
     *
     * - A recorrência nova nasce sem mês gerado. A existente guarda o último mês gerado da [antiga],
     *   e a reativada volta ao mês anterior ao de hoje, para o previsto apagado no arquivamento
     *   renascer. Junto renasce o do mês de hoje e o do seguinte que tinha sido apagado à mão, porque
     *   nada separa um do outro. A geração não sobrescreve o que existe, então o editado e o
     *   realizado ficam.
     * - O previsto já gerado que ninguém mexeu, igual ao que a [antiga] gera, de data de hoje em
     *   diante, segue a mudança: com a [nova] arquivada, ele é apagado; senão, vira o que a [nova]
     *   gera no mesmo mês. Se o dia novo já passou no mês, ele fica no dia dele e recebe o resto da
     *   mudança. O editado, o realizado e o de data passada ficam como estão.
     *
     * @param antiga a recorrência como está gravada, ou `null` numa nova.
     * @param previstos o previsto gerado dos [mesesGerados] da [antiga], como está gravado, ou os
     * lançamentos da casa entre os quais ele está.
     */
    fun aoSalvar(antiga: Recorrencia?, nova: Recorrencia, previstos: List<Lancamento>, hoje: LocalDate): Salvamento {
        if (antiga == null) return Salvamento(nova.copy(geradoAte = null))
        val reativada = antiga.arquivada && !nova.arquivada
        val geradoAte = if (reativada) {
            antiga.geradoAte?.let { minOf(it, YearMonth.from(hoje).minusMonths(1)) }
        } else {
            antiga.geradoAte
        }
        val porId = previstos.associateBy { it.id }
        val trocar = mutableListOf<Lancamento>()
        val apagar = mutableListOf<String>()
        for (mes in mesesGerados(antiga, hoje)) {
            val gerado = ocorrencia(antiga, mes)
            val atual = porId[gerado.id]
            if (atual != gerado || atual.data.isBefore(hoje)) continue
            val novo = ocorrencia(nova, mes).let { if (it.data.isBefore(hoje)) it.copy(data = atual.data) else it }
            when {
                nova.arquivada -> apagar += atual.id
                novo != atual -> trocar += novo
            }
        }
        return Salvamento(nova.copy(geradoAte = geradoAte), trocar, apagar)
    }
}
