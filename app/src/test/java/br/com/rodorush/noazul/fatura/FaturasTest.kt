package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import java.time.YearMonth
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FaturasTest {

    /** Só a prevista atrasada olha o dia, e ela está em `casos/faturas.json`. */
    private val hoje = LocalDate.of(2026, 12, 15)

    /** Fecha no dia 20 e vence no 28 do mesmo mês. */
    private val nu = cartao("nu", "Nubank", fechamento = 20, vencimento = 28)

    /** Fecha no dia 28 e vence no 5 do mês seguinte. */
    private val xp = cartao("xp", "XP", fechamento = 28, vencimento = 5)

    private fun cartao(id: String, nome: String, fechamento: Int, vencimento: Int) =
        Cartao(id, nome, "p1", contaDebito = "corrente", diaFechamento = fechamento, diaVencimento = vencimento)

    private fun dia(ano: Int, mes: Int, dia: Int) = LocalDate.of(ano, mes, dia)

    private fun mes(ano: Int, mes: Int) = YearMonth.of(ano, mes)

    @Test
    fun `a compra antes do fechamento cai na fatura dele, e a do dia em diante na seguinte`() {
        assertEquals(mes(2026, 12), Faturas.mesDaCompra(nu, dia(2026, 12, 19)))
        assertEquals(mes(2027, 1), Faturas.mesDaCompra(nu, dia(2026, 12, 20)))
        assertEquals(mes(2027, 1), Faturas.mesDaCompra(nu, dia(2026, 12, 21)))
        assertEquals(dia(2026, 12, 20), Faturas.fechamento(nu, mes(2026, 12)))
    }

    @Test
    fun `com o vencimento antes do fechamento, a fatura vence no mes seguinte`() {
        assertEquals(mes(2027, 1), Faturas.mesDaCompra(xp, dia(2026, 12, 27)))
        assertEquals(mes(2027, 2), Faturas.mesDaCompra(xp, dia(2026, 12, 28)))
        assertEquals(mes(2027, 2), Faturas.mesDaCompra(xp, dia(2027, 1, 5)))
        assertEquals(dia(2026, 12, 28), Faturas.fechamento(xp, mes(2027, 1)))
        assertEquals(dia(2027, 1, 5), Faturas.vencimento(xp, mes(2027, 1)))
    }

    @Test
    fun `o dia 31 cai no ultimo dia do mes mais curto`() {
        val fim = cartao("fim", "Fim", fechamento = 31, vencimento = 10)
        assertEquals(mes(2027, 3), Faturas.mesDaCompra(fim, dia(2027, 2, 27)))
        assertEquals(mes(2027, 4), Faturas.mesDaCompra(fim, dia(2027, 2, 28)))
        assertEquals(dia(2027, 2, 28), Faturas.fechamento(fim, mes(2027, 3)))
        assertEquals(mes(2027, 5), Faturas.mesDaCompra(fim, dia(2027, 4, 29)))
        assertEquals(mes(2027, 6), Faturas.mesDaCompra(fim, dia(2027, 4, 30)))

        val venceNo31 = cartao("v31", "V31", fechamento = 25, vencimento = 31)
        assertEquals(dia(2027, 4, 30), Faturas.vencimento(venceNo31, mes(2027, 4)))
        // 28/02/2027 é domingo.
        assertEquals(dia(2027, 3, 1), Faturas.vencimento(venceNo31, mes(2027, 2)))
    }

    @Test
    fun `o vencimento fora de dia util passa para o dia util seguinte`() {
        // 28/11/2026 é sábado.
        assertEquals(dia(2026, 11, 30), Faturas.vencimento(nu, mes(2026, 11)))
        // 25/12/2026 é sexta, Natal, e o fim de semana vem depois.
        assertEquals(dia(2026, 12, 28), Faturas.vencimento(cartao("n", "N", fechamento = 18, vencimento = 25), mes(2026, 12)))
        // 08/02/2027 e 09/02/2027 são a segunda e a terça de Carnaval.
        assertEquals(dia(2027, 2, 10), Faturas.vencimento(cartao("c", "C", fechamento = 1, vencimento = 8), mes(2027, 2)))
    }

    @Test
    fun `a parcelada poe uma parcela em cada fatura seguida, com o resto na primeira`() {
        val tres = Compra("p", "nu", dia(2026, 12, 10), "Geladeira", -10_000, parcelas = 3)
        assertEquals(
            listOf(
                mes(2026, 12) to ItemDaFatura(tres, 1, -3_334),
                mes(2027, 1) to ItemDaFatura(tres, 2, -3_333),
                mes(2027, 2) to ItemDaFatura(tres, 3, -3_333),
            ),
            Faturas.parcelas(tres, nu),
        )
        val quatro = Compra("q", "nu", dia(2026, 12, 20), "Sofá", -10_002, parcelas = 4)
        val parcelas = Faturas.parcelas(quatro, nu)
        assertEquals(listOf(-2_502L, -2_500L, -2_500L, -2_500L), parcelas.map { it.second.valorCentavos })
        assertEquals(mes(2027, 1), parcelas.first().first)
        assertEquals(-10_002L, parcelas.sumOf { it.second.valorCentavos })
    }

    @Test
    fun `as faturas juntam as parcelas por cartao e mes, e a gravada toma o lugar da soma`() {
        val feira = Compra("c1", "nu", dia(2026, 12, 10), "Feira", -10_000)
        val farmacia = Compra("c2", "nu", dia(2026, 12, 18), "Farmácia", -2_000)
        val parcelada = Compra("c3", "nu", dia(2026, 11, 15), "Curso", -3_000, parcelas = 3)
        val noXp = Compra("c4", "xp", dia(2026, 12, 1), "Mercado", -5_000)
        val orfa = Compra("c5", "nao-existe", dia(2026, 12, 1), "Órfã", -1_000)
        val gravada = Lancamento(
            "fatura-nu-2027-01", dia(2027, 1, 20), "Fatura Nubank", -9_999, StatusLancamento.REALIZADO,
            Natureza.FATURA, conta = "corrente", cartao = "nu",
        )
        val semCompras = gravada.copy(id = "fatura-xp-2027-03", cartao = "xp", status = StatusLancamento.PREVISTO)
        val importada = gravada.copy(id = "imp-9", cartao = null, origem = Origem.IMPORT)
        val idTorto = gravada.copy(id = "fatura-nu-2027-1")
        val deOutroCartao = gravada.copy(id = "fatura-nao-existe-2027-01", cartao = "nao-existe")

        val faturas = Faturas.de(
            listOf(feira, farmacia, parcelada, noXp, orfa),
            listOf(nu, xp),
            listOf(gravada, semCompras, importada, idTorto, deOutroCartao),
            hoje,
        )

        assertEquals(
            listOf("fatura-nu-2026-11", "fatura-nu-2026-12", "fatura-xp-2027-01", "fatura-nu-2027-01", "fatura-xp-2027-03"),
            faturas.map { it.id },
        )
        val dezembro = faturas[1]
        assertEquals(listOf("c3", "c1", "c2"), dezembro.itens.map { it.compra.id })
        assertEquals(-13_000L, dezembro.somaCentavos)
        assertNull(dezembro.gravada)
        assertEquals(
            Lancamento(
                "fatura-nu-2026-12", dia(2026, 12, 28), "Fatura Nubank", -13_000, StatusLancamento.PREVISTO,
                Natureza.FATURA, Origem.MANUAL, conta = "corrente", cartao = "nu",
            ),
            dezembro.lancamento,
        )
        assertEquals(dia(2026, 11, 30), faturas[0].vencimento)

        val janeiro = faturas[3]
        assertEquals(gravada, janeiro.gravada)
        assertEquals(gravada, janeiro.lancamento)
        assertEquals(listOf(3), janeiro.itens.map { it.parcela })
        assertEquals(-1_000L, janeiro.somaCentavos)

        val marco = faturas[4]
        assertTrue(marco.itens.isEmpty())
        assertEquals(semCompras, marco.lancamento)
        assertEquals(dia(2027, 2, 28), marco.fechamento)
    }

    @Test
    fun `o cartao arquivado continua com as faturas das compras dele`() {
        val arquivado = nu.copy(arquivada = true)
        val faturas = Faturas.de(listOf(Compra("c1", "nu", dia(2026, 12, 10), "Feira", -100)), listOf(arquivado), emptyList(), hoje)
        assertEquals(listOf("fatura-nu-2026-12"), faturas.map { it.id })
    }

    private fun itens(compra: Compra) = Faturas.itens(compra, nu).map { (mes, i) -> Triple(mes, i.valorCentavos, i.situacao) }

    @Test
    fun `a compra estornada antes do fechamento fica riscada e sai da soma`() {
        val feira = Compra("c1", "nu", dia(2026, 12, 10), "Feira", -10_000, estornadaEm = dia(2026, 12, 19))
        assertEquals(listOf(Triple(mes(2026, 12), -10_000L, SituacaoDoItem.RISCADO)), itens(feira))

        val farmacia = Compra("c2", "nu", dia(2026, 12, 18), "Farmácia", -2_000)
        val fatura = Faturas.de(listOf(feira, farmacia), listOf(nu), emptyList(), hoje).single()
        assertEquals(listOf("c1", "c2"), fatura.itens.map { it.compra.id })
        assertEquals(-2_000L, fatura.somaCentavos)
        assertEquals(-2_000L, fatura.lancamento.valorCentavos)

        // A fatura só com a compra estornada continua à vista, em zero.
        assertEquals(0L, Faturas.de(listOf(feira), listOf(nu), emptyList(), hoje).single().lancamento.valorCentavos)
    }

    @Test
    fun `do fechamento em diante, a compra continua cobrada, e o estorno vira credito na fatura aberta`() {
        val feira = Compra("c1", "nu", dia(2026, 12, 10), "Feira", -10_000, estornadaEm = dia(2026, 12, 20))
        assertEquals(
            listOf(
                Triple(mes(2026, 12), -10_000L, SituacaoDoItem.COBRADO),
                Triple(mes(2027, 1), 10_000L, SituacaoDoItem.CREDITO),
            ),
            itens(feira),
        )

        val livro = Compra("c2", "nu", dia(2026, 12, 21), "Livro", -15_000)
        val (dezembro, janeiro) = Faturas.de(listOf(livro, feira), listOf(nu), emptyList(), hoje)
        assertEquals(-10_000L, dezembro.somaCentavos)
        assertEquals(-5_000L, janeiro.somaCentavos)
        // O crédito entra na ordem pelo dia do estorno.
        assertEquals(listOf("c1", "c2"), janeiro.itens.map { it.compra.id })
        assertEquals(dia(2026, 12, 20), janeiro.itens.first().data)
    }

    @Test
    fun `o credito que passa das compras deixa a fatura em zero`() {
        val feira = Compra("c1", "nu", dia(2026, 12, 10), "Feira", -10_000, estornadaEm = dia(2027, 1, 5))
        val janeiro = Faturas.de(listOf(feira), listOf(nu), emptyList(), hoje).last()
        assertEquals(10_000L, janeiro.somaCentavos)
        assertEquals(0L, janeiro.lancamento.valorCentavos)
    }

    @Test
    fun `na parcelada, o credito junta as parcelas ja cobradas, e as outras ficam riscadas`() {
        val curso = Compra("c1", "nu", dia(2026, 11, 15), "Curso", -10_000, parcelas = 4, estornadaEm = dia(2026, 12, 22))
        assertEquals(
            listOf(
                Triple(mes(2026, 11), -2_500L, SituacaoDoItem.COBRADO),
                Triple(mes(2026, 12), -2_500L, SituacaoDoItem.COBRADO),
                Triple(mes(2027, 1), -2_500L, SituacaoDoItem.RISCADO),
                Triple(mes(2027, 2), -2_500L, SituacaoDoItem.RISCADO),
                Triple(mes(2027, 1), 5_000L, SituacaoDoItem.CREDITO),
            ),
            itens(curso),
        )
        val faturas = Faturas.de(listOf(curso), listOf(nu), emptyList(), hoje)
        assertEquals(0L, faturas.sumOf { it.somaCentavos })
    }

    @Test
    fun `a fatura recebe compras ate a vespera do fechamento`() {
        val fatura = Faturas.de(listOf(Compra("c1", "nu", dia(2026, 12, 10), "Feira", -100)), listOf(nu), emptyList(), hoje).single()
        assertTrue(fatura.aberta(dia(2026, 12, 19)))
        assertFalse(fatura.aberta(dia(2026, 12, 20)))
    }
}
