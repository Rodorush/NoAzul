package br.com.rodorush.noazul.demonstracao

import br.com.rodorush.noazul.cadastro.ValidacaoCadastro
import br.com.rodorush.noazul.fatura.ValidacaoCompra
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import br.com.rodorush.noazul.fluxo.MenorSaldo
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.lancamento.baixas
import br.com.rodorush.noazul.recorrencia.Recorrencias
import br.com.rodorush.noazul.recorrencia.ValidacaoRecorrencia
import br.com.rodorush.noazul.sugestao.SugestaoDeCategoria
import java.time.LocalDate
import java.time.YearMonth
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A demonstração se abre em qualquer dia: cada caso roda com cada dia de um ano como hoje. */
class CasaDeDemonstracaoTest {

    private val dias = generateSequence(LocalDate.of(2027, 1, 1)) { it.plusDays(1) }.takeWhile { it.year == 2027 }

    @Test
    fun `os dados passam pela validacao do app em qualquer dia`() = emCadaDia { hoje, casa ->
        val base = casa.cadastros
        (base.pessoas + base.contas + base.cartoes + base.categorias).forEach {
            assertNull("$hoje ${it.id}", ValidacaoCadastro.validar(it, base))
        }
        casa.recorrencias.forEach { assertNull("$hoje ${it.id}", ValidacaoRecorrencia.validar(it, base, null)) }
        // O do push e o da recorrência só se validam contra o gravado: aqui eles entram como manuais novos.
        casa.compras.forEach {
            assertNull("$hoje ${it.id}", ValidacaoCompra.validar(it.copy(origem = Origem.MANUAL, captura = null), base, null, hoje))
        }
        casa.lancamentos.forEach {
            val novo = it.copy(origem = Origem.MANUAL, captura = null, recorrencia = null)
            assertNull("$hoje ${it.id}", ValidacaoLancamento.validar(novo, base, null, hoje))
        }
    }

    @Test
    fun `nada fica atrasado nem por gerar, e nenhum id se repete`() = emCadaDia { hoje, casa ->
        val previstos = todos(casa).filter { it.status == StatusLancamento.PREVISTO }
        assertTrue("$hoje", previstos.none { it.data.isBefore(hoje) })
        assertTrue("$hoje", casa.recorrencias.all { Recorrencias.aGerar(it, casa.cadastros.contas, hoje) == null })
        assertEquals("$hoje", todos(casa).size, todos(casa).distinctBy { it.id }.size)
    }

    @Test
    fun `o mes seguinte entra no vermelho e acaba no azul`() = emCadaDia { hoje, casa ->
        val seguinte = YearMonth.from(hoje).plusMonths(1)
        val fluxo = FluxoDoMes.de(casa.ancoras, todos(casa), casa.cadastros.contas, seguinte)

        assertEquals("$hoje", 1_850_00L, fluxo.saldoAnterior)
        assertTrue("$hoje", fluxo.linhas.first().saldo!! < 0)
        assertTrue("$hoje", fluxo.saldoFinal!! > 0)
    }

    @Test
    fun `a lista e a fatura tem categoria sugerida`() = emCadaDia { hoje, casa ->
        val sugestao = SugestaoDeCategoria.de(casa.lancamentos, casa.compras, casa.cadastros.categorias, casa.cadastros.nomes)

        assertEquals(
            "$hoje",
            mapOf("cap-feira" to "alimentacao", "cap-padaria-debito" to "alimentacao"),
            casa.lancamentos.mapNotNull { l -> sugestao.para(l)?.let { l.id to it } }.toMap(),
        )
        assertEquals(
            "$hoje",
            mapOf("posto" to "combustivel", "mercado" to "mercado"),
            casa.compras.mapNotNull { c -> sugestao.para(c)?.let { c.id to it } }.toMap(),
        )
    }

    @Test
    fun `so o aviso da oficina pode dar baixa num previsto`() = emCadaDia { hoje, casa ->
        assertEquals("$hoje", mapOf("cap-oficina" to "revisao"), baixas(casa.lancamentos).mapValues { it.value.id })
    }

    @Test
    fun `sempre ha uma fatura projetada, acima do que ja foi gasto`() = emCadaDia { hoje, casa ->
        val projetadas = casa.faturas.filter { it.projecao != null }

        assertTrue("$hoje", projetadas.isNotEmpty())
        projetadas.forEach { assertTrue("$hoje ${it.id}", it.noFluxo.valorCentavos < it.derivada.valorCentavos) }
    }

    @Test
    fun `o aviso do menor saldo e de vermelho, o mais tardar no aluguel do mes seguinte`() = emCadaDia { hoje, casa ->
        val menor = MenorSaldo.de(casa.ancoras, todos(casa), casa.cadastros.contas, hoje)!!

        assertTrue("$hoje", !menor.primeiroNegativo!!.isAfter(YearMonth.from(hoje).plusMonths(1).atDay(1)))
    }

    /** Os lançamentos da casa com as faturas que não foram gravadas, como no fluxo de caixa. */
    private fun todos(casa: CasaDeDemonstracao): List<Lancamento> =
        casa.lancamentos + casa.faturas.filter { it.gravada == null }.map { it.noFluxo }

    private fun emCadaDia(conferir: (LocalDate, CasaDeDemonstracao) -> Unit) =
        dias.forEach { conferir(it, CasaDeDemonstracao(it)) }
}
