package br.com.rodorush.noazul.ui.comum

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ToqueDuploTest {

    private val toque = ToqueDuplo()

    @Test
    fun `o segundo toque no que mudou de lugar nao vale`() {
        assertTrue(toque.vale("tela", 100f, 200f, 1_000))
        toque.mudou()
        assertFalse(toque.vale("tela", 110f, 210f, 1_250))
        // O terceiro, ainda na mesma rajada, também não.
        assertFalse(toque.vale("tela", 100f, 200f, 1_499))
        assertTrue(toque.vale("tela", 100f, 200f, 1_500))
    }

    @Test
    fun `o toque repetido no mesmo botao vale`() {
        assertTrue(toque.vale("tela", 100f, 200f, 1_000))
        assertTrue(toque.vale("tela", 100f, 200f, 1_150))
        // O que mudou depois do segundo só recusa o próximo.
        toque.mudou()
        assertFalse(toque.vale("tela", 100f, 200f, 1_300))
    }

    @Test
    fun `dois toques em lugares diferentes valem`() {
        assertTrue(toque.vale("tela", 100f, 200f, 1_000))
        toque.mudou()
        assertTrue(toque.vale("tela", 100f, 240f, 1_250))
    }

    @Test
    fun `o segundo toque que cai na janela que se abriu ou no que ela cobria nao vale`() {
        assertTrue(toque.vale("tela", 100f, 200f, 1_000))
        assertFalse(toque.vale("dialogo", 100f, 200f, 1_250))
        assertTrue(toque.vale("dialogo", 100f, 200f, 2_000))
        assertFalse(toque.vale("tela", 100f, 200f, 2_250))
    }

    @Test
    fun `a mudanca sem toque nao recusa nada`() {
        toque.mudou()
        assertTrue(toque.vale("tela", 100f, 200f, 1_000))
    }
}
