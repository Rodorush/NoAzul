package br.com.rodorush.noazul.ui.login

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.CredencialGoogle
import br.com.rodorush.noazul.auth.LoginCanceladoException
import br.com.rodorush.noazul.auth.SemContaGoogleException
import br.com.rodorush.noazul.auth.Usuario
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class LoginViewModelTest {

    private val despachante = StandardTestDispatcher()
    private val auth = AuthRepositoryFalso()
    private val viewModel by lazy { LoginViewModel(auth) }

    @Before
    fun prepara() = Dispatchers.setMain(despachante)

    @After
    fun limpa() = Dispatchers.resetMain()

    @Test
    fun `login com sucesso repassa o token ao Firebase e volta ao ocioso`() = runTest(despachante) {
        viewModel.entrar(credencial { "token-sintetico" })
        advanceUntilIdle()

        assertEquals(listOf("token-sintetico"), auth.tokens)
        assertEquals(EstadoLogin.Ocioso, viewModel.estado.value)
    }

    @Test
    fun `fica em entrando enquanto o seletor esta aberto`() = runTest(despachante) {
        val token = CompletableDeferred<String>()
        viewModel.entrar(credencial { token.await() })
        advanceUntilIdle()
        assertEquals(EstadoLogin.Entrando, viewModel.estado.value)

        token.complete("token-sintetico")
        advanceUntilIdle()
        assertEquals(EstadoLogin.Ocioso, viewModel.estado.value)
    }

    @Test
    fun `segundo toque enquanto entra e ignorado`() = runTest(despachante) {
        val token = CompletableDeferred<String>()
        var aberturas = 0
        val seletor = credencial { aberturas++; token.await() }

        viewModel.entrar(seletor)
        advanceUntilIdle()
        viewModel.entrar(seletor)
        token.complete("token-sintetico")
        advanceUntilIdle()

        assertEquals(1, aberturas)
        assertEquals(1, auth.tokens.size)
    }

    @Test
    fun `seletor fechado volta ao ocioso sem erro e sem chamar o Firebase`() = runTest(despachante) {
        viewModel.entrar(credencial { throw LoginCanceladoException() })
        advanceUntilIdle()

        assertEquals(EstadoLogin.Ocioso, viewModel.estado.value)
        assertTrue(auth.tokens.isEmpty())
    }

    @Test
    fun `aparelho sem conta Google mostra o motivo proprio`() = runTest(despachante) {
        viewModel.entrar(credencial { throw SemContaGoogleException() })
        advanceUntilIdle()

        assertEquals(EstadoLogin.Falhou(MotivoFalha.SEM_CONTA_GOOGLE), viewModel.estado.value)
    }

    @Test
    fun `falha do Firebase vira erro generico e permite tentar de novo`() = runTest(despachante) {
        auth.falha = IllegalStateException("falha sintética")
        viewModel.entrar(credencial { "token-sintetico" })
        advanceUntilIdle()
        assertEquals(EstadoLogin.Falhou(MotivoFalha.ERRO), viewModel.estado.value)

        auth.falha = null
        viewModel.entrar(credencial { "token-sintetico" })
        advanceUntilIdle()
        assertEquals(EstadoLogin.Ocioso, viewModel.estado.value)
    }

    private fun credencial(obter: suspend () -> String) = object : CredencialGoogle {
        override suspend fun obterIdToken() = obter()
    }

    private class AuthRepositoryFalso : AuthRepository {
        val tokens = mutableListOf<String>()
        var falha: Exception? = null

        override val usuario: StateFlow<Usuario?> = MutableStateFlow(null)

        override suspend fun entrarComGoogle(idToken: String) {
            falha?.let { throw it }
            tokens += idToken
        }

        override suspend fun sair() = Unit
    }
}
