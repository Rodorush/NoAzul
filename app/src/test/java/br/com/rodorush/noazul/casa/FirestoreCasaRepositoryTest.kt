package br.com.rodorush.noazul.casa

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FirestoreCasaRepositoryTest {

    private val consulta = ConsultaFalsa()
    private val repositorio = FirestoreCasaRepository(consulta)

    @Test
    fun `acha a casa no servidor sem ir ao cache`() = runTest {
        consulta.servidor = { "casa1" }

        assertEquals("casa1", repositorio.casaDe("ana"))
        assertEquals(listOf(false), consulta.chamadas)
    }

    @Test
    fun `com o servidor falhando, acha a casa no cache`() = runTest {
        consulta.servidor = { error("sem rede") }
        consulta.cache = { "casa1" }

        assertEquals("casa1", repositorio.casaDe("ana"))
        assertEquals(listOf(false, true), consulta.chamadas)
    }

    @Test
    fun `sem casa no servidor, nao vai ao cache`() = runTest {
        consulta.servidor = { null }
        consulta.cache = { "casa-velha" }

        assertNull(repositorio.casaDe("ana"))
        assertEquals(listOf(false), consulta.chamadas)
    }

    @Test
    fun `com as duas falhando, devolve null e tenta de novo na proxima`() = runTest {
        consulta.servidor = { error("sem rede") }
        consulta.cache = { error("sem cache") }
        assertNull(repositorio.casaDe("ana"))

        consulta.servidor = { "casa1" }
        assertEquals("casa1", repositorio.casaDe("ana"))
    }

    @Test
    fun `a casa achada fica em memoria`() = runTest {
        consulta.servidor = { "casa1" }
        repositorio.casaDe("ana")
        consulta.servidor = { error("não devia consultar") }

        assertEquals("casa1", repositorio.casaDe("ana"))
        assertEquals(listOf(false), consulta.chamadas)
    }

    private class ConsultaFalsa : ConsultaCasa {
        var servidor: () -> String? = { null }
        var cache: () -> String? = { null }
        val chamadas = mutableListOf<Boolean>()

        override suspend fun casaDe(uid: String, soCache: Boolean): String? {
            chamadas += soCache
            return if (soCache) cache() else servidor()
        }
    }
}
