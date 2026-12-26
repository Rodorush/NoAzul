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

class SaldoProjetadoTest {

    private val contas = listOf(
        Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
        Conta("carteira", "Carteira", TipoConta.CAIXA, "p2"),
        Conta("antiga", "Antiga", TipoConta.CAIXA, "p1", arquivada = true),
        Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p2"),
    )

    private fun dia(d: Int) = LocalDate.of(2026, 12, d)

    private fun lancamento(
        d: Int,
        valor: Long,
        status: StatusLancamento,
        natureza: Natureza = if (valor > 0) Natureza.RECEITA else Natureza.DESPESA,
        conta: String? = null,
        contraConta: String? = null,
    ) = Lancamento("", dia(d), "x", valor, status, natureza, conta = conta, contraConta = contraConta)

    private fun previsto(d: Int, valor: Long, conta: String? = null) =
        lancamento(d, valor, StatusLancamento.PREVISTO, conta = conta)

    private fun realizado(d: Int, valor: Long, conta: String? = null) =
        lancamento(d, valor, StatusLancamento.REALIZADO, conta = conta)

    private fun projetar(
        ancoras: List<Ancora>,
        lancamentos: List<Lancamento>,
        inicio: Int = 1,
        fim: Int = 31,
        conta: String? = null,
    ) = SaldoProjetado.projetar(ancoras, lancamentos, contas, dia(inicio), dia(fim), conta)

    private fun saldo(projecao: Projecao?, d: Int) = projecao!!.dias.single { it.data == dia(d) }.saldoCentavos

    @Test
    fun `dezembro como a planilha - a ancora ja tem os realizados, e os previstos fazem o saldo`() {
        // Âncora datada no dia 1 e conferida no dia 14, como a da planilha. Os realizados até o 14
        // já estão nela.
        val lancamentos = listOf(
            lancamento(1, -150_000, StatusLancamento.REALIZADO, Natureza.TRANSFERENCIA, contraConta = "reserva"),
            realizado(4, 300_000),
            realizado(9, -40_000),
            lancamento(10, -120_000, StatusLancamento.REALIZADO, Natureza.FATURA),
            realizado(14, -7_000),
            previsto(18, 250_000),
            lancamento(20, -600_000, StatusLancamento.PREVISTO, Natureza.FATURA),
            previsto(20, -15_000),
            previsto(29, -100_000),
        )
        val p = projetar(listOf(Ancora(null, dia(14), 500_000)), lancamentos)!!

        assertEquals(31, p.dias.size)
        assertEquals(500_000, saldo(p, 1))
        assertEquals(500_000, saldo(p, 17))
        assertEquals(750_000, saldo(p, 18))
        assertEquals(135_000, saldo(p, 20))
        assertEquals(SaldoDoDia(dia(31), 35_000), p.final)
        assertEquals(SaldoDoDia(dia(29), 35_000), p.menor)
    }

    @Test
    fun `no empate, o menor saldo e o do primeiro dia`() {
        val p = projetar(listOf(Ancora(null, dia(1), 1_000)), listOf(previsto(5, -500), previsto(8, 200), previsto(9, -200)))
        assertEquals(SaldoDoDia(dia(5), 500), p!!.menor)
    }

    @Test
    fun `o realizado depois da ancora entra na data dele, e o de ate a ancora ja esta nela`() {
        val p = projetar(listOf(Ancora(null, dia(10), 1_000)), listOf(realizado(10, -300), realizado(12, -200)))
        assertEquals(1_000, saldo(p, 11))
        assertEquals(800, saldo(p, 12))
    }

    @Test
    fun `o previsto atrasado, de antes da ancora, entra`() {
        val p = projetar(listOf(Ancora(null, dia(15), 1_000)), listOf(previsto(5, -300)), inicio = 15)
        assertEquals(700, saldo(p, 15))
    }

    @Test
    fun `o que tem data antes do inicio entra no saldo do primeiro dia`() {
        val p = projetar(listOf(Ancora(null, dia(1), 1_000)), listOf(realizado(3, -100), previsto(5, -200)), inicio = 10, fim = 12)!!
        assertEquals(listOf(dia(10), dia(11), dia(12)), p.dias.map { it.data })
        assertEquals(700, saldo(p, 10))
    }

