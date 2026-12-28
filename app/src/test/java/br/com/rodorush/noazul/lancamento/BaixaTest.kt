package br.com.rodorush.noazul.lancamento

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test

/** Que previsto se paga está em `casos/baixa-do-previsto.json`. Aqui fica o que a transação faz com o servidor. */
class BaixaTest {

    private val luz = Lancamento(
        "luz", LocalDate.of(2027, 1, 12), "Luz", -20_000, StatusLancamento.PREVISTO, Natureza.DESPESA, conta = "corrente",
    )
    private val doBanco = luz.copy(
        id = "cap-x", data = LocalDate.of(2027, 1, 10), valorCentavos = -21_000, status = StatusLancamento.REALIZADO,
        origem = Origem.CAPTURA, captura = "x",
    )
    private val paga = comBaixa(luz, doBanco)

    @Test
    fun `so o previsto em aberto se paga`() {
        assertEquals(PassoDaBaixa.GRAVAR, passoDaBaixa(luz, avisoExiste = true, paga))
        // Outro aviso já o pagou, ou ele foi apagado.
        assertEquals(PassoDaBaixa.MUDOU, passoDaBaixa(luz.copy(status = StatusLancamento.REALIZADO), avisoExiste = true, paga))
        assertEquals(PassoDaBaixa.MUDOU, passoDaBaixa(null, avisoExiste = true, paga))
    }

    @Test
    fun `sem o do aviso, a baixa ja foi dada ou nao se da`() {
        assertEquals(PassoDaBaixa.JA_FEITA, passoDaBaixa(paga, avisoExiste = false, paga))
        assertEquals(PassoDaBaixa.MUDOU, passoDaBaixa(luz, avisoExiste = false, paga))
        assertEquals(PassoDaBaixa.MUDOU, passoDaBaixa(null, avisoExiste = false, paga))
    }
}
