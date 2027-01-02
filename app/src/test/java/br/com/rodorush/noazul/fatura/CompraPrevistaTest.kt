package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.lancamento.Origem
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

/** Que prevista se confirma está em `casos/compra-prevista.json`. Aqui fica o que a transação faz com o servidor. */
class CompraPrevistaTest {

    private val prevista = Compra("anuidade", "nu", LocalDate.of(2027, 1, 12), "Anuidade", -5_000, categoria = "casa", prevista = true)
    private val doBanco = Compra(
        "cap-x", "nu", LocalDate.of(2027, 1, 10), "LOJA EXEMPLO", -5_200, origem = Origem.CAPTURA, captura = "x", final = "1111",
    )

    private fun passo(gravada: Compra?, aviso: Compra?) = passoDaPrevista(gravada, aviso, prevista, doBanco)

    @Test
    fun `as duas como a tela as mostra se confirmam`() {
        assertEquals(PassoDaPrevista.GRAVAR, passo(prevista, doBanco))
    }

    @Test
    fun `a que mudou ou saiu em outro aparelho nao se confirma`() {
        assertEquals(PassoDaPrevista.MUDOU, passo(prevista.copy(valorCentavos = -6_000), doBanco))
        assertEquals(PassoDaPrevista.MUDOU, passo(prevista.copy(prevista = false), doBanco))
        assertEquals(PassoDaPrevista.MUDOU, passo(prevista, doBanco.copy(categoria = "lazer")))
        assertEquals(PassoDaPrevista.MUDOU, passo(prevista, null))
        assertEquals(PassoDaPrevista.MUDOU, passo(null, doBanco))
        assertEquals(PassoDaPrevista.MUDOU, passo(null, null))
    }

    @Test
    fun `a tentativa que gravou sem a resposta chegar conta como feita`() {
        assertEquals(PassoDaPrevista.JA_FEITA, passo(null, comPrevista(doBanco, prevista)))
    }
}
