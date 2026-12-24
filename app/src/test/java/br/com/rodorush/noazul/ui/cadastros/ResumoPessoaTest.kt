package br.com.rodorush.noazul.ui.cadastros

import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.Pessoa
import br.com.rodorush.noazul.cadastro.TipoConta
import org.junit.Assert.assertEquals
import org.junit.Test

class ResumoPessoaTest {

    private val ana = Pessoa("ana", "Ana", uid = "uid-ana")
    private val bia = Pessoa("bia", "Bia")

    private val cadastros = Cadastros(
        pessoas = listOf(ana, bia),
        contas = listOf(
            Conta("c1", "Corrente", TipoConta.CAIXA, "ana"),
            Conta("c2", "Reserva", TipoConta.INVESTIMENTO, "ana"),
            Conta("c3", "Antiga", TipoConta.CAIXA, "ana", arquivada = true),
            Conta("c4", "Carteira", TipoConta.CAIXA, "bia"),
        ),
        cartoes = listOf(
            Cartao("k1", "Cartão", "ana", "c1", 3, 10),
            Cartao("k2", "Cartão antigo", "ana", "c1", 3, 10, arquivada = true),
        ),
    )

    @Test
    fun `conta so as contas e os cartoes ativos de que a pessoa e titular`() {
        assertEquals(ResumoPessoa(contas = 2, cartoes = 1, entrouNoApp = true), resumoDa(ana, cadastros))
    }

    @Test
    fun `a pessoa sem uid ainda nao entrou no app`() {
        assertEquals(ResumoPessoa(contas = 1, cartoes = 0, entrouNoApp = false), resumoDa(bia, cadastros))
    }

    @Test
    fun `a pessoa sem nada tem zero contas e zero cartoes`() {
        assertEquals(ResumoPessoa(0, 0, false), resumoDa(Pessoa("dani", "Dani"), cadastros))
    }
}
