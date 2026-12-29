package br.com.rodorush.noazul.sugestao

import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LugaresConhecidosTest {

    private val hoje = LocalDate.of(2026, 12, 16)
    private val nu = Conta("nu", "Nubank", TipoConta.CAIXA, "p1")
    private val inter = Conta("inter", "Inter", TipoConta.CAIXA, "p1")
    private val reserva = Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p1")
    private val poupanca = Conta("poupanca", "Poupança", TipoConta.INVESTIMENTO, "p1")
    private val velha = Conta("velha", "Velha", TipoConta.CAIXA, "p1", arquivada = true)
    private val contas = listOf(nu, inter, reserva, poupanca, velha)
    private val cartaoNu = Cartao("cartao-nu", "Nubank", "p1", "nu", 20, 28)
    private val cartaoVelho = Cartao("cartao-velho", "Velho", "p1", "nu", 20, 28, arquivada = true)
    private val categorias = listOf(
        Categoria("comida", "Alimentação"),
        Categoria("padaria", "Padaria", mae = "comida"),
        Categoria("antiga", "Antiga", arquivada = true),
    )

    private fun gasto(
        descricao: String,
        dias: Long,
        conta: String? = "nu",
        natureza: Natureza = Natureza.DESPESA,
        categoria: String? = null,
    ) = Lancamento(
        id = "l-$descricao-$dias-$conta",
        data = hoje.minusDays(dias),
        descricao = descricao,
        valorCentavos = if (natureza == Natureza.RECEITA) 1_000 else -1_000,
        status = StatusLancamento.REALIZADO,
        natureza = natureza,
        conta = conta,
        categoria = categoria,
    )

    private fun compra(descricao: String, dias: Long, cartao: String = "cartao-nu", categoria: String? = null) =
        Compra("c-$descricao-$dias-$cartao", cartao, hoje.minusDays(dias), descricao, -1_000, categoria = categoria)

    private fun lugares(vararg lancamentos: Lancamento, compras: List<Compra> = emptyList()) = LugaresConhecidos.de(
        lancamentos.toList(),
        compras,
        contas,
        listOf(cartaoNu, cartaoVelho),
        SugestaoDeCategoria.de(lancamentos.toList(), compras, categorias, NomesDosLugares()),
        NomesDosLugares(),
    )

    private fun despesa(nome: String, conta: String? = "nu", categoria: String? = null) =
        LugarConhecido(nome, Natureza.DESPESA, conta, categoria = categoria)

    @Test
    fun `o lugar aparece uma vez por forma, a mais recente primeiro`() {
        val l = lugares(
            gasto("Padaria", 5),
            gasto("Padaria", 4, "inter"),
            gasto("Padaria", 3),
            compras = listOf(compra("Padaria", 9), compra("Padaria", 1)),
        )

        assertEquals(
            listOf(LugarConhecido("Padaria", null, cartao = "cartao-nu"), despesa("Padaria"), despesa("Padaria", "inter")),
            l.para("pad"),
        )
    }

    @Test
    fun `os nomes que os bancos dao ao lugar viram um so, com o do uso mais recente`() {
        val compras = listOf(compra("Caronas CARONAS * PENDING", 1), compra("CARONAS", 2), compra("DL *caronas", 3))

        assertEquals(listOf(LugarConhecido("Caronas", null, cartao = "cartao-nu")), lugares(compras = compras).para("car"))
        // O nome é um só também entre formas diferentes.
        assertEquals(listOf("Caronas", "Caronas"), lugares(gasto("CARONAS", 9), compras = compras).para("car").map { it.nome })
    }

    @Test
    fun `a busca nao depende de acento nem de maiuscula e acha o meio da palavra`() {
        val l = lugares(gasto("CantinaSãoJoão", 1))

        listOf("sao", "SÃO", "joao", "cantinas", "  Cantina ").forEach { assertEquals(it, 1, l.para(it).size) }
        assertTrue(l.para("mercado").isEmpty())
    }

    @Test
    fun `com menos de duas letras nao ha lista`() {
        val l = lugares(gasto("Padaria", 1))

        listOf("", "p", " p ").forEach { assertTrue(it, l.para(it).isEmpty()) }
        assertEquals(1, l.para("pa").size)
    }

    @Test
    fun `quem comeca com o digitado vem antes, e a lista para em quatro`() {
        val l = lugares(
            gasto("Auto Posto", 1),
            gasto("Posto Norte", 5),
            gasto("Posto Sul", 3),
            gasto("Lava Posto", 2),
            gasto("Super Posto", 4),
        )

        assertEquals(listOf("Posto Sul", "Posto Norte", "Auto Posto", "Lava Posto"), l.para("posto").map { it.nome })
    }

    @Test
    fun `a transferencia traz o De e o Para, do aporte e do resgate`() {
        val aporte = gasto("Reserva do mês", 2, natureza = Natureza.TRANSFERENCIA).copy(contraConta = "reserva")
        val resgate = gasto("Resgate da reserva", 1, natureza = Natureza.TRANSFERENCIA).copy(contraConta = "reserva", valorCentavos = 1_000)

        assertEquals(
            listOf(
                LugarConhecido("Reserva do mês", Natureza.TRANSFERENCIA, conta = "nu", para = "reserva"),
                LugarConhecido("Resgate da reserva", Natureza.TRANSFERENCIA, conta = "reserva", para = "nu"),
            ),
            lugares(aporte, resgate).para("reserva"),
        )
    }

    @Test
    fun `a transferencia que nao se repete mais aparece sem as contas`() {
        fun formas(l: Lancamento) = lugares(l.copy(natureza = Natureza.TRANSFERENCIA)).para("pix")

        val semContas = listOf(LugarConhecido("Pix", Natureza.TRANSFERENCIA))
        assertEquals(semContas, formas(gasto("Pix", 1).copy(contraConta = "velha")))
        assertEquals(semContas, formas(gasto("Pix", 1, conta = null)))
        // Nenhuma das duas está no fluxo de caixa.
        assertEquals(semContas, formas(gasto("Pix", 1, "reserva").copy(contraConta = "poupanca")))
    }

    @Test
    fun `a receita e a despesa do mesmo lugar sao formas diferentes`() {
        val l = lugares(gasto("Brechó", 2), gasto("Brechó", 1, natureza = Natureza.RECEITA))

        assertEquals(listOf(Natureza.RECEITA, Natureza.DESPESA), l.para("brecho").map { it.natureza })
    }

    @Test
    fun `a conta e o cartao arquivados saem, e o lugar fica`() {
        assertEquals(listOf(despesa("Padaria", conta = null)), lugares(gasto("Padaria", 1, "velha")).para("pad"))
        assertEquals(listOf(LugarConhecido("Padaria", null)), lugares(compras = listOf(compra("Padaria", 1, "cartao-velho"))).para("pad"))
    }

    @Test
    fun `o lugar so de conta fora do fluxo nao aparece`() {
        assertTrue(lugares(gasto("Padaria", 1, "reserva")).para("pad").isEmpty())
    }

    @Test
    fun `a forma sem conta some quando o lugar tem outra do mesmo tipo`() {
        val l = lugares(gasto("Padaria", 1, conta = null), gasto("Padaria", 2, "inter"), compras = listOf(compra("Padaria", 3, "cartao-velho")))

        assertEquals(listOf(despesa("Padaria", "inter"), LugarConhecido("Padaria", null)), l.para("pad"))
    }

    @Test
    fun `a fatura e o que nasceu de recorrencia ficam de fora`() {
        val fatura = gasto("Fatura", 1, natureza = Natureza.FATURA).copy(cartao = "cartao-nu")
        val aluguel = gasto("Fatura da luz", 1).copy(recorrencia = "luz")

        assertTrue(lugares(fatura, aluguel).para("fatura").isEmpty())
    }

    @Test
    fun `a categoria e a sugerida para o lugar, em todas as formas dele`() {
        val l = lugares(gasto("Pão Quente", 2, categoria = "padaria"), compras = listOf(compra("PAO QUENTE", 1)))
        assertEquals(listOf("padaria", "padaria"), l.para("quente").map { it.categoria })

        assertEquals(listOf(null), lugares(gasto("Pão Quente", 2, categoria = "antiga")).para("quente").map { it.categoria })
        assertEquals(listOf("comida"), lugares(gasto("Pão", 2, categoria = "padaria"), gasto("Pão", 1, categoria = "comida")).para("pao").map { it.categoria })
    }
}
