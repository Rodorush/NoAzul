package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ValidacaoLancamentoTest {

    private val base = Cadastros(
        contas = listOf(
            Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
            Conta("antiga", "Antiga", TipoConta.CAIXA, "p1", arquivada = true),
            Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p1"),
            Conta("caixinha", "Caixinha", TipoConta.INVESTIMENTO, "p1", fluxoDeCaixa = true),
            Conta("paralela", "Paralela", TipoConta.CAIXA, "p1", fluxoDeCaixa = false),
        ),
        categorias = listOf(
            Categoria("transporte", "Transporte"),
            Categoria("uber", "Uber", mae = "transporte"),
            Categoria("velha", "Velha", arquivada = true),
        ),
    )

    private val despesa = Lancamento(
        id = "",
        data = LocalDate.of(2026, 12, 20),
        descricao = "Mercado",
        valorCentavos = -12345,
        status = StatusLancamento.PREVISTO,
        natureza = Natureza.DESPESA,
    )

    private val importado = despesa.copy(id = "imp-1", status = StatusLancamento.REALIZADO, origem = Origem.IMPORT)

    private val hoje = LocalDate.of(2026, 12, 17)

    private fun validar(l: Lancamento, original: Lancamento? = null) = ValidacaoLancamento.validar(l, base, original, hoje)

    @Test
    fun `aceita receita e despesa manuais, com ou sem conta e categoria`() {
        assertNull(validar(despesa))
        assertNull(validar(despesa.copy(natureza = Natureza.RECEITA, valorCentavos = 500_000)))
        assertNull(validar(despesa.copy(conta = "corrente", categoria = "uber")))
        assertNull(validar(despesa.copy(categoria = "transporte")))
    }

    @Test
    fun `o vinculo com a recorrencia nao se poe, nao se troca e nao se tira`() {
        val gerado = despesa.copy(id = "aluguel-2026-12", recorrencia = "aluguel")
        assertNull(validar(gerado.copy(status = StatusLancamento.REALIZADO, data = hoje), gerado))
        assertNull(validar(gerado.copy(valorCentavos = -1), gerado))
        assertEquals(ErroLancamento.RECORRENCIA_IMUTAVEL, validar(gerado.copy(recorrencia = null), gerado))
        assertEquals(ErroLancamento.RECORRENCIA_IMUTAVEL, validar(gerado.copy(recorrencia = "outra"), gerado))
        assertEquals(ErroLancamento.RECORRENCIA_IMUTAVEL, validar(despesa.copy(id = "m1", recorrencia = "aluguel"), despesa.copy(id = "m1")))
    }

    @Test
    fun `conta e categoria arquivadas continuam valendo`() {
        assertNull(validar(despesa.copy(conta = "antiga", categoria = "velha")))
    }

    @Test
    fun `a descricao tem de 1 a 200 caracteres`() {
        assertEquals(ErroLancamento.DESCRICAO_VAZIA, validar(despesa.copy(descricao = "  ")))
        assertEquals(ErroLancamento.DESCRICAO_LONGA, validar(despesa.copy(descricao = "d".repeat(201))))
        assertNull(validar(despesa.copy(descricao = "ç".repeat(200))))
    }

    @Test
    fun `o valor e diferente de zero e tem o sinal da natureza`() {
        assertEquals(ErroLancamento.VALOR_INVALIDO, validar(despesa.copy(valorCentavos = 0)))
        assertEquals(ErroLancamento.VALOR_INVALIDO, validar(despesa.copy(valorCentavos = 100)))
        assertEquals(
            ErroLancamento.VALOR_INVALIDO,
            validar(despesa.copy(natureza = Natureza.RECEITA, valorCentavos = -100)),
        )
    }

    @Test
    fun `o investimento marcado no fluxo de caixa recebe lancamento`() {
        assertNull(validar(despesa.copy(conta = "caixinha")))
    }

    @Test
    fun `o lancamento numa conta que saiu do fluxo de caixa se edita, mas nenhum passa para ela`() {
        val naParalela = despesa.copy(id = "m1", conta = "paralela")
        assertNull(validar(naParalela.copy(descricao = "Feira"), original = naParalela))
        assertEquals(
            ErroLancamento.CONTA_INVALIDA,
            validar(despesa.copy(id = "m2", conta = "paralela"), original = despesa.copy(id = "m2", conta = "corrente")),
        )
    }

    @Test
    fun `a conta tem de ser do fluxo de caixa da casa, e a categoria tem de existir`() {
        assertEquals(ErroLancamento.CONTA_INVALIDA, validar(despesa.copy(conta = "reserva")))
        assertEquals(ErroLancamento.CONTA_INVALIDA, validar(despesa.copy(conta = "paralela")))
        assertEquals(ErroLancamento.CONTA_INVALIDA, validar(despesa.copy(conta = "nao-existe")))
        assertEquals(ErroLancamento.CATEGORIA_INVALIDA, validar(despesa.copy(categoria = "nao-existe")))
    }

    @Test
    fun `o app nao lanca fatura nem importado, e a contraConta vai so na transferencia`() {
        assertEquals(ErroLancamento.NATUREZA_INVALIDA, validar(despesa.copy(natureza = Natureza.FATURA)))
        assertEquals(ErroLancamento.NATUREZA_INVALIDA, validar(despesa.copy(contraConta = "reserva")))
        assertEquals(ErroLancamento.NATUREZA_INVALIDA, validar(despesa.copy(origem = Origem.IMPORT)))
        assertEquals(ErroLancamento.NATUREZA_INVALIDA, validar(aporte.copy(origem = Origem.IMPORT)))
    }

    private val aporte = despesa.copy(
        descricao = "Aporte",
        valorCentavos = -30_000,
        natureza = Natureza.TRANSFERENCIA,
        conta = "corrente",
        contraConta = "reserva",
    )

    @Test
    fun `aceita aporte, resgate e transferencia entre contas do fluxo`() {
        assertNull(validar(aporte))
        assertNull(validar(aporte.copy(descricao = "Resgate", valorCentavos = 10_000)))
        assertNull(validar(aporte.copy(descricao = "Pix", contraConta = "caixinha")))
        assertNull(validar(aporte.copy(conta = "caixinha", contraConta = "corrente", valorCentavos = 5_000)))
    }

    @Test
    fun `a transferencia tem valor diferente de zero`() {
        assertEquals(ErroLancamento.VALOR_INVALIDO, validar(aporte.copy(valorCentavos = 0)))
    }

    @Test
    fun `a transferencia tem a conta do lado do fluxo de caixa`() {
        assertEquals(ErroLancamento.CONTA_INVALIDA, validar(aporte.copy(conta = null)))
        assertEquals(ErroLancamento.CONTA_INVALIDA, validar(aporte.copy(conta = "paralela")))
        assertEquals(ErroLancamento.CONTA_INVALIDA, validar(aporte.copy(conta = "reserva", contraConta = "paralela")))
    }

    @Test
    fun `a contraConta e outra conta da casa, de qualquer tipo`() {
        assertEquals(ErroLancamento.CONTRA_CONTA_INVALIDA, validar(aporte.copy(contraConta = null)))
        assertEquals(ErroLancamento.CONTRA_CONTA_INVALIDA, validar(aporte.copy(contraConta = "corrente")))
        assertEquals(ErroLancamento.CONTRA_CONTA_INVALIDA, validar(aporte.copy(contraConta = "nao-existe")))
        assertNull(validar(aporte.copy(contraConta = "paralela")))
        assertNull(validar(aporte.copy(contraConta = "antiga")))
    }

    @Test
    fun `a transferencia numa conta que saiu do fluxo de caixa se edita`() {
        val naParalela = aporte.copy(id = "t1", conta = "paralela")
        assertNull(validar(naParalela.copy(status = StatusLancamento.REALIZADO, data = hoje), original = naParalela))
    }

    @Test
    fun `no importado muda so a categoria`() {
        assertNull(validar(importado.copy(categoria = "uber"), original = importado))
        assertNull(validar(importado.copy(categoria = null), original = importado.copy(categoria = "uber")))
        assertEquals(
            ErroLancamento.IMPORTADO_IMUTAVEL,
            validar(importado.copy(valorCentavos = -1), original = importado),
        )
        assertEquals(
            ErroLancamento.IMPORTADO_IMUTAVEL,
            validar(importado.copy(status = StatusLancamento.PREVISTO), original = importado),
        )
        assertEquals(
            ErroLancamento.IMPORTADO_IMUTAVEL,
            validar(importado.copy(origem = Origem.MANUAL), original = importado),
        )
        assertEquals(
            ErroLancamento.CATEGORIA_INVALIDA,
            validar(importado.copy(categoria = "nao-existe"), original = importado),
        )
    }

    @Test
    fun `o realizado manual nao tem data depois de hoje, e o previsto futuro vale`() {
        val realizada = despesa.copy(status = StatusLancamento.REALIZADO)
        assertEquals(ErroLancamento.REALIZADO_FUTURO, validar(realizada))
        assertEquals(ErroLancamento.REALIZADO_FUTURO, validar(realizada.copy(data = hoje.plusDays(1))))
        assertNull(validar(realizada.copy(data = hoje)))
        assertNull(validar(realizada.copy(data = hoje.minusMonths(1))))
        assertNull(validar(despesa))
    }

    @Test
    fun `o importado realizado com data futura continua aceitando a categoria`() {
        assertNull(validar(importado.copy(categoria = "uber"), original = importado))
    }

    @Test
    fun `a transferencia importada aceita a categoria`() {
        val aporte = importado.copy(descricao = "Aporte", natureza = Natureza.TRANSFERENCIA, contraConta = "reserva")
        assertNull(validar(aporte.copy(categoria = "transporte"), original = aporte))
    }
}
