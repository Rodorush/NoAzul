package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.lancamento.Transferencia.Gravacao
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

class TransferenciaTest {

    private val contas = listOf(
        Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
        Conta("caixinha", "Caixinha", TipoConta.INVESTIMENTO, "p1", fluxoDeCaixa = true),
        Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p1"),
        Conta("paralela", "Paralela", TipoConta.CAIXA, "p1", fluxoDeCaixa = false),
    )

    private fun gravacao(de: String, para: String, original: Lancamento? = null) =
        Transferencia.gravacao(de, para, 30_000, contas, original?.conta)

    private fun lancamento(g: Gravacao) = Lancamento(
        id = "t1",
        data = LocalDate.of(2026, 12, 20),
        descricao = "Transferência",
        valorCentavos = g.valorCentavos,
        status = StatusLancamento.PREVISTO,
        natureza = Natureza.TRANSFERENCIA,
        conta = g.conta,
        contraConta = g.contraConta,
    )

    @Test
    fun `o aporte sai da conta do fluxo`() {
        assertEquals(Gravacao("corrente", "reserva", -30_000), gravacao("corrente", "reserva"))
    }

    @Test
    fun `o resgate entra na conta do fluxo`() {
        assertEquals(Gravacao("corrente", "reserva", 30_000), gravacao("reserva", "corrente"))
    }

    @Test
    fun `entre contas do fluxo, a conta e a de onde o dinheiro sai`() {
        assertEquals(Gravacao("corrente", "caixinha", -30_000), gravacao("corrente", "caixinha"))
        assertEquals(Gravacao("caixinha", "corrente", -30_000), gravacao("caixinha", "corrente"))
    }

    @Test
    fun `sem conta do fluxo, fica a de origem, para a validacao recusar`() {
        assertEquals(Gravacao("paralela", "reserva", -30_000), gravacao("paralela", "reserva"))
    }

    @Test
    fun `de e para voltam como foram escolhidos`() {
        for ((de, para) in listOf("corrente" to "reserva", "reserva" to "corrente", "caixinha" to "corrente")) {
            assertEquals(de to para, Transferencia.deEPara(lancamento(gravacao(de, para))))
        }
    }

    @Test
    fun `a transferencia importada, sem conta, sai do caixa todo`() {
        val importada = lancamento(Gravacao("x", "reserva", -30_000)).copy(conta = null)
        assertEquals(null to "reserva", Transferencia.deEPara(importada))
    }

    @Test
    fun `editar depois de a conta sair do fluxo de caixa nao vira a transferencia de lado`() {
        // A paralela estava no fluxo quando o resgate foi lançado nela.
        val original = lancamento(Gravacao("paralela", "reserva", 30_000))
        assertEquals(Gravacao("paralela", "reserva", 30_000), gravacao("reserva", "paralela", original))
        // A paralela como origem, para outra conta fora do fluxo, também segue na conta.
        val aporte = lancamento(Gravacao("paralela", "reserva", -30_000))
        assertEquals(Gravacao("paralela", "reserva", -30_000), gravacao("paralela", "reserva", aporte))
    }
}
