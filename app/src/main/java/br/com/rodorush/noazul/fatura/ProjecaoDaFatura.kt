package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cartao
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * Quanto a fatura aberta deve somar no fechamento: as compras já feitas mais a média por dia do cartão nos
 * dias que faltam. É só estimativa, e nunca é gravada.
 *
 * @property valorCentavos a fatura inteira no fechamento, negativa como a despesa. Fica em zero se o crédito
 * de estorno passa até do que ainda deve entrar.
 * @property porDiaCentavos a média por dia do cartão, negativa, sem as frações de centavo.
 * @property dias os dias que faltam, de amanhã até a véspera do fechamento.
 */
data class ProjecaoDaFatura(val valorCentavos: Long, val porDiaCentavos: Long, val dias: Int) {

    companion object {
        /** A média olha estes dias para trás, com hoje: cerca de dois ciclos, para a compra grande pesar menos. */
        const val JANELA_DIAS = 60L

        /** Com menos dias de compras que isso na casa, uma compra só mandaria na média, e nada é projetado. */
        const val MINIMO_DIAS = 14L

        /**
         * As [faturas] com a projeção na que recebe as compras de [hoje], uma por cartão ativo. A que ainda
         * não tem compra entra na lista, se o cartão tem média. A gravada fica como está: vale o valor dela.
         *
         * A média conta desde a primeira compra da casa, e não do cartão, porque o cartão parado também tem
         * dias sem gasto. Ela deixa de fora a parcelada, que já põe as parcelas dela em cada fatura, e a
         * estornada.
         *
         * @param compras as compras da casa, de qualquer data.
         * @param cartoes os cartões da casa. O arquivado não é projetado.
         */
        fun projetar(faturas: List<Fatura>, compras: List<Compra>, cartoes: List<Cartao>, hoje: LocalDate): List<Fatura> {
            val aVista = compras.filter { it.parcelas <= 1 && !it.data.isAfter(hoje) }
            val primeira = aVista.minOfOrNull { it.data } ?: return faturas
            val inicio = maxOf(primeira, hoje.minusDays(JANELA_DIAS - 1))
            val historico = ChronoUnit.DAYS.between(inicio, hoje) + 1
            if (historico < MINIMO_DIAS) return faturas

            val gastos = aVista
                .filter { it.estornadaEm == null && !it.data.isBefore(inicio) }
                .groupBy { it.cartao }
                .mapValues { (_, doCartao) -> doCartao.sumOf { it.valorCentavos } }
            val porId = faturas.associateBy { it.id }
            val projetadas = cartoes.filter { !it.arquivada }.mapNotNull { cartao ->
                val gasto = gastos[cartao.id] ?: return@mapNotNull null
                val mes = Faturas.mesDaCompra(cartao, hoje)
                val fatura = porId[Faturas.idDe(cartao.id, mes)] ?: Faturas.fatura(cartao, mes)
                val dias = ChronoUnit.DAYS.between(hoje, fatura.fechamento) - 1
                if (fatura.gravada != null || dias <= 0) return@mapNotNull null
                val valor = minOf(fatura.somaCentavos + gasto * dias / historico, 0)
                fatura.copy(projecao = ProjecaoDaFatura(valor, gasto / historico, dias.toInt()))
            }
            return (porId + projetadas.associateBy { it.id }).values.sortedWith(Faturas.ORDEM)
        }
    }
}
