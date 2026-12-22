package br.com.rodorush.noazul.lancamento

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DinheiroTest {

    @Test
    fun `o saldo le o sinal de menos no comeco, antes ou depois do real`() {
        assertEquals(123456L, Dinheiro.centavosComSinalDe("1.234,56"))
        assertEquals(-123456L, Dinheiro.centavosComSinalDe("-1.234,56"))
        assertEquals(-5000L, Dinheiro.centavosComSinalDe(" -R$ 50 "))
        assertEquals(-5000L, Dinheiro.centavosComSinalDe("R$ -50,00"))
        assertEquals(0L, Dinheiro.centavosComSinalDe("-0"))
        assertNull(Dinheiro.centavosComSinalDe("--50"))
        assertNull(Dinheiro.centavosComSinalDe("50-"))
        assertNull(Dinheiro.centavosComSinalDe("-"))
        assertNull(Dinheiro.centavosComSinalDe(""))
    }

    @Test
    fun `trocar o sinal poe e tira o menos, e o saldo continua valendo`() {
        assertEquals("-50,00", Dinheiro.trocarSinal("50,00"))
        assertEquals("50,00", Dinheiro.trocarSinal("-50,00"))
        assertEquals("-", Dinheiro.trocarSinal(""))
        assertEquals("", Dinheiro.trocarSinal("-"))
        for (texto in listOf("1.234,56", " 50", "R$ 50", "-R$ 50", "R$ -50,00")) {
            val saldo = Dinheiro.centavosComSinalDe(texto)!!
            assertEquals(-saldo, Dinheiro.centavosComSinalDe(Dinheiro.trocarSinal(texto)))
        }
    }

    @Test
    fun `le o valor com virgula decimal e ponto de milhar`() {
        assertEquals(123456L, Dinheiro.centavosDe("1.234,56"))
        assertEquals(123456789L, Dinheiro.centavosDe("1.234.567,89"))
        assertEquals(123456L, Dinheiro.centavosDe("1234,56"))
        assertEquals(1250L, Dinheiro.centavosDe("12,5"))
        assertEquals(1200L, Dinheiro.centavosDe("12,"))
        assertEquals(50L, Dinheiro.centavosDe(",5"))
    }

    @Test
    fun `o ponto unico com um ou dois digitos depois e decimal, e o resto e milhar`() {
        assertEquals(123456L, Dinheiro.centavosDe("1234.56"))
        assertEquals(1250L, Dinheiro.centavosDe("12.5"))
        assertEquals(123400L, Dinheiro.centavosDe("1.234"))
        assertEquals(123456700L, Dinheiro.centavosDe("1.234.567"))
    }

    @Test
    fun `aceita o prefixo de real e os espacos`() {
        assertEquals(1999L, Dinheiro.centavosDe(" R$ 19,99 "))
        assertEquals(0L, Dinheiro.centavosDe("0"))
        assertEquals(1200L, Dinheiro.centavosDe("12"))
    }

    @Test
    fun `recusa o que nao e valor`() {
        for (texto in listOf("", "  ", "abc", "-5", "1,234", "1,2,3", "12.34.5", "1.23,4", "12,345", "1e3", "R$")) {
            assertNull(texto, Dinheiro.centavosDe(texto))
        }
    }

    @Test
    fun `recusa valor grande demais para o Long`() {
        assertEquals(999_999_999_999_999L, Dinheiro.centavosDe("9999999999999,99"))
        assertNull(Dinheiro.centavosDe("99999999999999"))
    }

    @Test
    fun `formata em reais, com o sinal`() {
        assertEquals("R$ 1.234,56", Dinheiro.formatar(123456))
        assertEquals("-R$ 0,05", Dinheiro.formatar(-5))
    }

    @Test
    fun `o texto para editar vem sem sinal e sem milhar`() {
        assertEquals("1234,56", Dinheiro.paraEditar(-123456))
        assertEquals("0,05", Dinheiro.paraEditar(5))
    }
}
