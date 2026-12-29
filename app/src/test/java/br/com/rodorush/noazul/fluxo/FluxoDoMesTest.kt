package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import java.time.YearMonth
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FluxoDoMesTest {

    private val contas = listOf(
        Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
        Conta("carteira", "Carteira", TipoConta.CAIXA, "p2"),
        Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p2"),
    )
    private val dezembro = YearMonth.of(2026, 12)
    private var proximoId = 0

    private fun dia(d: Int) = dezembro.atDay(d)

    private fun lancamento(
        data: LocalDate,
        valor: Long,
        status: StatusLancamento,
        natureza: Natureza = if (valor > 0) Natureza.RECEITA else Natureza.DESPESA,
        conta: String? = null,
        contraConta: String? = null,
    ) = Lancamento("l${proximoId++}", data, "x", valor, status, natureza, conta = conta, contraConta = contraConta)

    private fun previsto(data: LocalDate, valor: Long, conta: String? = null) =
        lancamento(data, valor, StatusLancamento.PREVISTO, conta = conta)

    private fun realizado(data: LocalDate, valor: Long, conta: String? = null) =
        lancamento(data, valor, StatusLancamento.REALIZADO, conta = conta)

    private fun fluxo(ancoras: List<Ancora>, lancamentos: List<Lancamento>, conta: String? = null) =
        FluxoDoMes.de(ancoras, lancamentos, contas, dezembro, conta)

    /** Cada linha como (dia, valor, saldo). */
    private fun FluxoDoMes.resumo() = linhas.map { Triple(it.data.dayOfMonth, it.valor, it.saldo) }

    @Test
    fun `o saldo parte do fim do mes anterior e anda linha a linha`() {
        val novembro = YearMonth.of(2026, 11)
        val f = fluxo(
            listOf(Ancora(null, novembro.atDay(20), 1_000)),
            listOf(
                realizado(novembro.atDay(10), -999),
                previsto(novembro.atDay(25), -100),
                previsto(dia(3), 500),
                previsto(dia(10), -300),
            ),
        )
        assertEquals(900L, f.saldoAnterior)
        assertEquals(listOf(Triple(3, 500L, 1_400L), Triple(10, -300L, 1_100L)), f.resumo())
        assertEquals(1_100L, f.saldoFinal)
    }

    @Test
    fun `sem conferencia antes do mes, o saldo anterior e calculado ate a primeira`() {
        val f = fluxo(listOf(Ancora(null, dia(14), 500_000)), listOf(realizado(dia(4), 300_000), realizado(dia(16), -10_000)))
        assertEquals(200_000L, f.saldoAnterior)
        assertTrue(f.calculado)
        assertEquals(listOf(Triple(4, 300_000L, 500_000L), Triple(16, -10_000L, 490_000L)), f.resumo())
    }

    @Test
    fun `a ultima linha de cada dia tem o saldo projetado do dia`() {
        val ancoras = listOf(Ancora(null, dia(14), 500_000))
        val lancamentos = listOf(
            lancamento(dia(1), -150_000, StatusLancamento.REALIZADO, Natureza.TRANSFERENCIA, contraConta = "reserva"),
            realizado(dia(4), 300_000),
            realizado(dia(9), -40_000),
            lancamento(dia(10), -120_000, StatusLancamento.REALIZADO, Natureza.FATURA),
            realizado(dia(14), -7_000),
            previsto(dia(18), 250_000),
            lancamento(dia(20), -600_000, StatusLancamento.PREVISTO, Natureza.FATURA),
            previsto(dia(20), -15_000),
            previsto(dia(20), 5_000),
            previsto(dia(29), -100_000),
        )
        val projecao = SaldoProjetado.projetar(ancoras, lancamentos, contas, dia(1), dia(31))!!
        val f = fluxo(ancoras, lancamentos)

        val ultimaDoDia = f.linhas.filter { it.data >= dia(14) }.groupBy { it.data }.mapValues { (_, linhas) -> linhas.last().saldo }
        for ((data, saldo) in ultimaDoDia) {
            assertEquals("dia $data", projecao.dias.single { it.data == data }.saldoCentavos, saldo)
        }
        assertEquals(projecao.final.saldoCentavos, f.saldoFinal)
    }

    @Test
    fun `no mesmo dia, as entradas vem antes das saidas, e o resto fica na ordem lida`() {
        val primeira = previsto(dia(5), -300)
        val segunda = previsto(dia(5), -100)
        val entrada = previsto(dia(5), 500)
        val f = fluxo(listOf(Ancora(null, dia(1), 100)), listOf(primeira, segunda, entrada))
        assertEquals(listOf(entrada, primeira, segunda), f.lancamentos.map { it.lancamento })
        assertEquals(listOf(600L, 300L, 200L), f.linhas.map { it.saldo })
    }

    @Test
    fun `numa conta, so as linhas que mexem nela, com o que movem nela`() {
        val novembro = YearMonth.of(2026, 11)
        val ancoras = listOf(Ancora("corrente", novembro.atDay(30), 1_000), Ancora("carteira", novembro.atDay(30), 300))
        val lancamentos = listOf(
            previsto(dia(5), -200, conta = "corrente"),
            previsto(dia(6), -50, conta = "carteira"),
            previsto(dia(7), -70),
            previsto(dia(8), -1_000, conta = "reserva"),
            lancamento(dia(9), -40, StatusLancamento.PREVISTO, Natureza.TRANSFERENCIA, conta = "carteira", contraConta = "corrente"),
        )

        val corrente = fluxo(ancoras, lancamentos, conta = "corrente")
        assertEquals("corrente", corrente.conta)
        assertEquals(1_000L, corrente.saldoAnterior)
        assertEquals(listOf(Triple(5, -200L, 800L), Triple(9, 40L, 840L)), corrente.resumo())
        assertEquals(Coluna.A_RECEBER, corrente.lancamentos.last().coluna)

        assertEquals(listOf(Triple(6, -50L, 250L), Triple(9, -40L, 210L)), fluxo(ancoras, lancamentos, conta = "carteira").resumo())

        // No total, o Pix entre contas do fluxo aparece sem sinal e sem mudar o saldo, e a conta de fora não aparece.
        assertEquals(
            listOf(
                Triple(5, -200L, 1_100L),
                Triple(6, -50L, 1_050L),
                Triple(7, -70L, 980L),
                Triple(9, 40L, 980L),
            ),
            fluxo(ancoras, lancamentos).resumo(),
        )
    }

    @Test
    fun `sem ancora de onde partir, as linhas vem sem saldo`() {
        val lancamentos = listOf(previsto(dia(5), -100, conta = "carteira"))
        val semNenhuma = fluxo(emptyList(), lancamentos)
        assertNull(semNenhuma.saldoAnterior)
        assertEquals(listOf(Triple(5, -100L, null)), semNenhuma.resumo())
        assertNull(semNenhuma.saldoFinal)

        // A carteira segue a âncora do caixa todo no total, mas sozinha não tem saldo.
        val ancoras = listOf(Ancora(null, dia(1), 1_000))
        assertEquals(listOf(Triple(5, -100L, 900L)), fluxo(ancoras, lancamentos).resumo())
        assertEquals(listOf(Triple(5, -100L, null)), fluxo(ancoras, lancamentos, conta = "carteira").resumo())
    }

    @Test
    fun `cada mes parte do saldo final do anterior, e a diferenca da conferencia e uma linha no dia dela`() {
        val novembro = YearMonth.of(2026, 11)
        val ancoras = listOf(Ancora(null, novembro.atDay(20), 1_000), Ancora(null, dia(17), 5_000))
        val lancamentos = listOf(realizado(novembro.atDay(10), -300), realizado(novembro.atDay(25), -200), realizado(dia(5), -100))

        val nov = FluxoDoMes.de(ancoras, lancamentos, contas, novembro)
        assertEquals(1_300L, nov.saldoAnterior)
        assertEquals(listOf(Triple(10, -300L, 1_000L), Triple(25, -200L, 800L)), nov.resumo())
        val dez = fluxo(ancoras, lancamentos)
        assertEquals(nov.saldoFinal, dez.saldoAnterior)
        assertFalse(dez.calculado)
        assertEquals(LinhaDoFluxo.DaConferencia(dia(17), 4_300, 5_000, primeira = false), dez.linhas.last())
        // Outubro acabou antes da primeira conferência.
        assertNull(FluxoDoMes.de(ancoras, lancamentos, contas, YearMonth.of(2026, 10)).saldoAnterior)
    }

    @Test
    fun `o desde e o dia da ancora mais antiga que o saldo do fim do mes anterior usa`() {
        val ancoras = listOf(
            Ancora("corrente", LocalDate.of(2026, 10, 15), 1),
            Ancora("corrente", LocalDate.of(2027, 1, 1), 2),
            Ancora("carteira", dia(20), 3),
            Ancora("reserva", LocalDate.of(2026, 9, 1), 4),
        )
        assertEquals(LocalDate.of(2026, 10, 15), FluxoDoMes.desde(ancoras, contas, dezembro))
        assertEquals(LocalDate.of(2026, 10, 15), FluxoDoMes.desde(ancoras, contas, YearMonth.of(2027, 1)))
        assertEquals(dia(20), FluxoDoMes.desde(ancoras, contas, YearMonth.of(2027, 2)))
        assertNull(FluxoDoMes.desde(ancoras, contas, YearMonth.of(2026, 9)))
    }

    @Test
    fun `o mes sem linha termina no saldo anterior`() {
        val f = fluxo(listOf(Ancora(null, dia(1), 1_000)), listOf(previsto(dia(1).plusMonths(1), -100)))
        assertEquals(emptyList<LinhaDoFluxo>(), f.linhas)
        assertEquals(1_000L, f.saldoFinal)
    }

    @Test
    fun `a coluna segue o status e o sinal do valor mostrado`() {
        val l = previsto(dia(5), -100)
        assertEquals(Coluna.A_PAGAR, LinhaDoFluxo.DoLancamento(l, -100, null).coluna)
        // A fatura que os estornos zeraram.
        assertEquals(Coluna.A_PAGAR, LinhaDoFluxo.DoLancamento(l, 0, null).coluna)
        assertEquals(Coluna.A_RECEBER, LinhaDoFluxo.DoLancamento(l, 100, null).coluna)
        val r = l.copy(status = StatusLancamento.REALIZADO)
        assertEquals(Coluna.PAGO, LinhaDoFluxo.DoLancamento(r, -100, null).coluna)
        assertEquals(Coluna.RECEBIDO, LinhaDoFluxo.DoLancamento(r, 100, null).coluna)
        assertEquals(Coluna.ENTRE_CONTAS, LinhaDoFluxo.DoLancamento(r, 100, null, entreContas = true).coluna)
    }
}
