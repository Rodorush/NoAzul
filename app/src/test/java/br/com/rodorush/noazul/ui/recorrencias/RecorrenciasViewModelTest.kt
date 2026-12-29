package br.com.rodorush.noazul.ui.recorrencias

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.cadastro.Cadastro
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.Pessoa
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.recorrencia.ErroRecorrencia
import br.com.rodorush.noazul.recorrencia.FalhaAoSalvar
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.RecorrenciaRepository
import br.com.rodorush.noazul.recorrencia.RegraDoDia
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class RecorrenciasViewModelTest {

    private val despachante = UnconfinedTestDispatcher()
    private val hoje = LocalDate.of(2026, 12, 18)
    private val auth = AuthRepositoryFalso(Usuario(uid = "ana", nome = null))
    private val casas = CasaRepositoryFalso(mutableMapOf("ana" to "casa1"))
    private val cadastros = CadastroRepositoryFalso()
    private val repositorio = RecorrenciaRepositoryFalso()
    private val viewModel by lazy { RecorrenciasViewModel(auth, casas, cadastros, repositorio) { hoje } }

    private val corrente = Conta("corrente", "Corrente", TipoConta.CAIXA, "p1")
    private val aluguel = Recorrencia(
        "aluguel", "Aluguel", -150_000, Natureza.DESPESA, RegraDoDia.DIA_FIXO, 25, conta = "corrente", geradoAte = YearMonth.of(2027, 1),
    )

    @Before
    fun prepara() = Dispatchers.setMain(despachante)

    @After
    fun limpa() = Dispatchers.resetMain()

    private fun TestScope.observar() {
        backgroundScope.launch { viewModel.estado.collect {} }
    }

    private fun pronto() = viewModel.estado.value as EstadoRecorrencias.Pronto

    @Test
    fun `traz as recorrencias em ordem alfabetica, com as contas e as categorias`() = runTest(despachante) {
        val agua = aluguel.copy(id = "agua", descricao = "Água")
        val banco = aluguel.copy(id = "banco", descricao = "banco")
        repositorio.lista.value = listOf(banco, aluguel, agua)
        cadastros.contas.value = listOf(corrente)
        cadastros.categorias.value = listOf(Categoria("moradia", "Moradia"))
        observar()

        assertEquals(listOf("agua", "aluguel", "banco"), pronto().recorrencias.map { it.id })
        assertEquals(listOf("corrente"), pronto().cadastros.contas.map { it.id })
        assertEquals(listOf("moradia"), pronto().cadastros.categorias.map { it.id })
    }

    @Test
    fun `salvar a nova grava sem espaco nas pontas, com a data de hoje`() = runTest(despachante) {
        observar()

        assertNull(viewModel.salvar(aluguel.copy(id = "", descricao = "  Aluguel  ", conta = null)))

        assertEquals(listOf(Salvo("casa1", aluguel.copy(id = "", conta = null), hoje)), repositorio.salvos)
    }

    @Test
    fun `salvar a mudanca e o arquivamento pede a gravacao da recorrencia`() = runTest(despachante) {
        cadastros.contas.value = listOf(corrente)
        repositorio.lista.value = listOf(aluguel)
        observar()

        assertNull(viewModel.salvar(aluguel.copy(valorCentavos = -160_000)))
        assertNull(viewModel.salvar(aluguel.copy(arquivada = true)))

        assertEquals(
            listOf(Salvo("casa1", aluguel.copy(valorCentavos = -160_000), hoje), Salvo("casa1", aluguel.copy(arquivada = true), hoje)),
            repositorio.salvos,
        )
    }

    @Test
    fun `a recorrencia invalida nao e gravada e devolve o erro`() = runTest(despachante) {
        observar()

        assertEquals(ErroRecorrencia.DESCRICAO_VAZIA, viewModel.salvar(aluguel.copy(id = "", descricao = " ")))
        assertEquals(ErroRecorrencia.CONTA_INVALIDA, viewModel.salvar(aluguel.copy(id = "")))
        assertEquals(ErroRecorrencia.DIA_INVALIDO, viewModel.salvar(aluguel.copy(id = "", conta = null, dia = 40)))
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `antes de ler a casa, ou com o id fora da lista, nada e gravado`() = runTest(despachante) {
        casas.casas.clear()
        observar()
        assertEquals(EstadoRecorrencias.SemCasa, viewModel.estado.value)
        assertEquals(ErroRecorrencia.INDISPONIVEL, viewModel.salvar(aluguel.copy(id = "")))

        casas.casas["ana"] = "casa1"
        viewModel.tentarDeNovo()
        assertEquals(ErroRecorrencia.INDISPONIVEL, viewModel.salvar(aluguel.copy(id = "sumiu")))
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `a falha na leitura vira erro, e a falta de rede e a recusa do servidor viram aviso`() = runTest(despachante) {
        repositorio.falharLeitura = true
        observar()
        assertEquals(EstadoRecorrencias.Erro, viewModel.estado.value)

        repositorio.falharLeitura = false
        viewModel.tentarDeNovo()
        repositorio.falha = FalhaAoSalvar.SEM_CONEXAO
        assertNull(viewModel.salvar(aluguel.copy(id = "", conta = null)))
        assertEquals(AvisoRecorrencias.SEM_CONEXAO, viewModel.aviso.value)

        repositorio.falha = FalhaAoSalvar.RECUSADA
        assertNull(viewModel.salvar(aluguel.copy(id = "", conta = null)))
        assertEquals(AvisoRecorrencias.FALHA_AO_SALVAR, viewModel.aviso.value)

        viewModel.avisoVisto()
        assertNull(viewModel.aviso.value)
    }

    @Test
    fun `a volta a tela depois da parada nao passa pelo carregando`() = runTest(despachante) {
        repositorio.lista.value = listOf(aluguel)
        val primeira = backgroundScope.launch { viewModel.estado.collect {} }
        assertEquals("casa1", pronto().hid)
        primeira.cancel()
        advanceTimeBy(6_000)

        val vistos = mutableListOf<EstadoRecorrencias>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }

        assertTrue(vistos.none { it is EstadoRecorrencias.Carregando })
        assertEquals(listOf("aluguel"), pronto().recorrencias.map { it.id })
    }

    @Test
    fun `a troca de conta passa pelo carregando e le a casa da conta nova`() = runTest(despachante) {
        casas.casas["bia"] = "casa2"
        val vistos = mutableListOf<EstadoRecorrencias>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }
        assertEquals("casa1", pronto().hid)
        vistos.clear()

        auth.usuario.value = Usuario(uid = "bia", nome = null)

        assertEquals(EstadoRecorrencias.Carregando, vistos.first())
        assertEquals("casa2", pronto().hid)
    }

    private class AuthRepositoryFalso(inicial: Usuario?) : AuthRepository {
        override val usuario = MutableStateFlow(inicial)
        override suspend fun entrarComGoogle(idToken: String) = Unit
        override suspend fun sair() = Unit
    }

    private class CasaRepositoryFalso(val casas: MutableMap<String, String>) : CasaRepository {
        override suspend fun casaDe(uid: String): String? = casas[uid]
    }

    private class CadastroRepositoryFalso : CadastroRepository {
        val contas = MutableStateFlow<List<Conta>>(emptyList())
        val categorias = MutableStateFlow<List<Categoria>>(emptyList())

        override fun pessoas(hid: String): Flow<List<Pessoa>> = emptyFlow()
        override fun contas(hid: String): Flow<List<Conta>> = contas
        override fun cartoes(hid: String): Flow<List<Cartao>> = emptyFlow()
        override fun categorias(hid: String): Flow<List<Categoria>> = categorias
        override fun nomesDosLugares(hid: String): Flow<NomesDosLugares> = error("a tela não os usa")
        override fun darNome(hid: String, mudanca: MudancaDeNome, aoFalhar: () -> Unit) = error("a tela não o grava")
        override fun salvar(hid: String, cadastro: Cadastro, aoFalhar: () -> Unit) = cadastro.id
    }

    private data class Salvo(val hid: String, val recorrencia: Recorrencia, val hoje: LocalDate)

    private class RecorrenciaRepositoryFalso : RecorrenciaRepository {
        val lista = MutableStateFlow<List<Recorrencia>>(emptyList())
        val salvos = mutableListOf<Salvo>()
        var falharLeitura = false
        var falha: FalhaAoSalvar? = null

        override fun todas(hid: String): Flow<List<Recorrencia>> = flow {
            if (falharLeitura) throw IllegalStateException("leitura falhou")
            lista.collect { emit(it) }
        }

        override fun salvar(hid: String, recorrencia: Recorrencia, hoje: LocalDate, aoFalhar: (FalhaAoSalvar) -> Unit) {
            val f = falha
            if (f != null) aoFalhar(f) else salvos += Salvo(hid, recorrencia, hoje)
        }

        override fun gerar(hid: String, id: String, contas: List<Conta>, hoje: LocalDate, aoTerminar: () -> Unit) = Unit
    }
}
