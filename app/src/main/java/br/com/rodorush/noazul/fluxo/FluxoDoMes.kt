package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import java.time.YearMonth

/** A coluna da planilha em que a linha cai, pelo status e pelo sinal do valor. */
enum class Coluna { A_RECEBER, RECEBIDO, A_PAGAR, PAGO }

/**
 * Uma linha do fluxo de caixa do mês.
 *
 * @property valor o que a linha mostra: no total, o valor do lançamento, e numa conta, o que ele
 * move nela. Na transferência que chega à conta, é o contrário do valor do lançamento.
 * @property saldo o saldo projetado depois da linha, ou `null` sem âncora de onde partir.
 */
data class LinhaDoFluxo(val lancamento: Lancamento, val valor: Long, val saldo: Long?) {

    /** Só a fatura que os estornos zeraram tem valor zero, e ela continua entre as saídas. */
    val coluna: Coluna
        get() = when {
            lancamento.status == StatusLancamento.PREVISTO -> if (valor <= 0) Coluna.A_PAGAR else Coluna.A_RECEBER
            else -> if (valor <= 0) Coluna.PAGO else Coluna.RECEBIDO
        }
}

/**
 * O fluxo de caixa de um mês, linha a linha, como a aba da planilha: no total das contas do fluxo
 * de caixa ou numa conta só.
 *
 * O saldo de cada linha parte do [saldoAnterior] e anda pelo que a linha move no saldo projetado.
 * Por isso algumas linhas mostram o valor e não mudam o saldo: o realizado com data até a âncora,
 * que já está no saldo conferido, como o realizado na planilha; a transferência entre contas do
 * fluxo, no total; e a linha de conta fora do fluxo de caixa. A última linha de cada dia tem o
 * saldo projetado do dia.
 *
 * O mês parte das âncoras de até o fim dele, como a aba da planilha parte da conferência dela. A
 * conferência de um mês seguinte não muda o saldo de um mês que já acabou, e o mês que acabou antes
 * da primeira conferência fica sem saldo.
 *
 * @property conta a conta à vista, ou `null` para o total.
 * @property saldoAnterior o saldo projetado no fim do mês anterior. `null` sem âncora até o fim do
 * mês: no total, sem nenhuma, e numa conta, sem a dela.
 * @property linhas os lançamentos do mês, numa conta só os que mexem nela, em ordem de data. No
 * mesmo dia, as entradas vêm antes das saídas, para o saldo do meio do dia não ficar negativo à toa.
 */
data class FluxoDoMes(
    val mes: YearMonth,
    val conta: String?,
    val saldoAnterior: Long?,
    val linhas: List<LinhaDoFluxo>,
) {

    /** O saldo projetado no fim do mês, ou `null` sem âncora. */
    val saldoFinal: Long? get() = if (linhas.isEmpty()) saldoAnterior else linhas.last().saldo

    companion object {

        /**
         * O fluxo de caixa do [mes].
         *
         * @param ancoras as âncoras da casa, de qualquer data: valem as mais recentes até o fim do [mes].
         * @param lancamentos os lançamentos do [mes] e todos os que movem o saldo antes dele: os
         * realizados com data depois de [desde] e os previstos de qualquer data. Sem id repetido.
         * @param contas as contas da casa, arquivadas incluídas: é por elas que se sabe o que está no
         * fluxo de caixa.
         * @param conta o id de uma conta do fluxo de caixa, ou `null` para o total delas.
         */
        fun de(
            ancoras: List<Ancora>,
            lancamentos: List<Lancamento>,
            contas: List<Conta>,
            mes: YearMonth,
            conta: String? = null,
        ): FluxoDoMes {
            val doMes = ateOFim(ancoras, mes)
            val caixa = SaldoProjetado.contasDoFluxo(contas)
            val vigentes = SaldoProjetado.vigentes(doMes, caixa, conta)
            val vespera = mes.atDay(1).minusDays(1)
            val anterior = SaldoProjetado.projetar(doMes, lancamentos, contas, vespera, vespera, conta)?.final?.saldoCentavos

            var saldo = anterior
            val linhas = lancamentos
                .filter { YearMonth.from(it.data) == mes }
                .mapNotNull { l -> valorNaVista(l, conta)?.let { l to it } }
                .sortedWith(compareBy({ it.first.data }, { it.second <= 0 }))
                .map { (l, valor) ->
                    saldo = saldo?.plus(SaldoProjetado.movimento(l, vigentes, caixa, conta))
                    LinhaDoFluxo(l, valor, saldo)
                }
            return FluxoDoMes(mes, conta, anterior, linhas)
        }

        /**
         * O dia depois do qual o fluxo do [mes] precisa dos realizados: o da âncora mais antiga
         * entre as que ele usa. `null` sem âncora até o fim do [mes].
         */
        fun desde(ancoras: List<Ancora>, contas: List<Conta>, mes: YearMonth): LocalDate? =
            SaldoProjetado.vigentes(ateOFim(ancoras, mes), SaldoProjetado.contasDoFluxo(contas)).values.minOfOrNull { it.data }

        private fun ateOFim(ancoras: List<Ancora>, mes: YearMonth): List<Ancora> {
            val fim = mes.atEndOfMonth()
            return ancoras.filter { !it.data.isAfter(fim) }
        }

        /**
         * O valor que [l] mostra: no total, o dele, e na [conta], o que ele move nela. `null` se ele
         * não mexe na [conta].
         */
        private fun valorNaVista(l: Lancamento, conta: String?): Long? {
            if (conta == null) return l.valorCentavos
            val naConta = l.conta == conta
            val chega = l.natureza == Natureza.TRANSFERENCIA && l.contraConta == conta
            if (!naConta && !chega) return null
            return (if (naConta) l.valorCentavos else 0) - (if (chega) l.valorCentavos else 0)
        }
    }
}
