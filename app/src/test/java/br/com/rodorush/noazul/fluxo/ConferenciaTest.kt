package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ConferenciaTest {

    private val contas = listOf(
        Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
        Conta("carteira", "Carteira", TipoConta.CAIXA, "p2"),
        Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p2"),
    )

    private val hoje = dia(17)

    private fun dia(d: Int) = LocalDate.of(2026, 12, d)

    private fun lancamento(
        d: Int,
        valor: Long,
        status: StatusLancamento = StatusLancamento.REALIZADO,
        natureza: Natureza = if (valor > 0) Natureza.RECEITA else Natureza.DESPESA,
        conta: String? = null,
        contraConta: String? = null,
    ) = Lancamento("", dia(d), "x", valor, status, natureza, conta = conta, contraConta = contraConta)

    private fun conferencia(ancora: Ancora?, lancamentos: List<Lancamento>) =
        Conferencia.de(ancora, lancamentos, contas, hoje)

    @Test
    fun `o app espera a ancora mais os realizados depois dela ate hoje`() {
        val c = conferencia(
            Ancora(null, dia(14), 100_000),
            listOf(
                lancamento(14, -9_999),
                lancamento(15, -2_000),
                lancamento(17, 50_000, conta = "corrente"),
                lancamento(16, -1_000, StatusLancamento.PREVISTO),
            ),
        )
        // O realizado do dia da âncora já está nela, e o previsto não está no banco.
        assertEquals(148_000L, c.esperadoNoBanco)
        assertEquals(2_000L, c.diferenca(150_000))
        assertEquals(0L, c.diferenca(148_000))
    }

    @Test
    fun `a nova ancora fica no fim de ontem, sem o que os realizados de hoje movem`() {
        val lancamentos = listOf(lancamento(17, -3_000), lancamento(17, 1_000, conta = "carteira"), lancamento(16, -500))
        val c = conferencia(Ancora(null, dia(10), 0), lancamentos)

        val nova = c.novaAncora(80_000)

        assertEquals(Ancora(null, dia(16), 82_000), nova)
        // Logo depois de gravar, o app espera no banco o saldo informado.
        assertEquals(80_000L, conferencia(nova, lancamentos).esperadoNoBanco)
    }

    @Test
    fun `o realizado de hoje lancado depois da conferencia entra no saldo`() {
        val antes = listOf(lancamento(17, -3_000))
        val nova = conferencia(Ancora(null, dia(10), 0), antes).novaAncora(80_000)

        val depois = conferencia(nova, antes + lancamento(17, -700))

        assertEquals(79_300L, depois.esperadoNoBanco)
    }

    @Test
    fun `conferir de novo no mesmo dia troca a ancora do mesmo dia`() {
        val lancamentos = listOf(lancamento(17, -3_000))
        val primeira = conferencia(Ancora(null, dia(10), 0), lancamentos).novaAncora(80_000)

        val segunda = conferencia(primeira, lancamentos)

        assertEquals(1_000L, segunda.diferenca(81_000))
        assertEquals(Ancora(null, dia(16), 84_000), segunda.novaAncora(81_000))
    }

    @Test
    fun `o aporte sai do caixa, o resgate entra, e a transferencia entre caixas soma zero`() {
        val c = conferencia(
            Ancora(null, dia(14), 10_000),
            listOf(
                lancamento(15, -4_000, natureza = Natureza.TRANSFERENCIA, contraConta = "reserva"),
                lancamento(16, 1_500, natureza = Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "reserva"),
                lancamento(16, -2_000, natureza = Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "carteira"),
            ),
        )
        assertEquals(7_500L, c.esperadoNoBanco)
    }

    @Test
    fun `a conta de investimento fica de fora`() {
        val lancamentos = listOf(lancamento(15, 9_000, conta = "reserva"), lancamento(17, -300, conta = "reserva"))
        val c = conferencia(Ancora(null, dia(14), 1_000), lancamentos)

        assertEquals(1_000L, c.esperadoNoBanco)
        assertEquals(Ancora(null, dia(16), 1_000), c.novaAncora(1_000))
    }

    @Test
    fun `sem ancora nao ha o que esperar, e a primeira conferencia vira o ponto de partida`() {
        val c = conferencia(null, listOf(lancamento(17, -250)))

        assertNull(c.esperadoNoBanco)
        assertNull(c.diferenca(5_000))
        assertEquals(Ancora(null, dia(16), 5_250), c.novaAncora(5_000))
    }

    @Test
    fun `o saldo negativo e o zero valem`() {
        val c = conferencia(Ancora(null, dia(16), 0), emptyList())

        assertEquals(-12_000L, c.diferenca(-12_000))
        assertEquals(Ancora(null, dia(16), -12_000), c.novaAncora(-12_000))
    }

    @Test
    fun `a conferencia segue a marca do fluxo de caixa, nao o tipo`() {
        val marcadas = listOf(
            Conta("caixinha", "Caixinha", TipoConta.INVESTIMENTO, "p1", fluxoDeCaixa = true),
            Conta("paralela", "Paralela", TipoConta.CAIXA, "p1", fluxoDeCaixa = false),
        )
        val c = Conferencia.de(
            Ancora(null, dia(14), 100_000),
            listOf(lancamento(15, -2_000, conta = "caixinha"), lancamento(16, -5_000, conta = "paralela")),
            marcadas,
            hoje,
        )
        assertEquals(98_000L, c.esperadoNoBanco)
    }
}
