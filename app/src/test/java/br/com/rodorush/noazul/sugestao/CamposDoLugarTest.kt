package br.com.rodorush.noazul.sugestao

import br.com.rodorush.noazul.lancamento.Natureza
import org.junit.Assert.assertEquals
import org.junit.Test

class CamposDoLugarTest {

    private val naPadaria = LugarConhecido("Padaria", Natureza.DESPESA, conta = "inter", categoria = "comida")
    private val semNada = LugarConhecido("Feira", Natureza.DESPESA)
    private val noCartao = LugarConhecido("Livraria", null, cartao = "visa", categoria = "livros")
    private val pix = LugarConhecido("Pix da casa", Natureza.TRANSFERENCIA, conta = "nu", para = "inter")

    /** Os campos depois de tocar nos [lugares], um depois do outro, a partir de [this]. */
    private fun CamposDoLugar.tocando(vararg lugares: LugarConhecido, contaInicial: String = ""): CamposDoLugar {
        var anterior = CamposDoLugar()
        return lugares.fold(this) { campos, lugar -> campos.com(lugar, anterior, contaInicial).also { anterior = CamposDoLugar.de(lugar) } }
    }

    @Test
    fun `o toque preenche o que a linha mostra, por cima do que havia`() {
        val escolhidos = CamposDoLugar(conta = "nu", categoria = "lazer")

        assertEquals(CamposDoLugar(conta = "inter", categoria = "comida"), escolhidos.tocando(naPadaria))
        assertEquals(CamposDoLugar(conta = "nu", cartao = "visa", categoria = "livros"), escolhidos.tocando(noCartao))
    }

    @Test
    fun `o que o casal escolheu fica quando a linha nao mostra outro`() {
        val escolhidos = CamposDoLugar(conta = "nu", categoria = "lazer")

        assertEquals(escolhidos, escolhidos.tocando(semNada))
        assertEquals(escolhidos, escolhidos.tocando(semNada, contaInicial = "inter"))
    }

    @Test
    fun `o que veio do lugar anterior nao sobra no seguinte`() {
        assertEquals(CamposDoLugar(), CamposDoLugar().tocando(naPadaria, semNada))
        assertEquals(CamposDoLugar(), CamposDoLugar().tocando(noCartao, semNada))
        // A conta volta à do formulário aberto dentro de uma conta.
        assertEquals(CamposDoLugar(conta = "nu"), CamposDoLugar(conta = "nu").tocando(naPadaria, semNada, contaInicial = "nu"))
    }

    @Test
    fun `o que o casal mudou depois do toque e escolha dele`() {
        val anterior = CamposDoLugar.de(naPadaria)
        val mudados = CamposDoLugar().com(naPadaria, CamposDoLugar(), "").copy(categoria = "lazer")

        assertEquals(CamposDoLugar(categoria = "lazer"), mudados.com(semNada, anterior, ""))
    }

    @Test
    fun `sem conta, escolhido a mao, continua sem conta`() {
        assertEquals(CamposDoLugar(), CamposDoLugar(conta = "").tocando(semNada, contaInicial = "nu"))
    }

    @Test
    fun `a transferencia preenche o De e o Para, e sem origem parte da conta do formulario`() {
        assertEquals(CamposDoLugar(de = "nu", para = "inter"), CamposDoLugar().tocando(pix))
        assertEquals(CamposDoLugar(), CamposDoLugar().tocando(pix, semNada))

        val semPontas = pix.copy(conta = null, para = null)
        assertEquals(CamposDoLugar(conta = "nu", de = "nu"), CamposDoLugar(conta = "nu").tocando(semPontas, contaInicial = "nu"))
    }
}
