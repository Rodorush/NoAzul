package br.com.rodorush.noazul.recorrencia

import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.lancamento.Natureza
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ValidacaoRecorrenciaTest {

    private val base = Cadastros(
        contas = listOf(
            Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
            Conta("antiga", "Antiga", TipoConta.CAIXA, "p1", arquivada = true),
            Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p1"),
            Conta("caixinha", "Caixinha", TipoConta.INVESTIMENTO, "p1", fluxoDeCaixa = true),
            Conta("paralela", "Paralela", TipoConta.CAIXA, "p1", fluxoDeCaixa = false),
        ),
        categorias = listOf(Categoria("moradia", "Moradia"), Categoria("velha", "Velha", arquivada = true)),
    )

    private val aluguel = Recorrencia("", "Aluguel", -150_000, Natureza.DESPESA, RegraDoDia.DIA_FIXO, 10)

    private fun validar(r: Recorrencia, original: Recorrencia? = null) = ValidacaoRecorrencia.validar(r, base, original)

    @Test
    fun `aceita receita e despesa, com ou sem conta e categoria`() {
        assertNull(validar(aluguel))
        assertNull(validar(aluguel.copy(natureza = Natureza.RECEITA, valorCentavos = 500_000, regra = RegraDoDia.DIA_UTIL, dia = 5)))
        assertNull(validar(aluguel.copy(conta = "corrente", categoria = "moradia")))
        assertNull(validar(aluguel.copy(conta = "caixinha", categoria = "velha")))
        assertNull(validar(aluguel.copy(conta = "antiga")))
    }

    @Test
    fun `o valor tem o sinal da natureza, e a fatura nao se repete`() {
        assertEquals(ErroRecorrencia.VALOR_INVALIDO, validar(aluguel.copy(valorCentavos = 0)))
        assertEquals(ErroRecorrencia.VALOR_INVALIDO, validar(aluguel.copy(valorCentavos = 150_000)))
        assertEquals(ErroRecorrencia.VALOR_INVALIDO, validar(aluguel.copy(natureza = Natureza.RECEITA)))
        assertEquals(ErroRecorrencia.NATUREZA_INVALIDA, validar(aluguel.copy(natureza = Natureza.FATURA)))
    }

    @Test
    fun `a transferencia tem as duas contas, diferentes, e so ela tem a outra conta`() {
        val guardar = aluguel.copy(natureza = Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "reserva")
        assertNull(validar(guardar))
        assertNull(validar(guardar.copy(valorCentavos = 150_000)))
        assertEquals(ErroRecorrencia.VALOR_INVALIDO, validar(guardar.copy(valorCentavos = 0)))
        assertEquals(ErroRecorrencia.CONTA_INVALIDA, validar(guardar.copy(conta = null)))
        assertEquals(ErroRecorrencia.CONTA_INVALIDA, validar(guardar.copy(conta = "reserva", contraConta = "corrente")))
        assertEquals(ErroRecorrencia.CONTRA_CONTA_INVALIDA, validar(guardar.copy(contraConta = "corrente")))
        assertEquals(ErroRecorrencia.CONTRA_CONTA_INVALIDA, validar(guardar.copy(contraConta = null)))
        assertEquals(ErroRecorrencia.NATUREZA_INVALIDA, validar(guardar.copy(natureza = Natureza.DESPESA)))
    }

    @Test
    fun `o dia fixo vai de 1 a 31, e o dia util, de 1 a 23`() {
        assertNull(validar(aluguel.copy(dia = 31)))
        assertNull(validar(aluguel.copy(regra = RegraDoDia.DIA_UTIL, dia = 23)))
        assertEquals(ErroRecorrencia.DIA_INVALIDO, validar(aluguel.copy(dia = 0)))
        assertEquals(ErroRecorrencia.DIA_INVALIDO, validar(aluguel.copy(dia = 32)))
        assertEquals(ErroRecorrencia.DIA_INVALIDO, validar(aluguel.copy(regra = RegraDoDia.DIA_UTIL, dia = 24)))
    }

    @Test
    fun `a descricao tem de 1 a 200 caracteres`() {
        assertEquals(ErroRecorrencia.DESCRICAO_VAZIA, validar(aluguel.copy(descricao = " ")))
        assertEquals(ErroRecorrencia.DESCRICAO_LONGA, validar(aluguel.copy(descricao = "d".repeat(201))))
    }

    @Test
    fun `a conta e do fluxo de caixa, e a que ja estava gravada continua valendo`() {
        assertEquals(ErroRecorrencia.CONTA_INVALIDA, validar(aluguel.copy(conta = "reserva")))
        assertEquals(ErroRecorrencia.CONTA_INVALIDA, validar(aluguel.copy(conta = "paralela")))
        assertEquals(ErroRecorrencia.CONTA_INVALIDA, validar(aluguel.copy(conta = "nao-existe")))
        val naParalela = aluguel.copy(id = "r1", conta = "paralela")
        assertNull(validar(naParalela.copy(arquivada = true), naParalela))
    }

    @Test
    fun `a categoria tem de existir`() {
        assertEquals(ErroRecorrencia.CATEGORIA_INVALIDA, validar(aluguel.copy(categoria = "nao-existe")))
    }
}
