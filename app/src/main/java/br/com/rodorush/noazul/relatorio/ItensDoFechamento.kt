package br.com.rodorush.noazul.relatorio

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.ColunaDoFechamento
import br.com.rodorush.noazul.fluxo.FechamentoDoMes
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import br.com.rodorush.noazul.fluxo.LinhaDoFluxo
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.podeMudar
import java.time.LocalDate

/** As linhas do quadro "Como o mês fecha" que se abrem. O saldo inicial e o final são um saldo, e não uma lista. */
enum class LinhaDoFechamento { RECEITAS, DESPESAS, TRANSFERENCIAS, PRIMEIRA_CONFERENCIA, SEM_LANCAMENTO, FORA_DO_SALDO }

/**
 * Um item de um valor do quadro.
 *
 * @property valorCentavos o que ele soma no valor, com o sinal do que faz no saldo: a despesa é negativa. Na linha
 * [LinhaDoFechamento.FORA_DO_SALDO], ele desconta o que o lançamento pôs nas outras linhas sem mover o saldo.
 * @property item o lançamento, a compra, a fatura ou a estimativa, ou `null` no que a conferência do dia [data] achou.
 */
data class ItemDoFechamento(val data: LocalDate, val valorCentavos: Long, val item: ItemDoRelatorio?)

/** Os [itens] de uma [fatura] ou, com ela `null`, os que saem direto das contas. Todos em ordem de data. */
data class GrupoDoFechamento(val fatura: Fatura?, val itens: List<ItemDoFechamento>) {
    val valorCentavos: Long get() = itens.sumOf { it.valorCentavos }
}

/** O que forma cada valor do quadro "Como o mês fecha". */
class ItensDoFechamento private constructor(
    private val porColuna: Map<ColunaDoFechamento, Map<LinhaDoFechamento, List<GrupoDoFechamento>>>,
) {

    /** O que forma o valor da [linha] na [coluna]. A soma dos grupos é o próprio valor, e sem nenhum não há o que abrir. */
    fun de(linha: LinhaDoFechamento, coluna: ColunaDoFechamento): List<GrupoDoFechamento> =
        porColuna[coluna]?.get(linha).orEmpty()

    companion object {

        /** Sem nada para abrir. */
        val VAZIO = ItensDoFechamento(emptyMap())

        /**
         * O que forma cada valor do quadro do mês do [relatorio].
         *
         * As receitas e as despesas são os itens do relatório, com as compras do cartão dentro da fatura que as cobra. O
         * resto sai das linhas do fluxo de caixa.
         *
         * Os outros parâmetros são os do [FechamentoDoMes.de].
         */
        fun de(
            ancoras: List<Ancora>,
            lancamentos: List<Lancamento>,
            contas: List<Conta>,
            faturas: List<Fatura>,
            relatorio: Relatorio,
        ): ItensDoFechamento {
            val fluxos = FechamentoDoMes.fluxos(ancoras, lancamentos, contas, faturas, relatorio.mes)
            val porId = faturas.associateBy { it.id }
            return ItensDoFechamento(
                fluxos.mapValues { (coluna, fluxo) ->
                    LinhaDoFechamento.entries.associateWith { linha -> agrupados(itens(linha, coluna, fluxo, relatorio), porId) }
                },
            )
        }

        private fun itens(
            linha: LinhaDoFechamento,
            coluna: ColunaDoFechamento,
            fluxo: FluxoDoMes,
            relatorio: Relatorio,
        ): List<ItemDoFechamento> = when (linha) {
            LinhaDoFechamento.RECEITAS -> doBloco(relatorio.receitas, coluna).map { ItemDoFechamento(it.data, it.valorCentavos, it) }
            LinhaDoFechamento.DESPESAS -> doBloco(relatorio.despesas, coluna).map { ItemDoFechamento(it.data, -it.valorCentavos, it) }
            LinhaDoFechamento.TRANSFERENCIAS ->
                fluxo.lancamentos
                    .filter { it.lancamento.natureza == Natureza.TRANSFERENCIA && !it.entreContas }
                    .map { doLancamento(it.lancamento, it.valor) }
            LinhaDoFechamento.PRIMEIRA_CONFERENCIA -> daConferencia(fluxo, primeira = true)
            LinhaDoFechamento.SEM_LANCAMENTO -> daConferencia(fluxo, primeira = false)
            LinhaDoFechamento.FORA_DO_SALDO -> foraDoSaldo(fluxo)
        }

        private fun doBloco(bloco: Bloco, coluna: ColunaDoFechamento): List<ItemDoRelatorio> =
            bloco.grupos.flatMap { g -> g.partes.flatMap { it.itens } }.filter {
                when (coluna) {
                    ColunaDoFechamento.REALIZADO -> !it.previsto
                    ColunaDoFechamento.CONFIRMADO -> !it.podeMudar
                    ColunaDoFechamento.PROJETADO -> true
                }
            }

        private fun daConferencia(fluxo: FluxoDoMes, primeira: Boolean): List<ItemDoFechamento> =
            fluxo.linhas.filterIsInstance<LinhaDoFluxo.DaConferencia>()
                .filter { it.primeira == primeira }
                .map { ItemDoFechamento(it.data, it.valor, item = null) }

        /**
         * O que cada linha moveu no saldo menos o que ela conta no quadro. Só sobra no realizado que não segue
         * conferência nenhuma.
         */
        private fun foraDoSaldo(fluxo: FluxoDoMes): List<ItemDoFechamento> {
            var antes = fluxo.saldoAnterior ?: 0
            return fluxo.linhas.mapNotNull { linha ->
                val moveu = (linha.saldo ?: antes) - antes
                antes += moveu
                if (linha !is LinhaDoFluxo.DoLancamento) return@mapNotNull null
                val sobra = moveu - if (linha.entreContas) 0 else linha.valor
                if (sobra == 0L) null else doLancamento(linha.lancamento, sobra)
            }
        }

        private fun doLancamento(lancamento: Lancamento, valorCentavos: Long) = ItemDoFechamento(
            lancamento.data,
            valorCentavos,
            ItemDoRelatorio.DoLancamento(lancamento, valorCentavos, podeMudar(lancamento, null)),
        )

        /** Os [itens] das contas primeiro e, depois, os de cada fatura de cartão, na ordem em que elas saem da conta. */
        private fun agrupados(itens: List<ItemDoFechamento>, faturas: Map<String, Fatura>): List<GrupoDoFechamento> =
            itens.groupBy { faturaDo(it.item, faturas) }
                .map { (fatura, dela) -> GrupoDoFechamento(fatura, dela.sortedBy { it.data }) }
                .sortedWith(compareBy(nullsFirst()) { g: GrupoDoFechamento -> g.fatura?.let { "${it.noFluxo.data} ${it.id}" } })

        /** A fatura que cobra o [item], ou `null` no que sai direto da conta, como a fatura da planilha, que não tem cartão. */
        private fun faturaDo(item: ItemDoRelatorio?, faturas: Map<String, Fatura>): Fatura? = when (item) {
            null, is ItemDoRelatorio.DoLancamento -> null
            is ItemDoRelatorio.DaCompra -> item.fatura
            is ItemDoRelatorio.DaEstimativa -> item.fatura
            is ItemDoRelatorio.DaFatura -> faturas[item.fatura.id]
        }
    }
}
