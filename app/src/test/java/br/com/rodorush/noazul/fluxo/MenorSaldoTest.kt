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

/** O que os casos de `casos/menor-saldo.json` não cobrem: o banco que não se sabe, com o saldo negativo. */
class MenorSaldoTest {

    private val hoje = LocalDate.of(2026, 12, 10)
    private val corrente = Conta("corrente", "Corrente", TipoConta.CAIXA, "p1")

    private fun menor(ancora: Long, previsto: Long) = MenorSaldo.de(
        listOf(Ancora("corrente", hoje.minusDays(1), ancora)),
        listOf(
            Lancamento("a", hoje, "Conta", previsto, StatusLancamento.PREVISTO, Natureza.DESPESA, conta = "corrente"),
        ),
        listOf(corrente),
        hoje,
    )!!

    @Test
    fun `sem saber o que o banco mostra, nao diz que o saldo ja esta no vermelho`() {
        assertEquals(AvisoNoVermelho.FICA_HOJE, menor(ancora = -100, previsto = -1).aviso(hoje, noBanco = null))
    }

    @Test
    fun `sem dia no vermelho nao ha aviso, mesmo com o banco negativo`() {
        assertNull(menor(ancora = 500, previsto = -100).aviso(hoje, noBanco = -1))
    }
}
