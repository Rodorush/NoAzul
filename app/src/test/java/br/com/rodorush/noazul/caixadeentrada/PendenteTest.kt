package br.com.rodorush.noazul.caixadeentrada

import java.time.Instant
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PendenteTest {

    private val aviso = Pendente(
        id = "c1",
        pacote = "com.exemplo.banco",
        titulo = "Compra aprovada",
        texto = "Compra de R$ 12,34 em LOJA EXEMPLO",
        postedAt = Instant.parse("2026-12-21T02:30:00Z"),
        status = StatusPendente.NAO_ENTENDIDA,
    )

    @Test
    fun `o dia do aviso e o de Brasilia`() {
        // 02h30Z de 21/12 são 23h30 de 20/12 em Brasília.
        assertEquals(LocalDate.of(2026, 12, 20), aviso.dia)
        assertEquals(LocalDate.of(2026, 12, 21), aviso.copy(postedAt = Instant.parse("2026-12-21T03:00:00Z")).dia)
    }

    @Test
    fun `a descartada expira 30 dias depois do aviso, no mesmo instante`() {
        val comNanos = aviso.copy(postedAt = Instant.parse("2026-12-21T02:30:00.123456789Z"))
        assertEquals(Instant.parse("2027-01-20T02:30:00.123456789Z"), comNanos.expiraEm)
    }

    @Test
    fun `o lancamento que resolve a captura tem o id da Cloud Function`() {
        assertEquals("cap-c1", aviso.idDoLancamento)
    }

    @Test
    fun `a descricao sugerida e o titulo, ou o texto sem titulo, num espaco so e no tamanho da descricao`() {
        assertEquals("Compra aprovada", aviso.descricaoSugerida)
        assertEquals("Compra de R$ 12,34 em LOJA EXEMPLO", aviso.copy(titulo = null).descricaoSugerida)
        assertEquals("Compra de R$ 12,34 em LOJA EXEMPLO", aviso.copy(titulo = "  ").descricaoSugerida)
        assertEquals("Uber te devolveu", aviso.copy(titulo = "  Uber \n te\tdevolveu ").descricaoSugerida)
        assertEquals(200, aviso.copy(titulo = "x".repeat(250)).descricaoSugerida.length)
    }

    @Test
    fun `le o status e o motivo pelos valores da Cloud Function`() {
        assertEquals(StatusPendente.NAO_ENTENDIDA, StatusPendente.de("naoEntendida"))
        assertEquals(StatusPendente.SEM_CADASTRO, StatusPendente.de("semCadastro"))
        assertNull(StatusPendente.de("lancada"))
        assertEquals(
            listOf(
                "semCartao", "cartaoAmbiguo", "semConta", "contaAmbigua", "contaForaDoFluxo", "contraContaAmbigua",
                "semContaDinheiro", "semCompra", "falhaNaLeitura",
            ),
            MotivoSemCadastro.entries.map { it.valor },
        )
        assertEquals(MotivoSemCadastro.CONTA_FORA_DO_FLUXO, MotivoSemCadastro.de("contaForaDoFluxo"))
        assertNull(MotivoSemCadastro.de("outro"))
    }
}
