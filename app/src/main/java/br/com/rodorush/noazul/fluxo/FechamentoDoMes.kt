package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.podeMudar
import java.time.YearMonth

/**
 * O caminho do saldo inicial ao final de um mês, no total do fluxo de caixa: o inicial, mais as receitas, menos as
 * despesas e mais o resto dá o final.
 *
 * @property transferenciasCentavos o que o resgate pôs no fluxo de caixa menos o que o aporte tirou.
 * @property primeiraConferenciaCentavos o que as contas conferidas pela primeira vez no meio do mês já tinham.
 * @property semLancamentoCentavos o que as conferências do mês encontraram e nenhum lançamento explica, positivo se
 * entrou dinheiro. Não é receita nem despesa: diminui conforme se lança o que falta.
 * @property foraDoSaldoCentavos o oposto do que se lançou sem mover o saldo, por não seguir conferência nenhuma: o
 * realizado de conta ainda sem conferência e o sem conta, quando não há a do caixa todo.
 */
data class Fechamento(
    val inicialCentavos: Long,
    val receitasCentavos: Long,
    val despesasCentavos: Long,
    val transferenciasCentavos: Long,
    val primeiraConferenciaCentavos: Long,
    val semLancamentoCentavos: Long,
    val foraDoSaldoCentavos: Long,
    val finalCentavos: Long,
)

/**
 * Como um mês fecha. Cada um dos três soma tudo o que o anterior tem.
 *
 * @property realizado só com o que já aconteceu.
 * @property confirmado também com o previsto de valor confirmado.
 * @property projetado também com o que ainda pode mudar, como a conta de luz e a fatura aberta.
 * @property calculado se o saldo inicial é calculado, por não haver conferência antes do mês.
 */
data class FechamentoDoMes(
    val realizado: Fechamento,
    val confirmado: Fechamento,
    val projetado: Fechamento,
    val calculado: Boolean,
) {

    companion object {

        /**
         * Como o [mes] fecha, ou `null` sem nenhuma conferência até o fim dele.
         *
         * @param lancamentos os que [FluxoDoMes.de] pede, com as [faturas] ainda não gravadas.
         */
        fun de(
            ancoras: List<Ancora>,
            lancamentos: List<Lancamento>,
            contas: List<Conta>,
            faturas: List<Fatura>,
            mes: YearMonth,
        ): FechamentoDoMes? {
            val porId = faturas.associateBy { it.id }
            val fluxo = FluxoDoMes.de(ancoras, lancamentos, contas, mes)
            val soCom = { conta: (Lancamento) -> Boolean -> fechar(FluxoDoMes.de(ancoras, lancamentos.filter(conta), contas, mes)) }
            return FechamentoDoMes(
                realizado = soCom { it.status == StatusLancamento.REALIZADO } ?: return null,
                confirmado = soCom { !podeMudar(it, porId[it.id]) } ?: return null,
                projetado = fechar(fluxo) ?: return null,
                calculado = fluxo.calculado,
            )
        }

        private fun fechar(fluxo: FluxoDoMes): Fechamento? {
            val inicial = fluxo.saldoAnterior ?: return null
            val final = fluxo.saldoFinal ?: return null
            val soma = { naturezas: Set<Natureza> ->
                fluxo.lancamentos.filter { it.lancamento.natureza in naturezas && !it.entreContas }.sumOf { it.valor }
            }
            val receitas = soma(setOf(Natureza.RECEITA))
            val despesas = -soma(setOf(Natureza.DESPESA, Natureza.FATURA))
            val transferencias = soma(setOf(Natureza.TRANSFERENCIA))
            val (primeiras, diferencas) = fluxo.linhas.filterIsInstance<LinhaDoFluxo.DaConferencia>().partition { it.primeira }
            val primeira = primeiras.sumOf { it.valor }
            val semLancamento = diferencas.sumOf { it.valor }
            return Fechamento(
                inicialCentavos = inicial,
                receitasCentavos = receitas,
                despesasCentavos = despesas,
                transferenciasCentavos = transferencias,
                primeiraConferenciaCentavos = primeira,
                semLancamentoCentavos = semLancamento,
                foraDoSaldoCentavos = final - inicial - receitas + despesas - transferencias - primeira - semLancamento,
                finalCentavos = final,
            )
        }
    }
}
