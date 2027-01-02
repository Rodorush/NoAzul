package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.lancamento.Origem
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ValidacaoCompraTest {

    private val base = Cadastros(
        cartoes = listOf(
            Cartao("nu", "Nubank", "p1", "corrente", 20, 28),
            Cartao("velho", "Velho", "p1", "corrente", 5, 12, arquivada = true),
        ),
        categorias = listOf(Categoria("transporte", "Transporte")),
    )

    private val hoje = LocalDate.of(2026, 12, 18)

    private val compra = Compra("", "nu", LocalDate.of(2026, 12, 18), "Mercado", -12_345)

    private fun validar(c: Compra, original: Compra? = null) = ValidacaoCompra.validar(c, base, original, hoje)

    @Test
    fun `aceita a compra a vista e a parcelada, com ou sem categoria`() {
        assertNull(validar(compra))
        assertNull(validar(compra.copy(parcelas = 12, categoria = "transporte")))
        assertNull(validar(compra.copy(parcelas = 48)))
        assertNull(validar(compra.copy(parcelas = 2, valorCentavos = -2)))
    }

    @Test
    fun `a descricao tem de 1 a 200 caracteres`() {
        assertEquals(ErroCompra.DESCRICAO_VAZIA, validar(compra.copy(descricao = " ")))
        assertEquals(ErroCompra.DESCRICAO_LONGA, validar(compra.copy(descricao = "d".repeat(201))))
    }

    @Test
    fun `o valor e negativo`() {
        assertEquals(ErroCompra.VALOR_INVALIDO, validar(compra.copy(valorCentavos = 0)))
        assertEquals(ErroCompra.VALOR_INVALIDO, validar(compra.copy(valorCentavos = 100)))
    }

    @Test
    fun `as parcelas vao de 1 a 48, com pelo menos um centavo cada`() {
        assertEquals(ErroCompra.PARCELAS_INVALIDAS, validar(compra.copy(parcelas = 0)))
        assertEquals(ErroCompra.PARCELAS_INVALIDAS, validar(compra.copy(parcelas = 49)))
        assertEquals(ErroCompra.PARCELAS_INVALIDAS, validar(compra.copy(parcelas = 3, valorCentavos = -2)))
    }

    @Test
    fun `o cartao e da casa, e o arquivado so vale na compra que ja era dele`() {
        assertEquals(ErroCompra.CARTAO_INVALIDO, validar(compra.copy(cartao = "nao-existe")))
        assertEquals(ErroCompra.CARTAO_INVALIDO, validar(compra.copy(cartao = "velho")))
        val antiga = compra.copy(id = "c1", cartao = "velho")
        assertNull(validar(antiga.copy(valorCentavos = -1), antiga))
    }

    @Test
    fun `a categoria tem de existir`() {
        assertEquals(ErroCompra.CATEGORIA_INVALIDA, validar(compra.copy(categoria = "nao-existe")))
    }

    @Test
    fun `o app grava so a compra manual`() {
        assertEquals(ErroCompra.ORIGEM_INVALIDA, validar(compra.copy(origem = Origem.IMPORT)))
        val importada = compra.copy(id = "c1", origem = Origem.IMPORT)
        assertEquals(ErroCompra.ORIGEM_INVALIDA, validar(importada.copy(origem = Origem.MANUAL), importada))
        assertEquals(ErroCompra.ORIGEM_INVALIDA, validar(compra.copy(origem = Origem.CAPTURA, captura = "x1")))
    }

    @Test
    fun `o estorno e do dia da compra em diante`() {
        for (original in listOf(compra.copy(id = "c1"), compra.copy(id = "cap-x1", origem = Origem.CAPTURA, captura = "x1"))) {
            assertNull(validar(original.copy(estornadaEm = original.data), original))
            assertNull(validar(original, original.copy(estornadaEm = original.data)))
            assertEquals(
                ErroCompra.ESTORNO_ANTES_DA_COMPRA,
                validar(original.copy(estornadaEm = original.data.minusDays(1)), original),
            )
        }
    }

    @Test
    fun `na compra do push muda so a categoria, o estorno e a marca da media`() {
        val doPush = compra.copy(id = "cap-x1", origem = Origem.CAPTURA, captura = "x1")
        assertNull(validar(doPush.copy(categoria = "transporte"), doPush))
        assertNull(validar(doPush.copy(categoria = null), doPush.copy(categoria = "transporte")))
        assertNull(validar(doPush.copy(foraDaMedia = true), doPush))
        assertEquals(ErroCompra.ORIGEM_INVALIDA, validar(doPush.copy(valorCentavos = -1), doPush))
        assertEquals(ErroCompra.ORIGEM_INVALIDA, validar(doPush.copy(parcelas = 2), doPush))
        assertEquals(ErroCompra.ORIGEM_INVALIDA, validar(doPush.copy(origem = Origem.MANUAL, captura = null), doPush))
        assertEquals(ErroCompra.CATEGORIA_INVALIDA, validar(doPush.copy(categoria = "nao-existe"), doPush))
    }
}