    @Test
    fun `so as contas do fluxo de caixa entram - a ancora e o lancamento de investimento ficam de fora`() {
        val p = projetar(
            listOf(Ancora("corrente", dia(1), 1_000), Ancora("reserva", dia(1), 50_000)),
            listOf(realizado(5, 9_000, conta = "reserva"), previsto(6, -200, conta = "corrente")),
        )
        assertEquals(800, p!!.final.saldoCentavos)
    }

    @Test
    fun `o aporte e saida do caixa, e o resgate e entrada`() {
        val p = projetar(
            listOf(Ancora(null, dia(1), 1_000)),
            listOf(
                lancamento(5, -400, StatusLancamento.PREVISTO, Natureza.TRANSFERENCIA, contraConta = "reserva"),
                lancamento(9, 150, StatusLancamento.REALIZADO, Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "reserva"),
            ),
        )
        assertEquals(600, saldo(p, 5))
        assertEquals(750, saldo(p, 9))
    }

    @Test
    fun `o aporte e o resgate mudam o saldo do fluxo de caixa e nao o patrimonio`() {
        val ancoras = listOf(Ancora("corrente", dia(1), 1_000), Ancora("reserva", dia(1), 5_000))
        val transferencias = listOf(
            lancamento(5, -400, StatusLancamento.PREVISTO, Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "reserva"),
            lancamento(9, 150, StatusLancamento.PREVISTO, Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "reserva"),
        )
        val fluxo = projetar(ancoras, transferencias)
        assertEquals(listOf(1_000L, 600L, 750L), listOf(4, 5, 9).map { saldo(fluxo, it) })
        // O patrimônio soma todas as contas: é o saldo com todas marcadas no fluxo de caixa.
        val todas = contas.map { it.copy(fluxoDeCaixa = true) }
        val patrimonio = SaldoProjetado.projetar(ancoras, transferencias, todas, dia(1), dia(31))
        assertEquals(listOf(6_000L, 6_000L, 6_000L), listOf(4, 5, 9).map { saldo(patrimonio, it) })
    }

    @Test
    fun `a transferencia entre caixas soma zero, e cada lado segue a ancora da sua conta`() {
        val ancoras = listOf(Ancora("corrente", dia(1), 1_000), Ancora("carteira", dia(10), 300))
        val pix = { d: Int, status: StatusLancamento ->
            lancamento(d, -200, status, Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "carteira")
        }
        // Previsto: os dois lados entram, e o total não muda.
        assertEquals(1_300, projetar(ancoras, listOf(pix(20, StatusLancamento.PREVISTO)))!!.final.saldoCentavos)
        // Realizado no dia 5: saiu da corrente depois da âncora dela, e a carteira, conferida no dia
        // 10, já tem a entrada.
        val p = projetar(ancoras, listOf(pix(5, StatusLancamento.REALIZADO)))
        assertEquals(1_100, p!!.final.saldoCentavos)
    }

    @Test
    fun `o saque para a conta ainda sem conferencia nao muda o total`() {
        val ancoras = listOf(Ancora("corrente", dia(1), 1_000), Ancora(null, dia(1), 0))
        val saque = lancamento(5, -200, StatusLancamento.REALIZADO, Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "carteira")
        assertEquals(1_000, projetar(ancoras, listOf(saque))!!.final.saldoCentavos)
        assertEquals(800, projetar(ancoras, listOf(saque), conta = "corrente")!!.final.saldoCentavos)
        // Sem a âncora dela, a conta Dinheiro ainda não tem saldo próprio.
        assertNull(projetar(ancoras, listOf(saque), conta = "carteira"))
    }

    @Test
    fun `vale a ancora mais recente, e a conta sem ancora propria segue a do caixa todo`() {
        val ancoras = listOf(
            Ancora("corrente", dia(1), 1_000),
            Ancora("corrente", dia(8), 2_000),
            Ancora(null, dia(12), 500),
        )
        val p = projetar(
            ancoras,
            listOf(
                realizado(6, -100, conta = "corrente"),
                realizado(9, -100, conta = "corrente"),
                realizado(10, -50, conta = "carteira"),
                realizado(13, -30, conta = "carteira"),
                realizado(14, -20),
                realizado(15, -10, conta = "antiga"),
            ),
        )
        assertEquals(2_500 - 100 - 30 - 20 - 10, p!!.final.saldoCentavos)
    }

