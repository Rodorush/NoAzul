package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.recorrencia.Recorrencias
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * Quanto a fatura deve somar no fechamento: as compras já feitas, as previstas e a média por dia do cartão nos dias que
 * ainda recebem compra, até o limite do cartão. É só estimativa, e nunca é gravada.
 *
 * @property valorCentavos a fatura inteira no fechamento, negativa como a despesa. Fica em zero se o crédito
 * de estorno passa até do que ainda deve entrar.
 * @property aEntrarCentavos só o que ainda deve entrar sem estar lançado, negativo: a média nos [dias], ou o que cabe no
 * limite do cartão, se ela passa dele. Com a soma das compras e a das previstas, dá o [valorCentavos], menos quando ele
 * para no zero.
 * @property porDiaCentavos a média por dia do cartão, negativa, sem as frações de centavo.
 * @property dias os dias que a média conta. Na fatura aberta, os que faltam, de amanhã até a véspera do
 * fechamento.
 * @property cicloInteiro se a fatura ainda não abriu, e os [dias] são os do ciclo todo dela.
 * @property noLimite se a média nos [dias] passaria do limite do cartão, e a estimativa parou nele.
 * @property media de onde a média por dia vem.
 */
data class ProjecaoDaFatura(
    val valorCentavos: Long,
    val aEntrarCentavos: Long,
    val porDiaCentavos: Long,
    val dias: Int,
    val cicloInteiro: Boolean,
    val noLimite: Boolean,
    val media: MediaDoCartao,
) {
    companion object {
        /** A média olha estes dias para trás, com hoje: cerca de dois ciclos, para a compra grande pesar menos. */
        const val JANELA_DIAS = 60L

        /** Com menos dias de histórico que isso na casa, uma compra só mandaria na média, e nada é projetado. */
        const val MINIMO_DIAS = 14L

        /**
         * As [faturas] com a projeção, em cada cartão ativo, na que recebe as compras de [hoje] e nas seguintes
         * que vencem até o fim do mês seguinte, que é até onde o previsto nasce. A que ainda não tem compra
         * entra na lista, se o cartão tem média. A gravada fica como está: vale o valor dela.
         *
         * A média conta desde a primeira compra que veio do push, em qualquer cartão da casa, porque o cartão
         * parado também tem dias sem gasto. A lançada à mão de antes disso fica fora da média: sozinha, ela
         * juntaria à conta dias em que o app não via as compras. Sem nenhuma do push, vale a primeira de todas.
         * Também ficam de fora a parcelada, que já põe as parcelas dela em cada fatura, a estornada, a prevista e a
         * que o casal marcou para não contar.
         *
         * No cartão com limite, a estimativa para nele, porque o banco recusa a compra que passa dele.
         *
         * @param compras as compras da casa, de qualquer data.
         * @param cartoes os cartões da casa. O arquivado não é projetado.
         */
        fun projetar(faturas: List<Fatura>, compras: List<Compra>, cartoes: List<Cartao>, hoje: LocalDate): List<Fatura> {
            val aVista = compras.filter { it.parcelas <= 1 && !it.prevista && !it.data.isAfter(hoje) }
            val primeira = aVista.filter { it.origem == Origem.CAPTURA }.ifEmpty { aVista }.minOfOrNull { it.data } ?: return faturas
            val inicio = maxOf(primeira, hoje.minusDays(JANELA_DIAS - 1))
            val historico = ChronoUnit.DAYS.between(inicio, hoje) + 1
            if (historico < MINIMO_DIAS) return faturas

            val medias = aVista
                .filter { it.estornadaEm == null && !it.foraDaMedia && !it.data.isBefore(inicio) }
                // A compra é negativa: a maior é a de menor valor.
                .sortedWith(compareBy({ it.valorCentavos }, { it.data }, { it.id }))
                .groupBy { it.cartao }
                .mapValues { (_, doCartao) -> MediaDoCartao(doCartao, inicio, historico.toInt()) }
            val porId = faturas.associateBy { it.id }
            val ate = Recorrencias.horizonte(hoje).atEndOfMonth()
            val projetadas = cartoes.filter { !it.arquivada }.flatMap { cartao ->
                val media = medias[cartao.id] ?: return@flatMap emptyList()
                val aberta = Faturas.mesDaCompra(cartao, hoje)
                generateSequence(aberta) { it.plusMonths(1) }
                    .takeWhile { it == aberta || !Faturas.vencimento(cartao, it).isAfter(ate) }
                    .mapNotNull { mes ->
                        val fatura = porId[Faturas.idDe(cartao.id, mes)] ?: Faturas.fatura(cartao, mes)
                        val inicioDaMedia = if (mes == aberta) hoje.plusDays(1) else Faturas.fechamento(cartao, mes.minusMonths(1))
                        val dias = ChronoUnit.DAYS.between(inicioDaMedia, fatura.fechamento).toInt()
                        if (fatura.gravada != null || dias <= 0) return@mapNotNull null
                        val daMedia = media.em(dias)
                        val aEntrar = maxOf(daMedia, cabeNoLimite(fatura, faturas) ?: daMedia)
                        fatura.copy(
                            projecao = ProjecaoDaFatura(
                                valorCentavos = minOf(fatura.somaCentavos + fatura.previstasCentavos + aEntrar, 0),
                                aEntrarCentavos = aEntrar,
                                porDiaCentavos = media.em(1),
                                dias = dias,
                                cicloInteiro = mes != aberta,
                                noLimite = aEntrar != daMedia,
                                media = media,
                            ),
                        )
                    }
                    .toList()
            }
            return (porId + projetadas.associateBy { it.id }).values.sortedWith(Faturas.ORDEM)
        }

        /**
         * Quanto ainda pode entrar na [fatura] sem passar do limite do cartão, negativo como a compra, ou `null` sem
         * limite. É zero se as compras dela, com as previstas, já passam dele. Das outras do cartão, ainda sem a
         * projeção, ocupam o limite as que só se pagam do fechamento dela em diante: as seguintes, com as parcelas, e a
         * anterior que vence tão tarde. A que se paga antes devolve o limite.
         */
        private fun cabeNoLimite(fatura: Fatura, faturas: List<Fatura>): Long? {
            val limite = fatura.cartao.limiteCentavos ?: return null
            val outras = faturas.filter { it.cartao.id == fatura.cartao.id && it.id != fatura.id }
                .map { it.noFluxo }
                .filter { it.status == StatusLancamento.PREVISTO && !it.data.isBefore(fatura.fechamento) }
            return minOf(-limite - fatura.somaCentavos - fatura.previstasCentavos - outras.sumOf { it.valorCentavos }, 0)
        }
    }
}

/**
 * De onde vem a média por dia de um cartão.
 *
 * @property compras as que entraram nela, da maior para a menor.
 * @property desde o primeiro dia que ela conta.
 * @property dias quantos dias ela conta, até hoje.
 */
data class MediaDoCartao(val compras: List<Compra>, val desde: LocalDate, val dias: Int) {

    /** O que as [compras] somam, negativo. */
    val gastoCentavos: Long get() = compras.sumOf { it.valorCentavos }

    /** Quanto o cartão gasta em tantos [dias] nesta média, negativo, sem as frações de centavo. */
    fun em(dias: Int): Long = gastoCentavos * dias / this.dias
}
