package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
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
        cartoes = listOf(
            Cartao("nu", "Nubank", "p1", contaDebito = "corrente", diaFechamento = 20, diaVencimento = 28),
            Cartao("velho", "Velho", "p1", contaDebito = "corrente", diaFechamento = 5, diaVencimento = 12, arquivada = true),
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

    /** A fatura de dezembro do cartão nu, como nasce das compras. */
    private val fatura = despesa.copy(
        id = "fatura-nu-2026-12",
        data = LocalDate.of(2026, 12, 28),
        descricao = "Fatura Nubank",
        natureza = Natureza.FATURA,
        conta = "corrente",
        cartao = "nu",
    )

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
    fun `no lancado pelo push muda so a categoria`() {
        val doPush = despesa.copy(id = "cap-x1", status = StatusLancamento.REALIZADO, origem = Origem.CAPTURA, captura = "x1")
        assertNull(validar(doPush.copy(categoria = "uber"), original = doPush))
        assertNull(validar(doPush.copy(categoria = null), original = doPush.copy(categoria = "uber")))
        assertEquals(ErroLancamento.DO_PUSH_IMUTAVEL, validar(doPush.copy(valorCentavos = -1), original = doPush))
        assertEquals(ErroLancamento.DO_PUSH_IMUTAVEL, validar(doPush.copy(descricao = "Outra"), original = doPush))
        assertEquals(ErroLancamento.DO_PUSH_IMUTAVEL, validar(doPush.copy(origem = Origem.MANUAL), original = doPush))
        assertEquals(ErroLancamento.CATEGORIA_INVALIDA, validar(doPush.copy(categoria = "nao-existe"), original = doPush))
        // O app não cria o do push: ele chega pela Cloud Function.
        assertEquals(ErroLancamento.NATUREZA_INVALIDA, validar(doPush.copy(id = "")))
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

    @Test
    fun `aceita a fatura do cartao, prevista ou paga, no id do mes dela`() {
        assertNull(validar(fatura))
        assertNull(validar(fatura.copy(valorCentavos = -99_999), fatura))
        assertNull(validar(fatura.copy(status = StatusLancamento.REALIZADO, data = hoje)))
        assertNull(validar(fatura.copy(id = "fatura-velho-2027-01", cartao = "velho")))
    }

    @Test
    fun `a fatura tem cartao da casa, o id dele e a conta de debito`() {
        assertEquals(ErroLancamento.CARTAO_INVALIDO, validar(fatura.copy(id = "fatura-nao-existe-2026-12", cartao = "nao-existe")))
        for (id in listOf("f1", "fatura-nu-2026-13", "fatura-nu-2026-1", "fatura-velho-2026-12", "fatura-nu-2026-12-x")) {
            assertEquals(id, ErroLancamento.CARTAO_INVALIDO, validar(fatura.copy(id = id)))
        }
        assertEquals(ErroLancamento.CARTAO_INVALIDO, validar(fatura.copy(conta = "caixinha")))
        assertEquals(ErroLancamento.CARTAO_INVALIDO, validar(fatura.copy(conta = null)))
        // A gravada numa conta que deixou de ser a de débito continua nela.
        val antiga = fatura.copy(conta = "caixinha")
        assertNull(validar(antiga.copy(valorCentavos = -1), antiga))
    }

    @Test
    fun `a fatura tem o valor negativo, e o cartao vai so nela`() {
        assertEquals(ErroLancamento.VALOR_INVALIDO, validar(fatura.copy(valorCentavos = 100)))
        assertEquals(ErroLancamento.NATUREZA_INVALIDA, validar(despesa.copy(cartao = "nu")))
        assertEquals(ErroLancamento.NATUREZA_INVALIDA, validar(fatura.copy(cartao = null)))
        assertEquals(ErroLancamento.RECORRENCIA_IMUTAVEL, validar(fatura.copy(recorrencia = "aluguel")))
    }
}
