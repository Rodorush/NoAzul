package br.com.rodorush.noazul.sugestao

import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SugestaoDeCategoriaTest {

    private val dia = LocalDate.of(2026, 12, 1)
    private val transporte = Categoria("transporte", "Transporte")
    private val taxi = Categoria("taxi", "Táxi", mae = "transporte")
    private val pedagio = Categoria("pedagio", "Pedágio", mae = "transporte")
    private val lazer = Categoria("lazer", "Lazer")
    private val categorias = listOf(transporte, taxi, pedagio, lazer)

    private fun gasto(descricao: String, categoria: String?, dias: Long = 0) = Lancamento(
        id = "l-$descricao-$dias",
        data = dia.plusDays(dias),
        descricao = descricao,
        valorCentavos = -1_000,
        status = StatusLancamento.REALIZADO,
        natureza = Natureza.DESPESA,
        origem = Origem.CAPTURA,
        categoria = categoria,
    )

    private fun compra(descricao: String, categoria: String?, dias: Long = 0) =
        Compra("c-$descricao-$dias", "cartao", dia.plusDays(dias), descricao, -1_000, categoria = categoria)

    /** O que o app sugere na "Loja" depois destes usos dela, do mais antigo para o mais recente. */
    private fun depoisDe(vararg usos: String, com: List<Categoria> = categorias): String? =
        SugestaoDeCategoria.de(usos.mapIndexed { i, c -> gasto("Loja", c, i.toLong()) }, emptyList(), com, NomesDosLugares()).paraCompra("Loja")

    @Test
    fun `o lugar nao depende de acento, maiuscula nem espaco`() {
        assertEquals("PADARIA SAO JOAO", lugarDe("  Padaria  São João "))
        assertEquals(lugarDe("PADARIA SAO JOAO"), lugarDe("Padaria São João"))
    }

    @Test
    fun `o que os bancos poem em volta do nome sai`() {
        assertEquals("STREAMING", lugarDe("DL*Streaming X4AB7"))
        assertEquals("CARONAS", lugarDe("DL *Caronas"))
        assertEquals("MODAS EXEMPLO", lugarDe("MP *Modas Exemplo"))
        assertEquals("CARONAS", lugarDe("Caronas CARONAS * PENDING"))
        assertEquals("ETIQUETA TAG", lugarDe("ETIQUETA Tag 3ABC1D"))
    }

    @Test
    fun `o nome que e do lugar fica`() {
        // O número da filial, o código sozinho e a palavra que não é da cobrança.
        assertEquals("AUTO POSTO 15", lugarDe("AUTO POSTO 15"))
        assertEquals("POSTO 12345", lugarDe("POSTO 12345"))
        assertEquals("LOJA CENTRO", lugarDe("LOJA CENTRO"))
        assertEquals("CONVENIENCIA15", lugarDe("CONVENIENCIA15"))
        assertEquals("LOJA CENTRO15", lugarDe("LOJA CENTRO15"))
        assertEquals("A1B2C", lugarDe("A1B2C"))
        assertEquals("DL*", lugarDe("DL*"))
        assertEquals("DLOCAL MODAS", lugarDe("DLocal Modas"))
        assertEquals("BAR DO BAR", lugarDe("Bar do Bar"))
        assertNotEquals(lugarDe("MERCADO LOJA 61"), lugarDe("MERCADO LOJA 62"))
    }

    @Test
    fun `o nome do lugar sai limpo, com os acentos e as maiusculas dele`() {
        assertEquals("Streaming", nomeDoLugar("DL*Streaming X4AB7"))
        assertEquals("Caronas", nomeDoLugar(" Caronas CARONAS * PENDING"))
        assertEquals("Açaí da Praça", nomeDoLugar("Mp *Açaí  da Praça"))
        assertEquals("LOJA CENTRO15", nomeDoLugar("LOJA CENTRO15"))
        assertEquals("DL*", nomeDoLugar("DL*"))
    }

    @Test
    fun `sugere a subcategoria em que o lugar sempre caiu`() {
        assertEquals("taxi", depoisDe("taxi"))
        assertEquals("taxi", depoisDe("taxi", "taxi", "taxi"))
        assertEquals("lazer", depoisDe("lazer", "lazer"))
    }

    @Test
    fun `com subcategorias diferentes da mesma categoria, sugere so a categoria`() {
        assertEquals("transporte", depoisDe("taxi", "pedagio"))
        assertEquals("transporte", depoisDe("taxi", "transporte"))
    }

    @Test
    fun `com categorias diferentes, nao sugere nada`() {
        assertNull(depoisDe("taxi", "lazer"))
        assertNull(depoisDe("transporte", "lazer"))
    }

    @Test
    fun `contam so os cinco usos mais recentes`() {
        assertNull(depoisDe("lazer", "taxi", "taxi", "taxi", "taxi"))
        assertEquals("taxi", depoisDe("lazer", "taxi", "taxi", "taxi", "taxi", "taxi"))
        assertEquals("taxi", depoisDe("transporte", "transporte", "taxi", "taxi", "taxi", "taxi", "taxi"))
    }

    @Test
    fun `a arquivada nao e sugerida, e a subcategoria da lugar a categoria dela`() {
        val semTaxi = listOf(transporte, taxi.copy(arquivada = true), lazer)
        assertEquals("transporte", depoisDe("taxi", com = semTaxi))
        assertNull(depoisDe("taxi", com = listOf(transporte.copy(arquivada = true), taxi.copy(arquivada = true))))
        assertNull(depoisDe("lazer", com = listOf(lazer.copy(arquivada = true))))
        assertNull(depoisDe("taxi", "pedagio", com = listOf(transporte.copy(arquivada = true), taxi, pedagio)))
    }

    @Test
    fun `a categoria que a casa nao tem nao ensina nada`() {
        assertNull(depoisDe("sumiu"))
        assertEquals("taxi", depoisDe("taxi", "sumiu"))
    }

    @Test
    fun `a compra e a despesa aprendem juntas`() {
        val sugestao = SugestaoDeCategoria.de(
            listOf(gasto("Padaria", "lazer")),
            listOf(compra("DL *Caronas", "taxi")),
            categorias,
            NomesDosLugares(),
        )
        assertEquals("lazer", sugestao.para(compra("PADARIA", null)))
        assertEquals("taxi", sugestao.para(gasto("Caronas", null)))
        assertNull(sugestao.para(compra("Livraria", null)))
        assertNull(sugestao.paraCompra(""))
    }

    @Test
    fun `o que entra e o que sai aprendem separados`() {
        val receita = gasto("Fulano", "lazer").copy(id = "r", valorCentavos = 1_000, natureza = Natureza.RECEITA)
        val sugestao = SugestaoDeCategoria.de(listOf(receita), emptyList(), categorias, NomesDosLugares())

        assertEquals("lazer", sugestao.para(receita.copy(id = "r2", categoria = null)))
        assertNull(sugestao.para(gasto("Fulano", null)))
        assertNull(sugestao.para(compra("Fulano", null)))
    }

    @Test
    fun `o que ja tem categoria nao recebe outra`() {
        val sugestao = SugestaoDeCategoria.de(listOf(gasto("Loja", "taxi")), emptyList(), categorias, NomesDosLugares())
        assertNull(sugestao.para(gasto("Loja", "lazer")))
        assertNull(sugestao.para(compra("Loja", "lazer")))
    }

    @Test
    fun `a transferencia e a fatura nem ensinam nem recebem`() {
        val transferencia = gasto("Loja", "lazer", 9).copy(natureza = Natureza.TRANSFERENCIA, conta = "a", contraConta = "b")
        val fatura = gasto("Loja", "lazer", 8).copy(natureza = Natureza.FATURA)
        assertNull(SugestaoDeCategoria.de(listOf(transferencia, fatura), emptyList(), categorias, NomesDosLugares()).paraCompra("Loja"))

        val sugestao = SugestaoDeCategoria.de(listOf(gasto("Loja", "taxi")), emptyList(), categorias, NomesDosLugares())
        assertNull(sugestao.para(transferencia.copy(categoria = null)))
        assertNull(sugestao.para(fatura.copy(categoria = null)))
    }

    @Test
    fun `o previsto da recorrencia nao recebe, e o realizado e o previsto a mao recebem`() {
        val sugestao = SugestaoDeCategoria.de(listOf(gasto("Loja", "taxi")), emptyList(), categorias, NomesDosLugares())
        val previsto = gasto("Loja", null).copy(status = StatusLancamento.PREVISTO, origem = Origem.MANUAL)

        assertNull(sugestao.para(previsto.copy(recorrencia = "r1")))
        assertEquals("taxi", sugestao.para(previsto.copy(recorrencia = "r1", status = StatusLancamento.REALIZADO)))
        assertEquals("taxi", sugestao.para(previsto))
    }

    @Test
    fun `no mesmo dia, a ordem da leitura nao muda a sugestao`() {
        val usos = listOf("taxi", "taxi", "taxi", "taxi", "taxi", "lazer").mapIndexed { i, c -> gasto("Loja", c).copy(id = "l$i") }
        val sugestoes = listOf(usos, usos.reversed()).map { SugestaoDeCategoria.de(it, emptyList(), categorias, NomesDosLugares()).paraCompra("Loja") }
        assertEquals(listOf("taxi", "taxi"), sugestoes)
    }
}
