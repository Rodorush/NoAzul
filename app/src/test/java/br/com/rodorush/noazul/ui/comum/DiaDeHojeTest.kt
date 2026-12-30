package br.com.rodorush.noazul.ui.comum

import java.time.LocalDate
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class DiaDeHojeTest {

    @Test
    fun `o dia vira com a tela aberta, e fora dela ninguem confere ate a volta`() = runTest(UnconfinedTestDispatcher()) {
        val primeiro = LocalDate.of(2026, 12, 31)
        var hoje = primeiro
        var consultas = 0
        val dia = backgroundScope.diaDeHoje(paradaMs = 5_000) { hoje.also { consultas++ } }
        val vistos = mutableListOf<LocalDate>()
        val tela = backgroundScope.launch { dia.collect { vistos += it } }

        advanceTimeBy(10 * INTERVALO_DO_DIA_MS)
        assertEquals(listOf(primeiro), vistos)

        hoje = primeiro.plusDays(1)
        advanceTimeBy(INTERVALO_DO_DIA_MS)
        assertEquals(listOf(primeiro, primeiro.plusDays(1)), vistos)

        tela.cancelAndJoin()
        advanceTimeBy(5_001)
        val ateSair = consultas
        hoje = primeiro.plusDays(2)
        advanceTimeBy(10 * INTERVALO_DO_DIA_MS)
        assertEquals(ateSair, consultas)

        backgroundScope.launch { dia.collect {} }
        assertEquals(primeiro.plusDays(2), dia.value)
    }
}
