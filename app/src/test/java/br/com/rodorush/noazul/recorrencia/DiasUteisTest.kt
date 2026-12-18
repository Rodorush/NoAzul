package br.com.rodorush.noazul.recorrencia

import java.time.LocalDate
import java.time.YearMonth
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DiasUteisTest {

    private fun dia(texto: String) = LocalDate.parse(texto)

    @Test
    fun `a pascoa cai no domingo certo`() {
        assertEquals(dia("2024-03-31"), DiasUteis.pascoa(2024))
        assertEquals(dia("2025-04-20"), DiasUteis.pascoa(2025))
        assertEquals(dia("2026-04-05"), DiasUteis.pascoa(2026))
        assertEquals(dia("2027-03-28"), DiasUteis.pascoa(2027))
        assertEquals(dia("2028-04-16"), DiasUteis.pascoa(2028))
    }

    // As listas de 2026 e 2027 são as do calendário de feriados nacionais da ANBIMA.
    @Test
    fun `os feriados de 2026 sao os do calendario bancario`() {
        val anbima = listOf(
            "2026-01-01", "2026-02-16", "2026-02-17", "2026-04-03", "2026-04-21", "2026-05-01", "2026-06-04",
            "2026-09-07", "2026-10-12", "2026-11-02", "2026-11-15", "2026-11-20", "2026-12-25",
        ).map(::dia).toSet()
        assertEquals(anbima, DiasUteis.feriados(2026))
    }

    @Test
    fun `os feriados de 2027 sao os do calendario bancario`() {
        val anbima = listOf(
            "2027-01-01", "2027-02-08", "2027-02-09", "2027-03-26", "2027-04-21", "2027-05-01", "2027-05-27",
            "2027-09-07", "2027-10-12", "2027-11-02", "2027-11-15", "2027-11-20", "2027-12-25",
        ).map(::dia).toSet()
        assertEquals(anbima, DiasUteis.feriados(2027))
    }

    @Test
    fun `o 20 de novembro e feriado nacional so desde 2024`() {
        assertFalse(dia("2023-11-20") in DiasUteis.feriados(2023))
        assertTrue(dia("2024-11-20") in DiasUteis.feriados(2024))
    }

    @Test
    fun `dia util e de segunda a sexta, fora os feriados`() {
        assertTrue(DiasUteis.ehDiaUtil(dia("2026-12-28")))
        assertFalse(DiasUteis.ehDiaUtil(dia("2026-12-25")))
        assertFalse(DiasUteis.ehDiaUtil(dia("2026-12-26")))
        assertFalse(DiasUteis.ehDiaUtil(dia("2026-12-27")))
        assertFalse(DiasUteis.ehDiaUtil(dia("2026-02-16")))
    }

    @Test
    fun `o enesimo dia util pula o fim de semana e os feriados`() {
        // 1/1/2027 é sexta e feriado: o 1º dia útil é a segunda, 4/1.
        assertEquals(dia("2027-01-04"), DiasUteis.enesimo(YearMonth.of(2027, 1), 1))
        assertEquals(dia("2027-01-08"), DiasUteis.enesimo(YearMonth.of(2027, 1), 5))
        // Carnaval em 16 e 17/2/2026.
        assertEquals(dia("2026-02-06"), DiasUteis.enesimo(YearMonth.of(2026, 2), 5))
        assertEquals(dia("2026-02-18"), DiasUteis.enesimo(YearMonth.of(2026, 2), 11))
        // Sexta-feira Santa em 3/4 e Tiradentes em 21/4/2026.
        assertEquals(dia("2026-04-06"), DiasUteis.enesimo(YearMonth.of(2026, 4), 3))
        assertEquals(dia("2026-04-22"), DiasUteis.enesimo(YearMonth.of(2026, 4), 14))
        // Corpus Christi em 4/6/2026.
        assertEquals(dia("2026-06-05"), DiasUteis.enesimo(YearMonth.of(2026, 6), 4))
        // Finados em 2/11 e Consciência Negra em 20/11/2026.
        assertEquals(dia("2026-11-09"), DiasUteis.enesimo(YearMonth.of(2026, 11), 5))
        assertEquals(dia("2026-11-23"), DiasUteis.enesimo(YearMonth.of(2026, 11), 14))
    }

    @Test
    fun `no mes com menos dias uteis vale o ultimo`() {
        // Fevereiro de 2026 tem 18 dias úteis, por causa do Carnaval.
        assertEquals(dia("2026-02-27"), DiasUteis.enesimo(YearMonth.of(2026, 2), 18))
        assertEquals(dia("2026-02-27"), DiasUteis.enesimo(YearMonth.of(2026, 2), 23))
    }
}
