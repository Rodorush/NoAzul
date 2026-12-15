package br.com.rodorush.noazul.captura

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.casa.CasaRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ColetorTest {

    private val auth = AuthRepositoryFalso(Usuario(uid = "ana", nome = null))
    private val casas = CasaRepositoryFalso(mutableMapOf("ana" to "casa1"))
    private val capturas = CapturaRepositoryFalso()
    private val coletor = Coletor(setOf(BANCO), auth, casas, capturas)

    @Test
    fun `pacote fora da allowlist e descartado sem gravar`() = runTest {
        val resultado = coletor.receber(notificacao(pacote = "com.exemplo.mensagens"))

        assertEquals(ResultadoColeta.FORA_DA_ALLOWLIST, resultado)
        assertTrue(capturas.gravadas.isEmpty())
    }

    @Test
    fun `pacote da allowlist grava o texto bruto em nome de quem esta logado`() = runTest {
        val resultado = coletor.receber(notificacao())

        assertEquals(ResultadoColeta.GRAVADA, resultado)
        val esperada = Captura(
            pacote = BANCO,
            titulo = "Compra aprovada",
            texto = "Compra de R$ 12,34 em LOJA EXEMPLO",
            canal = CANAL,
            postedAtMillis = 1_700_000_000_000,
            userId = "ana",
            status = "nova",
        )
        assertEquals(listOf("casa1" to esperada), capturas.gravadas)
    }

    @Test
    fun `texto e titulo longos sao cortados no limite das regras`() = runTest {
        coletor.receber(notificacao(titulo = "t".repeat(600), texto = "x".repeat(5000)))

        val captura = capturas.gravadas.single().second
        assertEquals(Coletor.LIMITE_TITULO, captura.titulo!!.length)
        assertEquals(Coletor.LIMITE_TEXTO, captura.texto.length)
    }

    @Test
    fun `canal longo e cortado no limite das regras, e canal ausente ou em branco fica de fora`() = runTest {
        coletor.receber(notificacao(chave = "k1", canal = "c".repeat(300)))
        coletor.receber(notificacao(chave = "k2", canal = null))
        coletor.receber(notificacao(chave = "k3", canal = " "))

        val (longo, ausente, branco) = capturas.gravadas.map { it.second }
        assertEquals(Coletor.LIMITE_CANAL, longo.canal!!.length)
        assertNull(ausente.canal)
        assertNull(branco.canal)
    }

    @Test
    fun `titulo em branco fica de fora e texto ausente vira vazio`() = runTest {
        coletor.receber(notificacao(chave = "k1", titulo = " ", texto = "só texto"))
        coletor.receber(notificacao(chave = "k2", titulo = "só título", texto = null))

        val (primeira, segunda) = capturas.gravadas.map { it.second }
        assertNull(primeira.titulo)
        assertEquals("só texto", primeira.texto)
        assertEquals("só título", segunda.titulo)
        assertEquals("", segunda.texto)
    }

    @Test
    fun `notificacao sem titulo nem texto nao grava`() = runTest {
        assertEquals(ResultadoColeta.VAZIA, coletor.receber(notificacao(titulo = null, texto = " ")))
        assertTrue(capturas.gravadas.isEmpty())
    }

    @Test
    fun `resumo de grupo nao grava`() = runTest {
        assertEquals(ResultadoColeta.RESUMO_DE_GRUPO, coletor.receber(notificacao(resumoDeGrupo = true)))
        assertTrue(capturas.gravadas.isEmpty())
    }

    @Test
    fun `a mesma notificacao entregue de novo grava uma vez`() = runTest {
        assertEquals(ResultadoColeta.GRAVADA, coletor.receber(notificacao()))
        assertEquals(ResultadoColeta.REPETIDA, coletor.receber(notificacao(postedAtMillis = 1_700_000_000_500)))
        assertEquals(1, capturas.gravadas.size)
    }

    @Test
    fun `duas compras iguais na mesma chave, com horas diferentes, gravam as duas`() = runTest {
        assertEquals(ResultadoColeta.GRAVADA, coletor.receber(notificacao()))
        val segunda = coletor.receber(
            notificacao(postedAtMillis = 1_700_000_060_000, quandoMillis = 1_700_000_060_000),
        )

        assertEquals(ResultadoColeta.GRAVADA, segunda)
        assertEquals(2, capturas.gravadas.size)
    }

    @Test
    fun `a mesma chave com texto novo grava de novo`() = runTest {
        coletor.receber(notificacao(texto = "Compra de R$ 12,34"))
        val resultado = coletor.receber(notificacao(texto = "Compra de R$ 56,78"))

        assertEquals(ResultadoColeta.GRAVADA, resultado)
        assertEquals(2, capturas.gravadas.size)
    }

    @Test
    fun `sem usuario logado nao grava`() = runTest {
        auth.usuario.value = null

        assertEquals(ResultadoColeta.SEM_USUARIO, coletor.receber(notificacao()))
        assertTrue(capturas.gravadas.isEmpty())
    }

    @Test
    fun `sem casa nao grava, e a mesma notificacao grava depois que a casa existe`() = runTest {
        casas.casas.clear()
        assertEquals(ResultadoColeta.SEM_CASA, coletor.receber(notificacao()))
        assertTrue(capturas.gravadas.isEmpty())

        casas.casas["ana"] = "casa1"
        assertEquals(ResultadoColeta.GRAVADA, coletor.receber(notificacao()))
    }

    @Test
    fun `o pacote do adb so entra na allowlist do debug`() {
        assertTrue(Allowlist.SHELL in Allowlist.doBuild(debug = true))
        assertFalse(Allowlist.SHELL in Allowlist.doBuild(debug = false))
        assertTrue(Allowlist.doBuild(debug = false).containsAll(Allowlist.bancos))
    }

    private fun notificacao(
        chave: String = "0|$BANCO|1|null|10001",
        pacote: String = BANCO,
        titulo: String? = "Compra aprovada",
        texto: String? = "Compra de R$ 12,34 em LOJA EXEMPLO",
        canal: String? = CANAL,
        postedAtMillis: Long = 1_700_000_000_000,
        quandoMillis: Long = 1_700_000_000_000,
        resumoDeGrupo: Boolean = false,
    ) = NotificacaoBruta(chave, pacote, titulo, texto, canal, postedAtMillis, quandoMillis, resumoDeGrupo)

    private class AuthRepositoryFalso(inicial: Usuario?) : AuthRepository {
        override val usuario = MutableStateFlow(inicial)
        override suspend fun entrarComGoogle(idToken: String) = Unit
        override suspend fun sair() = Unit
    }

    private class CasaRepositoryFalso(val casas: MutableMap<String, String>) : CasaRepository {
        override suspend fun casaDe(uid: String): String? = casas[uid]
    }

    private class CapturaRepositoryFalso : CapturaRepository {
        val gravadas = mutableListOf<Pair<String, Captura>>()
        override fun gravar(hid: String, captura: Captura) {
            gravadas += hid to captura
        }
    }

    private companion object {
        const val BANCO = "com.exemplo.banco"
        const val CANAL = "transacoes"
    }
}
