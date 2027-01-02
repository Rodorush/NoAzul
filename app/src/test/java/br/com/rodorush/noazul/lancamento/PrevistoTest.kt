package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.Faturas
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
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
    fun `a edicao atrasada so vale por cima do que ainda esta previsto`() {
        assertTrue(aindaPrevisto(luz.copy(valorCentavos = -16_000, valorConfirmado = true)))
        listOf(luz.copy(status = StatusLancamento.REALIZADO), null).forEach { assertFalse(aindaPrevisto(it)) }
    }

    @Test
    fun `a fatura que fecha com a tela aberta so tem o tique depois de perder a prevista`() {
        val azul = Cartao("azul", "Azul", "p1", contaDebito = "corrente", diaFechamento = 20, diaVencimento = 28)
        val fechamento = LocalDate.of(2027, 1, 20)
        val feita = Compra("a", "azul", LocalDate.of(2027, 1, 8), "Loja", -5_000)
        val prevista = feita.copy(id = "p", data = fechamento.minusDays(1), prevista = true)
        fun lidaEm(dia: LocalDate) = Faturas.de(listOf(feita, prevista), listOf(azul), emptyList(), dia).first()

        val daVespera = lidaEm(fechamento.minusDays(1))
        assertTrue(daVespera.projetada)
        assertFalse(podeRealizar(daVespera.noFluxo, daVespera, fechamento))
        val noDia = lidaEm(fechamento)
        assertTrue(podeRealizar(noDia.noFluxo, noDia, fechamento))
    }

    @Test
    fun `a fatura so se grava sem documento, e a paga ou com outro valor fica como esta`() {
        assertEquals(PassoDoConfirmar.GRAVAR, passoDoConfirmar(existe = false, null, fatura))
        assertEquals(PassoDoConfirmar.JA_FEITO, passoDoConfirmar(existe = true, fatura, fatura))
        val mudadas = listOf(fatura.copy(status = StatusLancamento.REALIZADO), fatura.copy(valorCentavos = -99_000), null)
        mudadas.forEach { assertEquals(PassoDoConfirmar.MUDOU, passoDoConfirmar(existe = true, it, fatura)) }
    }
}
