package br.com.rodorush.noazul.cadastro

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ValidacaoCadastroTest {

    private val base = Cadastros(
        pessoas = listOf(Pessoa("ana", "Ana"), Pessoa("bia", "Bia", arquivada = true)),
        contas = listOf(
            Conta("corrente", "Corrente", TipoConta.CAIXA, "ana"),
            Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "ana"),
        ),
        categorias = listOf(
            Categoria("transporte", "Transporte"),
            Categoria("uber", "Uber", mae = "transporte"),
            Categoria("lazer", "Lazer"),
        ),
    )

    private fun cartao(contaDebito: String = "corrente", fechamento: Int = 3, vencimento: Int = 10) =
        Cartao("", "Cartão", "ana", contaDebito, fechamento, vencimento)

    @Test
    fun `o nome tem de 1 a 60 caracteres`() {
        assertNull(ValidacaoCadastro.nome("n".repeat(60)))
        assertNull(ValidacaoCadastro.nome("ç".repeat(60)))
        assertEquals(ErroCadastro.NOME_LONGO, ValidacaoCadastro.nome("n".repeat(61)))
        assertEquals(ErroCadastro.NOME_VAZIO, ValidacaoCadastro.nome(""))
        assertEquals(ErroCadastro.NOME_VAZIO, ValidacaoCadastro.nome("   "))
    }

    @Test
    fun `a pessoa so precisa do nome`() {
        assertNull(ValidacaoCadastro.validar(Pessoa("", "Dani"), base))
        assertEquals(ErroCadastro.NOME_VAZIO, ValidacaoCadastro.validar(Pessoa("", ""), base))
    }

    @Test
    fun `o titular da conta tem de ser pessoa da casa, arquivada ou nao`() {
        assertNull(ValidacaoCadastro.validar(Conta("", "Nova", TipoConta.CAIXA, "bia"), base))
        assertEquals(
            ErroCadastro.TITULAR_INVALIDO,
            ValidacaoCadastro.validar(Conta("", "Nova", TipoConta.CAIXA, "caio"), base),
        )
        assertEquals(
            ErroCadastro.TITULAR_INVALIDO,
            ValidacaoCadastro.validar(Conta("", "Nova", TipoConta.CAIXA, ""), base),
        )
    }

    @Test
    fun `o tipo da conta nao muda depois de criado`() {
        assertEquals(
            ErroCadastro.TIPO_IMUTAVEL,
            ValidacaoCadastro.validar(Conta("corrente", "Corrente", TipoConta.INVESTIMENTO, "ana"), base),
        )
        assertNull(ValidacaoCadastro.validar(Conta("corrente", "Conta da Ana", TipoConta.CAIXA, "bia"), base))
    }

    @Test
    fun `a conta nasce no fluxo de caixa pelo tipo, e a marca nao depende dele`() {
        assertTrue(Conta("", "Nova", TipoConta.CAIXA, "ana").fluxoDeCaixa)
        assertFalse(Conta("", "Nova", TipoConta.INVESTIMENTO, "ana").fluxoDeCaixa)
        assertNull(ValidacaoCadastro.validar(Conta("", "Caixinha", TipoConta.INVESTIMENTO, "ana", fluxoDeCaixa = true), base))
        assertNull(ValidacaoCadastro.validar(Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "ana", fluxoDeCaixa = true), base))
        assertNull(ValidacaoCadastro.validar(Conta("corrente", "Corrente", TipoConta.CAIXA, "ana", fluxoDeCaixa = false), base))
    }

    @Test
    fun `a conta que debita um cartao ativo nao sai do fluxo de caixa`() {
        val comCartoes = base.copy(
            contas = base.contas + Conta("outra", "Outra", TipoConta.CAIXA, "ana"),
            cartoes = listOf(cartao().copy(id = "k1"), cartao(contaDebito = "outra").copy(id = "k2", arquivada = true)),
        )
        assertEquals(
            ErroCadastro.CONTA_DEBITA_CARTAO,
            ValidacaoCadastro.validar(Conta("corrente", "Corrente", TipoConta.CAIXA, "ana", fluxoDeCaixa = false), comCartoes),
        )
        assertNull(ValidacaoCadastro.validar(Conta("corrente", "Corrente", TipoConta.CAIXA, "ana", arquivada = true), comCartoes))
        // O cartão arquivado não prende a conta.
        assertNull(ValidacaoCadastro.validar(Conta("outra", "Outra", TipoConta.CAIXA, "ana", fluxoDeCaixa = false), comCartoes))
    }

    @Test
    fun `o cartao so debita em conta corrente do fluxo de caixa`() {
        val contas = base.copy(
            contas = base.contas + listOf(
                Conta("paralela", "Paralela", TipoConta.CAIXA, "ana", fluxoDeCaixa = false),
                Conta("caixinha", "Caixinha", TipoConta.INVESTIMENTO, "ana", fluxoDeCaixa = true),
            ),
        )
        assertEquals(ErroCadastro.CONTA_DEBITO_INVALIDA, ValidacaoCadastro.validar(cartao(contaDebito = "paralela"), contas))
        assertEquals(ErroCadastro.CONTA_DEBITO_INVALIDA, ValidacaoCadastro.validar(cartao(contaDebito = "caixinha"), contas))
    }

    @Test
    fun `o cartao so debita em conta caixa que existe`() {
        assertNull(ValidacaoCadastro.validar(cartao(), base))
        assertEquals(ErroCadastro.CONTA_DEBITO_INVALIDA, ValidacaoCadastro.validar(cartao(contaDebito = "reserva"), base))
        assertEquals(ErroCadastro.CONTA_DEBITO_INVALIDA, ValidacaoCadastro.validar(cartao(contaDebito = "nao-existe"), base))
    }

    @Test
    fun `os dias do cartao vao de 1 a 31`() {
        assertNull(ValidacaoCadastro.validar(cartao(fechamento = 1, vencimento = 31), base))
        assertEquals(ErroCadastro.DIA_INVALIDO, ValidacaoCadastro.validar(cartao(fechamento = 0), base))
        assertEquals(ErroCadastro.DIA_INVALIDO, ValidacaoCadastro.validar(cartao(vencimento = 32), base))
    }

    @Test
    fun `o titular do cartao tem de ser pessoa da casa`() {
        assertEquals(ErroCadastro.TITULAR_INVALIDO, ValidacaoCadastro.validar(cartao().copy(titular = "caio"), base))
    }

    @Test
    fun `a subcategoria fica sob uma categoria de primeiro nivel que existe`() {
        assertNull(ValidacaoCadastro.validar(Categoria("", "Combustível", mae = "transporte"), base))
        assertEquals(ErroCadastro.MAE_INVALIDA, ValidacaoCadastro.validar(Categoria("", "Neta", mae = "uber"), base))
        assertEquals(ErroCadastro.MAE_INVALIDA, ValidacaoCadastro.validar(Categoria("", "Órfã", mae = "nao-existe"), base))
    }

    @Test
    fun `a subcategoria muda de mae, mas o nivel nao muda`() {
        assertNull(ValidacaoCadastro.validar(Categoria("uber", "Uber", mae = "lazer"), base))
        assertEquals(ErroCadastro.NIVEL_IMUTAVEL, ValidacaoCadastro.validar(Categoria("uber", "Uber"), base))
        assertEquals(
            ErroCadastro.NIVEL_IMUTAVEL,
            ValidacaoCadastro.validar(Categoria("lazer", "Lazer", mae = "transporte"), base),
        )
    }

    @Test
    fun `o nome invalido vem antes dos outros erros`() {
        assertEquals(ErroCadastro.NOME_VAZIO, ValidacaoCadastro.validar(cartao(contaDebito = "reserva").copy(nome = ""), base))
    }
}