    @Test
    fun `o realizado sem ancora a seguir fica de fora, e o previsto entra`() {
        val p = projetar(
            listOf(Ancora("corrente", dia(1), 1_000)),
            listOf(realizado(5, -100, conta = "carteira"), previsto(6, -200, conta = "carteira")),
        )
        assertEquals(800, p!!.final.saldoCentavos)
    }

    @Test
    fun `sem ancora de conta do fluxo de caixa nao ha saldo`() {
        assertNull(projetar(emptyList(), listOf(previsto(5, -100))))
        assertNull(projetar(listOf(Ancora("reserva", dia(1), 1_000)), listOf(previsto(5, -100))))
    }

    @Test
    fun `a marca decide o fluxo de caixa, nao o tipo`() {
        val marcadas = listOf(
            Conta("caixinha", "Caixinha", TipoConta.INVESTIMENTO, "p1", fluxoDeCaixa = true),
            Conta("paralela", "Paralela", TipoConta.CAIXA, "p1", fluxoDeCaixa = false),
        )
        val p = SaldoProjetado.projetar(
            listOf(Ancora("caixinha", dia(1), 5_000), Ancora("paralela", dia(1), 70_000)),
            listOf(
                previsto(5, -300, conta = "caixinha"),
                previsto(6, -900, conta = "paralela"),
                // Da conta fora do fluxo para a de dentro: é dinheiro entrando no fluxo.
                lancamento(8, 1_000, StatusLancamento.PREVISTO, Natureza.TRANSFERENCIA, conta = "caixinha", contraConta = "paralela"),
            ),
            marcadas,
            dia(1),
            dia(31),
        )!!
        assertEquals(5_000, saldo(p, 1))
        assertEquals(4_700, saldo(p, 5))
        assertEquals(4_700, saldo(p, 6))
        assertEquals(5_700, saldo(p, 8))
    }

    @Test
    fun `numa conta, valem so a ancora dela e o que cada lancamento move nela`() {
        val ancoras = listOf(Ancora("corrente", dia(1), 1_000), Ancora("carteira", dia(1), 300), Ancora(null, dia(1), 5_000))
        val lancamentos = listOf(
            previsto(5, -200, conta = "corrente"),
            previsto(6, -50, conta = "carteira"),
            previsto(7, -70),
            realizado(1, -999, conta = "corrente"),
            realizado(8, -100, conta = "corrente"),
            // Pix da carteira para a corrente: sai de uma e chega na outra.
            lancamento(9, -40, StatusLancamento.REALIZADO, Natureza.TRANSFERENCIA, conta = "carteira", contraConta = "corrente"),
        )

        val corrente = projetar(ancoras, lancamentos, conta = "corrente")!!
        assertEquals(1_000, saldo(corrente, 1))
        assertEquals(800, saldo(corrente, 5))
        assertEquals(700, saldo(corrente, 8))
        assertEquals(740, saldo(corrente, 9))
        assertEquals(210, projetar(ancoras, lancamentos, conta = "carteira")!!.final.saldoCentavos)
        // O total tem as duas contas, a âncora do caixa todo e o lançamento sem conta.
        assertEquals(6_300 - 200 - 50 - 70 - 100, projetar(ancoras, lancamentos)!!.final.saldoCentavos)
    }

    @Test
    fun `a conta sem ancora propria, ou fora do fluxo de caixa, nao tem saldo so dela`() {
        // No total, a carteira segue a âncora do caixa todo. Sozinha, não tem de onde partir.
        val ancoras = listOf(Ancora(null, dia(1), 1_000), Ancora("corrente", dia(1), 10), Ancora("reserva", dia(1), 50_000))
        assertNull(projetar(ancoras, listOf(previsto(5, -100, conta = "carteira")), conta = "carteira"))
        assertNull(projetar(ancoras, emptyList(), conta = "reserva"))
    }

    @Test(expected = IllegalArgumentException::class)
    fun `o fim antes do inicio e recusado`() {
        projetar(listOf(Ancora(null, dia(1), 1_000)), emptyList(), inicio = 10, fim = 9)
    }
}
