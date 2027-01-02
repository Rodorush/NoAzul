package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.lancamento.Origem
import com.google.firebase.firestore.FieldValue
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class CamposParaJuntarTest {

    private val dia = LocalDate.of(2026, 12, 10)
    private val compra = Compra("cap-x", "nu", dia, "Loja", -500, origem = Origem.CAPTURA, captura = "x")

    @Test
    fun `sem mexer no estorno, ele fica fora da gravacao, e o do servidor continua`() {
        for (c in listOf(compra, compra.copy(estornadaEm = dia), compra.copy(origem = Origem.MANUAL, captura = null))) {
            assertFalse("estornadaEm" in camposParaJuntar(c, manterEstorno = true))
        }
    }

    @Test
    fun `o estorno marcado vai, e o tirado sai do documento`() {
        assertEquals("2026-12-10", camposParaJuntar(compra.copy(estornadaEm = dia), manterEstorno = false)["estornadaEm"])
        assertEquals(FieldValue.delete(), camposParaJuntar(compra, manterEstorno = false)["estornadaEm"])
    }

    @Test
    fun `a categoria tirada sai do documento, com o estorno mantido ou nao`() {
        for (manter in listOf(true, false)) {
            assertEquals(FieldValue.delete(), camposParaJuntar(compra, manter)["categoria"])
            assertEquals("casa", camposParaJuntar(compra.copy(categoria = "casa"), manter)["categoria"])
        }
    }

    @Test
    fun `a marca da media posta vai, e a tirada sai do documento, com o estorno mantido ou nao`() {
        for (manter in listOf(true, false)) {
            assertEquals(true, camposParaJuntar(compra.copy(foraDaMedia = true), manter)["foraDaMedia"])
            assertEquals(FieldValue.delete(), camposParaJuntar(compra, manter)["foraDaMedia"])
        }
    }

    @Test
    fun `o final tirado sai da compra a mao, e na do push o campo fica como o aviso o gravou`() {
        val manual = compra.copy(origem = Origem.MANUAL, captura = null)
        for (manter in listOf(true, false)) {
            assertEquals("1111", camposParaJuntar(manual.copy(final = "1111"), manter)["final"])
            assertEquals(FieldValue.delete(), camposParaJuntar(manual, manter)["final"])
            // A regra do Firestore recusa a gravação que mexe no final do push, até para apagar o que não há.
            assertFalse("final" in camposParaJuntar(compra, manter))
            // O desfazer recria a compra com ele.
            assertEquals("1111", camposParaJuntar(compra.copy(final = "1111"), manter)["final"])
        }
    }

    @Test
    fun `a marca de prevista sai da compra a mao que o banco cobrou, e a prevista perde o estorno`() {
        val manual = compra.copy(origem = Origem.MANUAL, captura = null)
        for (manter in listOf(true, false)) {
            assertEquals(FieldValue.delete(), camposParaJuntar(manual, manter)["prevista"])
            val prevista = camposParaJuntar(manual.copy(prevista = true), manter)
            assertEquals(true, prevista["prevista"])
            assertEquals(FieldValue.delete(), prevista["estornadaEm"])
            // Na do push, a regra do Firestore recusa o campo.
            assertFalse("prevista" in camposParaJuntar(compra, manter))
        }
    }
}
