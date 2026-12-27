package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MenorSaldoTest {

    private val hoje = dia(12, 10)
    private val ontem = hoje.minusDays(1)
    private val nu = Conta("nu", "Nubank", TipoConta.CAIXA, "p1")
    private val inter = Conta("inter", "Inter", TipoConta.CAIXA, "p1")

    private fun dia(mes: Int, dia: Int, ano: Int = 2026) = LocalDate.of(ano, mes, dia)

    private fun previsto(data: LocalDate, valorCentavos: Long, conta: String? = "nu") = Lancamento(
        id = "$conta-$data-$valorCentavos",
        data = data,
        descricao = "Conta",
        valorCentavos = valorCentavos,
        status = StatusLancamento.PREVISTO,
        natureza = if (valorCentavos > 0) Natureza.RECEITA else Natureza.DESPESA,
        conta = conta,
    )

    private fun menores(
        vararg lancamentos: Lancamento,
        contas: List<Conta> = listOf(nu, inter),
        ancoras: List<Ancora> = listOf(Ancora("nu", ontem, 10_000), Ancora("inter", ontem, 5_000)),
        em: LocalDate = hoje,
    ) = MenoresSaldos.de(ancoras, lancamentos.toList(), contas, em)

    @Test
    fun `cada conta tem o menor saldo dela, com o dia, mesmo positivo`() {
        val m = menores(previsto(dia(12, 20), -4_000), previsto(dia(1, 5, 2027), 9_000), previsto(dia(12, 15), -1_000, "inter"))

        assertEquals(dia(1, 31, 2027), m.ate)
        assertEquals(
            listOf(
                MenorSaldo(nu, SaldoDoDia(dia(12, 20), 6_000), null),
                MenorSaldo(inter, SaldoDoDia(dia(12, 15), 4_000), null),
            ),
            m.contas,
        )
        assertEquals(MenorSaldo(null, SaldoDoDia(dia(12, 20), 10_000), null), m.total)
        assertTrue(m.noVermelho.isEmpty())
    }

    @Test
    fun `sem nada previsto, o menor saldo e o de hoje`() {
        assertEquals(MenorSaldo(nu, SaldoDoDia(hoje, 10_000), null), menores().contas.first())
    }

    @Test
    fun `avisa a conta que fica no vermelho, com o primeiro dia e o pior`() {
        val m = menores(previsto(dia(12, 20), -10_500), previsto(dia(1, 5, 2027), -3_000), previsto(dia(1, 8, 2027), 20_000))

        assertEquals(listOf(MenorSaldo(nu, SaldoDoDia(dia(1, 5, 2027), -3_500), dia(12, 20))), m.noVermelho)
    }

    @Test
    fun `o saldo em zero nao e vermelho`() {
        assertTrue(menores(previsto(dia(12, 20), -10_000)).noVermelho.isEmpty())
        assertEquals(1, menores(previsto(dia(12, 20), -10_001)).noVermelho.size)
    }

    @Test
    fun `no mesmo dia, a entrada cobre a saida`() {
        assertTrue(menores(previsto(dia(12, 20), -15_000), previsto(dia(12, 20), 6_000)).noVermelho.isEmpty())
    }

    @Test
    fun `a que entra primeiro no vermelho vem antes`() {
        val m = menores(previsto(dia(1, 5, 2027), -90_000), previsto(dia(12, 15), -6_000, "inter"))

        assertEquals(listOf("inter", "nu"), m.noVermelho.map { it.conta!!.id })
    }

    @Test
    fun `a conta ja no vermelho avisa hoje, e o previsto atrasado conta`() {
        val negativa = listOf(Ancora("nu", ontem, -100), Ancora("inter", ontem, 5_000))
        assertEquals(listOf(MenorSaldo(nu, SaldoDoDia(hoje, -100), hoje)), menores(ancoras = negativa).noVermelho)

        // Venceu em 01/12 e ainda não foi pago: sai do saldo de hoje.
        assertEquals(listOf(MenorSaldo(nu, SaldoDoDia(hoje, -2_000), hoje)), menores(previsto(dia(12, 1), -12_000)).noVermelho)
    }

    @Test
    fun `a conta sem conferencia, a arquivada e a de fora do fluxo ficam sem menor saldo`() {
        val arquivada = Conta("velha", "Velha", TipoConta.CAIXA, "p1", arquivada = true)
        val reserva = Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p1")
        val m = menores(
            previsto(dia(12, 20), -90_000, "inter"),
            previsto(dia(12, 20), -90_000, "velha"),
            previsto(dia(12, 20), -90_000, "reserva"),
            contas = listOf(nu, inter, arquivada, reserva),
            ancoras = listOf(Ancora("nu", ontem, 500_000), Ancora("velha", ontem, 1), Ancora("reserva", ontem, 1)),
        )

        assertEquals(listOf(nu), m.contas.map { it.conta })
        assertTrue(m.noVermelho.isEmpty())
    }

    @Test
    fun `a transferencia entre contas tira de uma e cobre a outra`() {
        val fatura = previsto(dia(1, 11, 2027), -12_000, "inter")
        val pix = previsto(dia(1, 10, 2027), -8_000).copy(natureza = Natureza.TRANSFERENCIA, contraConta = "inter")

        assertEquals(listOf("inter"), menores(fatura).noVermelho.map { it.conta!!.id })
        val coberta = menores(fatura, pix)
        assertTrue(coberta.noVermelho.isEmpty())
        assertEquals(listOf(2_000L, 1_000L), coberta.contas.map { it.menor.saldoCentavos })
    }

    @Test
    fun `o total avisa so quando nenhuma conta avisa`() {
        val semConta = previsto(dia(12, 20), -20_000, conta = null)
        assertEquals(listOf(MenorSaldo(null, SaldoDoDia(dia(12, 20), -5_000), dia(12, 20))), menores(semConta).noVermelho)

        assertEquals(listOf<Conta?>(nu), menores(semConta, previsto(dia(12, 15), -11_000)).noVermelho.map { it.conta })
    }

    @Test
    fun `so diz que a conta ja esta no vermelho quando o banco mostra isso`() {
        fun aviso(noBanco: Long?, vararg previstos: Lancamento) =
            menores(*previstos, ancoras = listOf(Ancora("nu", ontem, noBanco ?: 0))).noVermelho.single().aviso(hoje, noBanco)
        val atrasado = previsto(ontem, -12_000)
        val depois = previsto(dia(12, 20), -30_000)

        assertEquals(AvisoNoVermelho.JA_ESTA, aviso(-2_000))
        assertEquals(AvisoNoVermelho.JA_ESTA_E_PIORA, aviso(-2_000, depois))
        assertEquals(AvisoNoVermelho.JA_ESTA_E_PIORA, aviso(-2_000, atrasado))
        // O que falta receber hoje melhora o saldo sem tirá-lo do vermelho: ele não piora.
        assertEquals(AvisoNoVermelho.JA_ESTA, aviso(-2_000, previsto(hoje, 500)))
        // Há R$ 100,00 no banco, e o atrasado de R$ 120,00 ainda não saiu.
        assertEquals(AvisoNoVermelho.FICA_HOJE, aviso(10_000, atrasado))
        assertEquals(AvisoNoVermelho.ENTRA_E_PIORA, aviso(10_000, atrasado, depois))
        assertEquals(AvisoNoVermelho.FICA, aviso(10_000, depois))
        assertEquals(AvisoNoVermelho.FICA_HOJE, aviso(null, atrasado))
    }

    @Test
    fun `sem nenhuma conferencia nao ha menor saldo`() {
        val m = menores(previsto(dia(12, 20), -1), ancoras = emptyList())

        assertTrue(m.contas.isEmpty())
        assertNull(m.total)
        assertTrue(m.noVermelho.isEmpty())
    }

    @Test
    fun `o periodo acaba no fim do mes seguinte`() {
        val fevereiro = previsto(dia(2, 1, 2027), -90_000)
        assertTrue(menores(fevereiro).noVermelho.isEmpty())
        assertEquals(dia(2, 28, 2027), menores(em = dia(1, 1, 2027)).ate)
        assertEquals(dia(2, 1, 2027), menores(fevereiro, em = dia(1, 1, 2027)).noVermelho.single().primeiroNegativo)
    }
}
