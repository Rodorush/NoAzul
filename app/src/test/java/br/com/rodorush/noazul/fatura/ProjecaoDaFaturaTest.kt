package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProjecaoDaFaturaTest {

    /** Fecha no dia 20 e vence no 28 do mesmo mês. */
    private val nu = cartao("nu", "Nubank", fechamento = 20, vencimento = 28)

    /** Fecha no dia 28 e vence no 5 do mês seguinte. */
    private val xp = cartao("xp", "XP", fechamento = 28, vencimento = 5)

    private val hoje = dia(12, 10)

    private fun cartao(id: String, nome: String, fechamento: Int, vencimento: Int) =
        Cartao(id, nome, "p1", contaDebito = "corrente", diaFechamento = fechamento, diaVencimento = vencimento)

    private fun dia(mes: Int, dia: Int, ano: Int = 2026) = LocalDate.of(ano, mes, dia)

    private fun compra(data: LocalDate, valorCentavos: Long, cartao: String = "nu") = Compra("c-$cartao-$data", cartao, data, "Loja", valorCentavos)

    private fun faturas(
        vararg compras: Compra,
        cartoes: List<Cartao> = listOf(nu),
        gravadas: List<Lancamento> = emptyList(),
        em: LocalDate = hoje,
    ) = ProjecaoDaFatura.projetar(Faturas.de(compras.toList(), cartoes, gravadas, em), compras.toList(), cartoes, em)

    /** A projetada que recebe as compras do dia [em]. A seguinte também é projetada, mas de [ProjecaoDaFatura.cicloInteiro]. */
    private fun aberta(vararg compras: Compra, cartoes: List<Cartao> = listOf(nu), em: LocalDate = hoje) =
        faturas(*compras, cartoes = cartoes, em = em).singleOrNull { it.projecao?.cicloInteiro == false }

    private fun assertProjecao(valor: Long, porDia: Long, dias: Int, fatura: Fatura, cicloInteiro: Boolean = false) {
        val projecao = fatura.projecao!!
        assertEquals(
            listOf(valor, porDia, dias, cicloInteiro),
            listOf(projecao.valorCentavos, projecao.porDiaCentavos, projecao.dias, projecao.cicloInteiro),
        )
    }

    @Test
    fun `soma as compras do ciclo com a media por dia ate a vespera do fechamento`() {
        // 20 dias de compras, com hoje: R$ 200,00, ou R$ 10,00 por dia. Faltam 9 dias, de 11 a 19/12.
        val fatura = aberta(compra(dia(11, 21), -15_000), compra(dia(12, 8), -5_000))!!

        assertEquals("fatura-nu-2026-12", fatura.id)
        assertProjecao(-29_000, -1_000, 9, fatura)
        assertEquals(-29_000L, fatura.noFluxo.valorCentavos)
        assertEquals(dia(12, 28), fatura.noFluxo.data)
        assertEquals(StatusLancamento.PREVISTO, fatura.noFluxo.status)
        // O que se grava continua a ser só o que foi gasto.
        assertEquals(-20_000L, fatura.derivada.valorCentavos)
        assertEquals(fatura.derivada, fatura.lancamento)
    }

    @Test
    fun `a compra do ciclo anterior conta na media, e nao na fatura`() {
        val fatura = aberta(compra(dia(11, 11), -30_000), compra(dia(12, 8), -3_000))!!

        // 30 dias, R$ 330,00: R$ 11,00 por dia.
        assertProjecao(-3_000L - 9 * 1_100, -1_100, 9, fatura)
    }

    @Test
    fun `os centavos da media so se perdem no fim da conta`() {
        // R$ 100,00 em 30 dias: por 9 dias são R$ 30,00 exatos, e não 9 vezes R$ 3,33.
        val fatura = aberta(compra(dia(11, 11), -10_000))!!

        assertProjecao(-3_000, -333, 9, fatura)
    }

    @Test
    fun `na vespera do fechamento nao falta dia, e no fechamento comeca a fatura seguinte`() {
        val compras = arrayOf(compra(dia(11, 21), -30_000))

        assertEquals(1, aberta(*compras, em = dia(12, 18))!!.projecao!!.dias)
        assertNull(aberta(*compras, em = dia(12, 19)))

        // Em 20/12, a de dezembro fechou, e a de janeiro ainda não tem compra: 30 dias, de 21/12 a 19/01.
        val faturas = faturas(*compras, em = dia(12, 20))
        assertEquals(listOf("fatura-nu-2026-12", "fatura-nu-2027-01"), faturas.map { it.id })
        assertNull(faturas[0].projecao)
        assertEquals(-30_000L, faturas[0].noFluxo.valorCentavos)
        assertTrue(faturas[1].itens.isEmpty())
        assertProjecao(-30_000, -1_000, 30, faturas[1])
        assertEquals(dia(1, 28, 2027), faturas[1].vencimento)
    }

    @Test
    fun `projeta a que vence no mes seguinte ao do fechamento e a que fecha no ultimo dia do mes curto`() {
        val noXp = aberta(compra(dia(11, 21), -20_000, "xp"), cartoes = listOf(xp))!!
        assertEquals("fatura-xp-2026-12", faturas(compra(dia(11, 21), -20_000, "xp"), cartoes = listOf(xp)).first().id)
        assertEquals("fatura-xp-2027-01", noXp.id)
        assertEquals(17, noXp.projecao!!.dias)

        // O dia 31 cai em 28/02: de 11 a 27 são 17 dias.
        val fim = cartao("fim", "Fim", fechamento = 31, vencimento = 10)
        val fevereiro = aberta(compra(dia(1, 20, 2027), -20_000, "fim"), cartoes = listOf(fim), em = dia(2, 10, 2027))!!
        assertEquals(dia(2, 28, 2027), fevereiro.fechamento)
        assertEquals(17, fevereiro.projecao!!.dias)
    }

    @Test
    fun `com menos de 14 dias de compras na casa nao projeta`() {
        assertTrue(faturas(compra(dia(11, 28), -14_000)).none { it.projecao != null })
        assertEquals(-1_000L, aberta(compra(dia(11, 27), -14_000))!!.projecao!!.porDiaCentavos)
        assertTrue(faturas().isEmpty())
    }

    @Test
    fun `a media conta desde a primeira compra da casa, em qualquer cartao`() {
        val doNu = faturas(compra(dia(11, 21), -100, "xp"), compra(dia(12, 9), -20_000), cartoes = listOf(nu, xp)).first { it.cartao == nu }

        assertEquals(-1_000L, doNu.projecao!!.porDiaCentavos)
    }

    @Test
    fun `a lancada a mao de antes da primeira do push nao puxa a media`() {
        val doPush = compra(dia(11, 21), -20_000).copy(origem = Origem.CAPTURA)
        val esquecida = compra(dia(10, 20), -50_000)
        assertEquals(-1_000L, aberta(doPush, esquecida)!!.projecao!!.porDiaCentavos)

        // A de depois conta como as outras.
        assertEquals(-2_000L, aberta(doPush, esquecida, compra(dia(12, 1), -20_000))!!.projecao!!.porDiaCentavos)

        // Ela também não completa os 14 dias.
        val recente = compra(dia(12, 5), -6_000).copy(origem = Origem.CAPTURA)
        assertTrue(faturas(recente, esquecida).none { it.projecao != null })
    }

    @Test
    fun `a media olha so os ultimos 60 dias`() {
        // 60 dias, com hoje, começam em 12/10.
        val dentro = compra(dia(10, 12), -60_000)

        assertEquals(-1_000L, aberta(dentro, compra(dia(10, 11), -900_000))!!.projecao!!.porDiaCentavos)
        // O cartão sem compra na janela não tem média.
        assertTrue(faturas(compra(dia(10, 11), -900_000)).none { it.projecao != null })
    }

    @Test
    fun `a parcelada, a estornada e a futura ficam fora da media`() {
        val base = compra(dia(11, 21), -20_000)
        val parcelada = compra(dia(12, 1), -90_000).copy(parcelas = 3)
        val estornada = compra(dia(12, 2), -70_000).copy(estornadaEm = dia(12, 5))
        val futura = compra(dia(12, 15), -8_000)

        val fatura = aberta(base, parcelada, estornada, futura)!!
        assertEquals(-1_000L, fatura.projecao!!.porDiaCentavos)
        // A parcela e a compra futura já estão na soma da fatura, e a riscada não.
        assertEquals(-20_000L - 30_000 - 8_000, fatura.somaCentavos)
        assertEquals(fatura.somaCentavos - 9_000, fatura.projecao.valorCentavos)
    }

    @Test
    fun `a parcelada antiga nao estica a media, e sozinha nao projeta`() {
        val antiga = compra(dia(10, 25), -90_000).copy(parcelas = 10)

        assertTrue(faturas(antiga).none { it.projecao != null })
        assertTrue(faturas(antiga, compra(dia(12, 9), -5_000)).none { it.projecao != null })
        assertEquals(-1_000L, aberta(antiga, compra(dia(11, 21), -20_000))!!.projecao!!.porDiaCentavos)
    }

    @Test
    fun `a fatura fechada, a que vence depois do mes seguinte, a gravada e a do cartao arquivado ficam sem projecao`() {
        val velha = compra(dia(11, 11), -30_000)
        val emDez = compra(dia(12, 1), -60_000).copy(parcelas = 3)

        val faturas = faturas(velha, emDez)
        assertEquals(
            listOf("fatura-nu-2026-11" to false, "fatura-nu-2026-12" to true, "fatura-nu-2027-01" to true, "fatura-nu-2027-02" to false),
            faturas.map { it.id to (it.projecao != null) },
        )

        val doBanco = faturas[1].derivada.copy(valorCentavos = -12_345)
        val (_, gravada, seguinte) = faturas(velha, emDez, gravadas = listOf(doBanco))
        assertNull(gravada.projecao)
        assertEquals(doBanco, gravada.noFluxo)
        assertTrue(seguinte.projecao!!.cicloInteiro)

        val arquivado = nu.copy(arquivada = true)
        assertTrue(faturas(velha, cartoes = listOf(arquivado)).none { it.projecao != null })
        assertTrue(faturas(velha, cartoes = listOf(arquivado), em = dia(12, 20)).none { it.itens.isEmpty() })
    }

    @Test
    fun `o credito de estorno desconta do que ainda deve entrar, e a fatura nao passa de zero`() {
        val base = compra(dia(11, 21), -20_000)
        val credito = { valor: Long -> compra(dia(11, 5), -valor).copy(estornadaEm = dia(12, 5)) }

        // A primeira compra da casa passa a ser a de 05/11: 36 dias, R$ 200,00.
        val emParte = aberta(base, credito(22_000))!!
        assertEquals(2_000L, emParte.somaCentavos)
        assertEquals(0L, emParte.derivada.valorCentavos)
        assertEquals(2_000L - 5_000, emParte.projecao!!.valorCentavos)

        assertEquals(0L, aberta(base, credito(90_000))!!.noFluxo.valorCentavos)
    }

    @Test
    fun `cada cartao tem a sua media, e a lista segue em ordem de vencimento`() {
        val faturas = faturas(compra(dia(11, 21), -20_000, "xp"), compra(dia(11, 21), -40_000), cartoes = listOf(xp, nu))

        assertEquals(faturas.sortedBy { it.vencimento }, faturas)
        assertEquals(
            mapOf("fatura-nu-2026-12" to -2_000L, "fatura-xp-2027-01" to -1_000L, "fatura-nu-2027-01" to -2_000L),
            faturas.filter { it.projecao != null }.associate { it.id to it.projecao!!.porDiaCentavos },
        )
    }

    @Test
    fun `a fatura que ainda nao abriu conta a media no ciclo todo, com as parcelas que ja tem`() {
        // R$ 10,00 por dia. A de janeiro recebe as compras de 20/12 a 19/01: 31 dias.
        val base = compra(dia(11, 21), -20_000)
        val semCompra = faturas(base).last()
        assertEquals("fatura-nu-2027-01", semCompra.id)
        assertTrue(semCompra.itens.isEmpty())
        assertProjecao(-31_000, -1_000, 31, semCompra, cicloInteiro = true)
        assertEquals(-31_000L, semCompra.noFluxo.valorCentavos)

        val comParcela = faturas(base, compra(dia(12, 1), -9_000).copy(parcelas = 3)).first { it.id == "fatura-nu-2027-01" }
        assertEquals(-3_000L, comParcela.derivada.valorCentavos)
        assertEquals(-34_000L, comParcela.projecao!!.valorCentavos)
    }

    @Test
    fun `na vespera do fechamento so a fatura seguinte tem projecao`() {
        val faturas = faturas(compra(dia(11, 21), -29_000), em = dia(12, 19))

        assertEquals(listOf("fatura-nu-2026-12" to null, "fatura-nu-2027-01" to 31), faturas.map { it.id to it.projecao?.dias })
    }

    @Test
    fun `a projecao vai ate a que vence no fim do mes seguinte`() {
        val base = compra(dia(11, 21), -20_000, "xp")
        fun projetadas(em: LocalDate) = faturas(base, cartoes = listOf(xp), em = em).filter { it.projecao != null }.map { it.id }

        // A de fevereiro vence em 05/02: só entra quando janeiro chega.
        assertEquals(listOf("fatura-xp-2027-01"), projetadas(dia(12, 26)))
        assertTrue(projetadas(dia(12, 27)).isEmpty())
        // Em 28/12, ela é a que recebe as compras, e entra mesmo vencendo depois do mês seguinte.
        assertEquals(listOf("fatura-xp-2027-02"), projetadas(dia(12, 28)))
        assertEquals(listOf("fatura-xp-2027-02"), projetadas(dia(1, 10, 2027)))
    }
}
