package br.com.rodorush.noazul.ui.coletor

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.captura.PermissoesColetor
import br.com.rodorush.noazul.casa.CasaRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ColetorViewModelTest {

    private val despachante = StandardTestDispatcher()
    private val permissoes = PermissoesFalsas()
    private val auth = AuthRepositoryFalso(Usuario(uid = "ana", nome = null))
    private val casas = CasaRepositoryFalso()
    private val viewModel by lazy { ColetorViewModel(permissoes, auth, casas) }

    @Before
    fun prepara() = Dispatchers.setMain(despachante)

    @After
    fun limpa() = Dispatchers.resetMain()

    @Test
    fun `comeca verificando e sem nada liberado`() {
        assertEquals(EstadoColetor(false, false, EstadoCasa.VERIFICANDO), viewModel.estado.value)
    }

    @Test
    fun `atualizar le as permissoes e acha a casa`() = runTest(despachante) {
        permissoes.acesso = true
        permissoes.bateria = true
        casas.casas["ana"] = "casa1"

        viewModel.atualizar()
        advanceUntilIdle()

        assertEquals(EstadoColetor(true, true, EstadoCasa.ENCONTRADA), viewModel.estado.value)
    }

    @Test
    fun `sem casa avisa, e a volta a tela acha a casa criada depois`() = runTest(despachante) {
        viewModel.atualizar()
        advanceUntilIdle()
        assertEquals(EstadoCasa.NAO_ENCONTRADA, viewModel.estado.value.casa)

        casas.casas["ana"] = "casa1"
        viewModel.atualizar()
        advanceUntilIdle()
        assertEquals(EstadoCasa.ENCONTRADA, viewModel.estado.value.casa)
    }

    @Test
    fun `a permissao dada fora do app aparece na volta a tela`() = runTest(despachante) {
        viewModel.atualizar()
        advanceUntilIdle()
        assertEquals(false, viewModel.estado.value.acessoNotificacoes)

        permissoes.acesso = true
        viewModel.atualizar()
        assertEquals(true, viewModel.estado.value.acessoNotificacoes)
    }

    @Test
    fun `a troca de conta procura a casa da conta nova`() = runTest(despachante) {
        casas.casas["ana"] = "casa1"
        viewModel.atualizar()
        advanceUntilIdle()
        assertEquals(EstadoCasa.ENCONTRADA, viewModel.estado.value.casa)

        auth.usuario.value = Usuario(uid = "caio", nome = null)
        viewModel.atualizar()
        advanceUntilIdle()

        assertEquals(EstadoCasa.NAO_ENCONTRADA, viewModel.estado.value.casa)
    }

    @Test
    fun `a casa achada para a conta anterior durante a troca nao vale para a nova`() = runTest(despachante) {
        casas.casas["ana"] = "casa1"
        casas.atrasos["ana"] = 1_000
        viewModel.atualizar()
        auth.usuario.value = Usuario(uid = "caio", nome = null)
        viewModel.atualizar()
        advanceUntilIdle()

        assertEquals(EstadoCasa.NAO_ENCONTRADA, viewModel.estado.value.casa)
    }

    @Test
    fun `sem sessao a casa fica como nao encontrada`() = runTest(despachante) {
        auth.usuario.value = null
        casas.casas["ana"] = "casa1"

        viewModel.atualizar()
        advanceUntilIdle()

        assertEquals(EstadoCasa.NAO_ENCONTRADA, viewModel.estado.value.casa)
    }

    private class PermissoesFalsas : PermissoesColetor {
        var acesso = false
        var bateria = false
        override fun acessoNotificacoes() = acesso
        override fun bateriaSemRestricao() = bateria
    }

    private class AuthRepositoryFalso(inicial: Usuario?) : AuthRepository {
        override val usuario = MutableStateFlow(inicial)
        override suspend fun entrarComGoogle(idToken: String) = Unit
        override suspend fun sair() = Unit
    }

    private class CasaRepositoryFalso : CasaRepository {
        val casas = mutableMapOf<String, String>()

        /** Demora da resposta por uid, em ms do relógio virtual do teste. */
        val atrasos = mutableMapOf<String, Long>()

        override suspend fun casaDe(uid: String): String? {
            delay(atrasos[uid] ?: 0)
            return casas[uid]
        }
    }
}
