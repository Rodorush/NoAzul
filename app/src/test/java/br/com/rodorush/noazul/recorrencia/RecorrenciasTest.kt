package br.com.rodorush.noazul.recorrencia

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import java.time.YearMonth
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RecorrenciasTest {

    private val hoje = LocalDate.of(2026, 12, 18)
    private val dezembro = YearMonth.of(2026, 12)
    private val janeiro = YearMonth.of(2027, 1)

    private val contas = listOf(
        Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
        Conta("caixinha", "Caixinha", TipoConta.INVESTIMENTO, "p1", fluxoDeCaixa = true),
        Conta("paralela", "Paralela", TipoConta.CAIXA, "p1", fluxoDeCaixa = false),
    )

    private val aluguel = Recorrencia(
        id = "aluguel",
        descricao = "Aluguel",
        valorCentavos = -150_000,
        natureza = Natureza.DESPESA,
        regra = RegraDoDia.DIA_FIXO,
        dia = 25,
        conta = "corrente",
        categoria = "moradia",
    )

    private fun dia(texto: String) = LocalDate.parse(texto)

    @Test
    fun `o dia fixo cai no ultimo dia do mes mais curto`() {
        val dia31 = aluguel.copy(dia = 31)
        assertEquals(dia("2026-12-31"), Recorrencias.datasEm(dia31, dezembro).single())
        assertEquals(dia("2027-02-28"), Recorrencias.datasEm(dia31, YearMonth.of(2027, 2)).single())
        assertEquals(dia("2028-02-29"), Recorrencias.datasEm(dia31, YearMonth.of(2028, 2)).single())
        assertEquals(dia("2027-04-30"), Recorrencias.datasEm(dia31, YearMonth.of(2027, 4)).single())
    }

    @Test
    fun `o dia util cai no enesimo dia util do mes`() {
        val salario = aluguel.copy(regra = RegraDoDia.DIA_UTIL, dia = 5)
        assertEquals(dia("2027-01-08"), Recorrencias.datasEm(salario, janeiro).single())
    }

    @Test
    fun `a ocorrencia e um previsto manual com o id do mes e o vinculo`() {
        assertEquals(
            Lancamento(
                id = "aluguel-2027-01",
                data = dia("2027-01-25"),
                descricao = "Aluguel",
                valorCentavos = -150_000,
                status = StatusLancamento.PREVISTO,
                natureza = Natureza.DESPESA,
                origem = Origem.MANUAL,
                conta = "corrente",
                categoria = "moradia",
                recorrencia = "aluguel",
            ),
            Recorrencias.ocorrencias(aluguel, janeiro).single(),
        )
    }

    @Test
    fun `a recorrencia nova gera do mes de hoje ao seguinte, so de hoje em diante`() {
        val geracao = Recorrencias.aGerar(aluguel, contas, hoje)!!
        assertEquals(listOf(dia("2026-12-25"), dia("2027-01-25")), geracao.lancamentos.map { it.data })
        assertEquals(janeiro, geracao.geradoAte)

        // O dia 10 de dezembro já passou: nasce só o de janeiro.
        assertEquals(listOf(dia("2027-01-10")), Recorrencias.aGerar(aluguel.copy(dia = 10), contas, hoje)!!.lancamentos.map { it.data })
        // O de hoje nasce.
        assertEquals(dia("2026-12-18"), Recorrencias.aGerar(aluguel.copy(dia = 18), contas, hoje)!!.lancamentos.first().data)
    }

    @Test
    fun `a geracao segue depois do ultimo mes gerado`() {
        val ateDezembro = Recorrencias.aGerar(aluguel.copy(geradoAte = dezembro), contas, hoje)!!
        assertEquals(listOf("aluguel-2027-01"), ateDezembro.lancamentos.map { it.id })
        assertEquals(janeiro, ateDezembro.geradoAte)

        assertNull(Recorrencias.aGerar(aluguel.copy(geradoAte = janeiro), contas, hoje))
        assertNull(Recorrencias.aGerar(aluguel.copy(geradoAte = YearMonth.of(2027, 3)), contas, hoje))
    }

    @Test
    fun `depois de meses sem abrir o app, o mes que passou nao nasce`() {
        val geracao = Recorrencias.aGerar(aluguel.copy(geradoAte = YearMonth.of(2026, 10)), contas, hoje)!!
        assertEquals(listOf("aluguel-2026-12", "aluguel-2027-01"), geracao.lancamentos.map { it.id })
        assertEquals(janeiro, geracao.geradoAte)
    }

    @Test
    fun `nada nasce da arquivada, da que nao foi salva nem da que tem conta fora do fluxo`() {
        assertNull(Recorrencias.aGerar(aluguel.copy(arquivada = true), contas, hoje))
        assertNull(Recorrencias.aGerar(aluguel.copy(id = ""), contas, hoje))
        assertNull(Recorrencias.aGerar(aluguel.copy(conta = "paralela"), contas, hoje))
        assertNull(Recorrencias.aGerar(aluguel.copy(conta = "nao-existe"), contas, hoje))
        assertTrue(Recorrencias.aGerar(aluguel.copy(conta = "caixinha"), contas, hoje) != null)
        assertTrue(Recorrencias.aGerar(aluguel.copy(conta = null), contas, hoje) != null)
    }

    private val gerada = aluguel.copy(geradoAte = janeiro)
    private val previstoDezembro = Recorrencias.ocorrencias(gerada, dezembro).single()
    private val previstoJaneiro = Recorrencias.ocorrencias(gerada, janeiro).single()

    @Test
    fun `a recorrencia nova nasce sem mes gerado e nao mexe em nada`() {
        val salvamento = Recorrencias.aoSalvar(null, aluguel.copy(id = "", geradoAte = janeiro), emptyList(), hoje)
        assertEquals(Salvamento(aluguel.copy(id = "")), salvamento)
    }

    @Test
    fun `mudar o valor leva junto o previsto futuro que ninguem mexeu`() {
        val nova = gerada.copy(valorCentavos = -160_000)
        val salvamento = Recorrencias.aoSalvar(gerada, nova, listOf(previstoDezembro, previstoJaneiro), hoje)

        assertEquals(nova, salvamento.recorrencia)
        assertEquals(
            listOf(previstoDezembro.copy(valorCentavos = -160_000), previstoJaneiro.copy(valorCentavos = -160_000)),
            salvamento.trocar,
        )
        assertTrue(salvamento.apagar.isEmpty())
    }

    @Test
    fun `o previsto editado, o realizado e o de data passada ficam como estao`() {
        val dia10 = gerada.copy(dia = 10)
        val editado = Recorrencias.ocorrencias(dia10, janeiro).single().copy(valorCentavos = -155_000)
        val atrasado = Recorrencias.ocorrencias(dia10, dezembro).single()
        // O realizado não está entre os previstos.
        val salvamento = Recorrencias.aoSalvar(dia10, dia10.copy(descricao = "Aluguel novo"), listOf(atrasado, editado), hoje)

        assertTrue(salvamento.trocar.isEmpty())
        assertTrue(salvamento.apagar.isEmpty())
    }

    @Test
    fun `o dia novo que ja passou mantem a data do previsto do mes e leva o resto da mudanca`() {
        val soODia = Recorrencias.aoSalvar(gerada, gerada.copy(dia = 5), listOf(previstoDezembro, previstoJaneiro), hoje)
        assertEquals(listOf(previstoJaneiro.copy(data = dia("2027-01-05"))), soODia.trocar)

        val comValor = Recorrencias.aoSalvar(gerada, gerada.copy(dia = 5, valorCentavos = -160_000), listOf(previstoDezembro, previstoJaneiro), hoje)
        assertEquals(
            listOf(
                previstoDezembro.copy(valorCentavos = -160_000),
                previstoJaneiro.copy(data = dia("2027-01-05"), valorCentavos = -160_000),
            ),
            comValor.trocar,
        )
    }

    @Test
    fun `os meses gerados vao do mes de hoje ao ultimo gerado`() {
        assertEquals(listOf(dezembro, janeiro), Recorrencias.mesesGerados(gerada, hoje))
        assertEquals(listOf(dezembro), Recorrencias.mesesGerados(gerada.copy(geradoAte = dezembro), hoje))
        assertTrue(Recorrencias.mesesGerados(gerada.copy(geradoAte = YearMonth.of(2026, 11)), hoje).isEmpty())
        assertTrue(Recorrencias.mesesGerados(gerada.copy(geradoAte = null), hoje).isEmpty())
        assertTrue(Recorrencias.mesesGerados(null, hoje).isEmpty())
    }

    @Test
    fun `salvar sem mudanca nao troca nada`() {
        val salvamento = Recorrencias.aoSalvar(gerada, gerada, listOf(previstoDezembro, previstoJaneiro), hoje)
        assertTrue(salvamento.trocar.isEmpty())
        assertTrue(salvamento.apagar.isEmpty())
    }

    @Test
    fun `arquivar apaga o previsto futuro que ninguem mexeu`() {
        val editado = previstoJaneiro.copy(categoria = null)
        val salvamento = Recorrencias.aoSalvar(gerada, gerada.copy(arquivada = true), listOf(previstoDezembro, editado), hoje)

        assertEquals(listOf("aluguel-2026-12"), salvamento.apagar)
        assertTrue(salvamento.trocar.isEmpty())
        assertEquals(janeiro, salvamento.recorrencia.geradoAte)
    }

    @Test
    fun `reativar volta o ultimo mes gerado ao mes anterior ao de hoje`() {
        val arquivada = gerada.copy(arquivada = true)
        assertEquals(YearMonth.of(2026, 11), Recorrencias.aoSalvar(arquivada, gerada, emptyList(), hoje).recorrencia.geradoAte)

        val antiga = arquivada.copy(geradoAte = YearMonth.of(2026, 10))
        assertEquals(YearMonth.of(2026, 10), Recorrencias.aoSalvar(antiga, antiga.copy(arquivada = false), emptyList(), hoje).recorrencia.geradoAte)

        val nunca = arquivada.copy(geradoAte = null)
        assertNull(Recorrencias.aoSalvar(nunca, nunca.copy(arquivada = false), emptyList(), hoje).recorrencia.geradoAte)
    }

    @Test
    fun `a edicao guarda o ultimo mes gerado mesmo que a tela mande outro`() {
        val salvamento = Recorrencias.aoSalvar(gerada, gerada.copy(geradoAte = null, valorCentavos = -1), emptyList(), hoje)
        assertEquals(janeiro, salvamento.recorrencia.geradoAte)
    }
}
