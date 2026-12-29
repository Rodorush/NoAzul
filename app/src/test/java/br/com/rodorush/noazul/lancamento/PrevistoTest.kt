package br.com.rodorush.noazul.lancamento

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class PrevistoTest {
    private val luz = Lancamento(
        id = "luz", data = LocalDate.of(2027, 1, 12), descricao = "Luz", valorCentavos = -15_000,
        status = StatusLancamento.PREVISTO, natureza = Natureza.DESPESA, origem = Origem.MANUAL, conta = "corrente",
    )
    private val fatura = luz.copy(id = "fatura-azul-2027-01", natureza = Natureza.FATURA, cartao = "azul")

    @Test
    fun `so se confirma o que ainda esta previsto, com o valor que a tela mostra`() {
        // A descrição mudada em outro aparelho não impede: só a marca é gravada.
        assertEquals(PassoDoConfirmar.GRAVAR, passoDoConfirmar(existe = true, luz.copy(descricao = "Luz de casa"), luz))
        assertEquals(PassoDoConfirmar.JA_FEITO, passoDoConfirmar(existe = true, confirmado(luz), luz))
        val mudados = listOf(luz.copy(status = StatusLancamento.REALIZADO), luz.copy(valorCentavos = -35_000), null)
        mudados.forEach { assertEquals(PassoDoConfirmar.MUDOU, passoDoConfirmar(existe = true, it, luz)) }
        assertEquals(PassoDoConfirmar.MUDOU, passoDoConfirmar(existe = false, null, luz))
    }

    @Test
    fun `a fatura so se grava sem documento, e a paga ou com outro valor fica como esta`() {
        assertEquals(PassoDoConfirmar.GRAVAR, passoDoConfirmar(existe = false, null, fatura))
        assertEquals(PassoDoConfirmar.JA_FEITO, passoDoConfirmar(existe = true, fatura, fatura))
        val mudadas = listOf(fatura.copy(status = StatusLancamento.REALIZADO), fatura.copy(valorCentavos = -99_000), null)
        mudadas.forEach { assertEquals(PassoDoConfirmar.MUDOU, passoDoConfirmar(existe = true, it, fatura)) }
    }
}
