package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cartao
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class OndeCaiuTest {

    /** Fecha no dia 20 e vence no 28 do mesmo mês. Hoje é 18/12, e a aberta é a de dezembro. */
    private val cartoes = listOf(Cartao("nu", "Nubank", "p1", "corrente", 20, 28))
    private val hoje = LocalDate.of(2026, 12, 18)
    private val feira = Compra("", "nu", LocalDate.of(2026, 12, 10), "Feira", -1_000)
    private val deJaneiro = LocalDate.of(2027, 1, 28)

    private fun onde(compra: Compra, original: Compra? = null) = ondeCaiu(compra, original, cartoes, hoje)

    @Test
    fun `na fatura aberta nao ha o que dizer`() {
        assertNull(onde(feira))
        assertNull(onde(feira.copy(cartao = "nao-existe")))
        // A prevista atrasada conta hoje.
        assertNull(onde(feira.copy(data = LocalDate.of(2026, 11, 10), prevista = true)))
    }

    @Test
    fun `fora da aberta, diz o cartao, o vencimento e o que a compra e`() {
        val futura = feira.copy(data = LocalDate.of(2026, 12, 20), prevista = true)
        assertEquals(OndeCaiu("Nubank", deJaneiro, parcelada = false, prevista = true), onde(futura))
        assertEquals(OndeCaiu("Nubank", deJaneiro, parcelada = true, prevista = true), onde(futura.copy(parcelas = 3)))
        // 28/11/2026 é sábado.
        val antiga = feira.copy(data = LocalDate.of(2026, 11, 10))
        assertEquals(OndeCaiu("Nubank", LocalDate.of(2026, 11, 30), parcelada = false, prevista = false), onde(antiga))
    }

    @Test
    fun `a editada so diz quando troca de fatura`() {
        val antiga = feira.copy(data = LocalDate.of(2026, 11, 10))
        assertNull(onde(antiga.copy(categoria = "mercado"), antiga))
        assertNull(onde(feira, antiga))
        assertEquals(LocalDate.of(2026, 11, 30), onde(antiga, feira)?.vencimento)
    }
}
