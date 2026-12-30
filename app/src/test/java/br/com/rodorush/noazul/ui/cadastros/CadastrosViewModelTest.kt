package br.com.rodorush.noazul.ui.cadastros

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.cadastro.Cadastro
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.ErroCadastro
import br.com.rodorush.noazul.cadastro.Pessoa
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import br.com.rodorush.noazul.ui.AncoraRepositoryFalso
import br.com.rodorush.noazul.ui.LancamentoRepositoryFalso
import br.com.rodorush.noazul.ui.comum.INTERVALO_DO_DIA_MS
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class CadastrosViewModelTest {

    private val despachante = UnconfinedTestDispatcher()
    private val auth = AuthRepositoryFalso(Usuario(uid = "ana", nome = null))
    private val casas = CasaRepositoryFalso(mutableMapOf("ana" to "casa1"))
    private val repositorio = CadastroRepositoryFalso()
    private val lancamentos = LancamentoRepositoryFalso()
    private val ancoras = AncoraRepositoryFalso()
    private var hoje = LocalDate.of(2026, 12, 17)
    private val viewModel by lazy {
        CadastrosViewModel(auth, casas, repositorio, lancamentos, ancoras) { hoje }
    }

    @Before
    fun prepara() = Dispatchers.setMain(despachante)

    @After
    fun limpa() = Dispatchers.resetMain()

    /** O estado só anda com alguém olhando, como a tela. */
    private fun TestScope.observar() {
        backgroundScope.launch { viewModel.estado.collect {} }
    }

    private fun pronto() = viewModel.estado.value as EstadoCadastros.Pronto

    @Test
    fun `le os cadastros da casa da conta, cada lista em ordem alfabetica`() = runTest(despachante) {
        repositorio.dados("casa1").pessoas.value = listOf(Pessoa("p2", "bia"), Pessoa("p1", "Ana"), Pessoa("p3", "Álvaro"))
        observar()

        val estado = pronto()
        assertEquals("casa1", estado.hid)
        assertEquals(listOf("Álvaro", "Ana", "bia"), estado.cadastros.pessoas.map { it.nome })
    }

    @Test
    fun `sem casa avisa, e tentar de novo acha a casa criada depois`() = runTest(despachante) {
        casas.casas.clear()
        observar()
        assertEquals(EstadoCadastros.SemCasa, viewModel.estado.value)

        casas.casas["ana"] = "casa1"
        viewModel.tentarDeNovo()
        assertEquals("casa1", pronto().hid)
    }

    @Test
    fun `a falha na leitura vira erro, e tentar de novo le outra vez`() = runTest(despachante) {
        repositorio.falharLeitura = true
        observar()
        assertEquals(EstadoCadastros.Erro, viewModel.estado.value)

        repositorio.falharLeitura = false
        viewModel.tentarDeNovo()
        assertEquals("casa1", pronto().hid)
    }

    @Test
    fun `a volta a tela depois da parada nao passa pelo carregando`() = runTest(despachante) {
        repositorio.dados("casa1").pessoas.value = listOf(Pessoa("p1", "Ana"))
        val primeira = backgroundScope.launch { viewModel.estado.collect {} }
        assertEquals("casa1", pronto().hid)
        primeira.cancel()
        advanceTimeBy(6_000)

        val vistos = mutableListOf<EstadoCadastros>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }

        assertTrue(vistos.none { it is EstadoCadastros.Carregando })
        assertEquals(listOf("Ana"), pronto().cadastros.pessoas.map { it.nome })
    }

    @Test
    fun `a troca de conta passa pelo carregando e le os cadastros da casa da conta nova`() = runTest(despachante) {
        casas.casas["bia"] = "casa2"
        repositorio.dados("casa2").pessoas.value = listOf(Pessoa("p9", "Caio"))
        val vistos = mutableListOf<EstadoCadastros>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }
        assertEquals("casa1", pronto().hid)
        vistos.clear()

        auth.usuario.value = Usuario(uid = "bia", nome = null)
        assertEquals(EstadoCadastros.Carregando, vistos.first())
        assertEquals("casa2", pronto().hid)
        assertEquals(listOf("Caio"), pronto().cadastros.pessoas.map { it.nome })

        auth.usuario.value = null
        assertEquals(EstadoCadastros.SemCasa, viewModel.estado.value)
    }

    @Test
    fun `salvar grava na casa com o nome sem espaco nas pontas`() = runTest(despachante) {
        observar()

        assertNull(viewModel.salvar(Pessoa("", "  Dani  ")))

        assertEquals(listOf("casa1" to Pessoa("", "Dani")), repositorio.salvos)
    }

    @Test
    fun `o nome completo da pessoa vai sem espaco nas pontas e, vazio, sai do cadastro`() = runTest(despachante) {
        observar()

        assertNull(viewModel.salvar(Pessoa("", "Dani", nomeCompleto = " Dani Exemplo ")))
        assertNull(viewModel.salvar(Pessoa("", "Dani", nomeCompleto = "  ")))

        assertEquals(
            listOf("casa1" to Pessoa("", "Dani", nomeCompleto = "Dani Exemplo"), "casa1" to Pessoa("", "Dani")),
            repositorio.salvos,
        )
    }

    @Test
    fun `o cadastro invalido nao e gravado e devolve o erro`() = runTest(despachante) {
        repositorio.dados("casa1").pessoas.value = listOf(Pessoa("p1", "Ana"))
        repositorio.dados("casa1").contas.value = listOf(Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p1"))
        observar()

        assertEquals(ErroCadastro.NOME_VAZIO, viewModel.salvar(Pessoa("", "   ")))
        assertEquals(
            ErroCadastro.CONTA_DEBITO_INVALIDA,
            viewModel.salvar(Cartao("", "Cartão", "p1", "reserva", 3, 10)),
        )
        assertEquals(ErroCadastro.MAE_INVALIDA, viewModel.salvar(Categoria("", "Uber", mae = "nao-existe")))
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `antes de ler a casa nada e gravado`() = runTest(despachante) {
        casas.casas.clear()
        observar()

        assertEquals(ErroCadastro.INDISPONIVEL, viewModel.salvar(Pessoa("", "Dani")))
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `a recusa do servidor vira aviso, que some depois de visto`() = runTest(despachante) {
        observar()
        repositorio.recusar = true

        assertNull(viewModel.salvar(Pessoa("", "Dani")))
        assertEquals(AvisoCadastros.FALHA_AO_SALVAR, viewModel.aviso.value)

        viewModel.avisoVisto()
        assertNull(viewModel.aviso.value)
    }

    @Test
    fun `arquivar grava a copia arquivada`() = runTest(despachante) {
        repositorio.dados("casa1").pessoas.value = listOf(Pessoa("p1", "Ana", uid = "ana"))
        observar()

        assertNull(viewModel.salvar(pronto().cadastros.pessoas.single().copy(arquivada = true)))

        assertEquals(listOf("casa1" to Pessoa("p1", "Ana", uid = "ana", arquivada = true)), repositorio.salvos)
    }

    private val corrente = Conta("corrente", "Corrente", TipoConta.CAIXA, "p1")
    private val cashback = Conta("cashback", "Cashback", TipoConta.INVESTIMENTO, "p1", mae = "corrente", recebeCashback = true)

    private fun recebido(dia: Int, valor: Long) =
        Lancamento("c$dia", LocalDate.of(2026, 12, dia), "Cashback", valor, StatusLancamento.REALIZADO, Natureza.RECEITA, conta = "cashback")

    @Test
    fun `a conta fora do fluxo traz o saldo dela, e conferir grava so a ancora dela`() = runTest(despachante) {
        repositorio.dados("casa1").contas.value = listOf(corrente, cashback)
        ancoras.lista.value = listOf(
            Ancora("corrente", LocalDate.of(2026, 12, 1), 9_999),
            Ancora("cashback", LocalDate.of(2026, 12, 14), 5_000),
        )
        lancamentos.lancamentos.value = listOf(recebido(14, 1), recebido(15, 47), recebido(17, 30))
        observar()

        assertEquals(setOf("cashback"), pronto().foraDoFluxo.keys)
        val doCashback = pronto().foraDoFluxo.getValue("cashback").contas.single()
        assertEquals(5_077L, doCashback.esperadoNoBanco)
        assertEquals(cashback, doCashback.conta)
        // A âncora da conta do fluxo, mais antiga, não alarga a leitura.
        assertEquals("casa1" to LocalDate.of(2026, 12, 14), lancamentos.cortes.last())

        assertTrue(viewModel.conferir("cashback", 5_100))
        assertEquals(listOf("casa1" to listOf(Ancora("cashback", LocalDate.of(2026, 12, 16), 5_070))), ancoras.gravadas)

        assertFalse(viewModel.conferir("corrente", 1))
        ancoras.recusar = true
        assertTrue(viewModel.conferir("cashback", 5_100))
        assertEquals(AvisoCadastros.FALHA_AO_CONFERIR, viewModel.aviso.value)
    }

    @Test
    fun `com a tela aberta na virada do dia, a conferencia vale no dia em que e salva`() = runTest(despachante) {
        repositorio.dados("casa1").contas.value = listOf(corrente, cashback)
        ancoras.lista.value = listOf(Ancora("cashback", LocalDate.of(2026, 12, 14), 5_000))
        lancamentos.lancamentos.value = listOf(recebido(15, 47), recebido(17, 30))
        observar()

        // O do dia 17 passa a estar na âncora, que agora é a do fim dele.
        hoje = LocalDate.of(2026, 12, 18)
        assertTrue(viewModel.conferir("cashback", 5_100))
        assertEquals(listOf("casa1" to listOf(Ancora("cashback", LocalDate.of(2026, 12, 17), 5_100))), ancoras.gravadas)
    }

    @Test
    fun `na virada do dia, a tela aberta mostra o saldo do dia novo, sem piscar`() = runTest(despachante) {
        repositorio.dados("casa1").contas.value = listOf(corrente, cashback)
        ancoras.lista.value = listOf(Ancora("cashback", LocalDate.of(2026, 12, 14), 5_000))
        lancamentos.lancamentos.value = listOf(recebido(15, 47))
        val vistos = mutableListOf<EstadoCadastros>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }
        assertEquals(hoje, pronto().foraDoFluxo.getValue("cashback").hoje)
        vistos.clear()

        hoje = LocalDate.of(2026, 12, 18)
        advanceTimeBy(INTERVALO_DO_DIA_MS + 1)
        assertEquals(hoje, pronto().foraDoFluxo.getValue("cashback").hoje)
        assertTrue(vistos.none { it is EstadoCadastros.Carregando })
    }

    @Test
    fun `sem conta fora do fluxo nada mais se le, e a falha nos saldos nao derruba os cadastros`() = runTest(despachante) {
        repositorio.dados("casa1").contas.value = listOf(corrente)
        observar()
        assertTrue(lancamentos.cortes.isEmpty())

        lancamentos.falharDesde = LocalDate.of(2026, 12, 16)
        repositorio.dados("casa1").contas.value = listOf(corrente, cashback)
        assertEquals(listOf("Corrente", "Cashback"), pronto().cadastros.contas.map { it.nome })
        assertTrue(pronto().foraDoFluxo.isEmpty())
    }

    private class AuthRepositoryFalso(inicial: Usuario?) : AuthRepository {
        override val usuario = MutableStateFlow(inicial)
        override suspend fun entrarComGoogle(idToken: String) = Unit
        override suspend fun sair() = Unit
    }

    private class CasaRepositoryFalso(val casas: MutableMap<String, String>) : CasaRepository {
        override suspend fun casaDe(uid: String): String? = casas[uid]
    }

    private class DadosDaCasa {
        val pessoas = MutableStateFlow<List<Pessoa>>(emptyList())
        val contas = MutableStateFlow<List<Conta>>(emptyList())
        val cartoes = MutableStateFlow<List<Cartao>>(emptyList())
        val categorias = MutableStateFlow<List<Categoria>>(emptyList())
    }

    private class CadastroRepositoryFalso : CadastroRepository {
        private val casas = mutableMapOf<String, DadosDaCasa>()
        val salvos = mutableListOf<Pair<String, Cadastro>>()
        var falharLeitura = false
        var recusar = false

        fun dados(hid: String) = casas.getOrPut(hid) { DadosDaCasa() }

        private fun <T> lendo(origem: Flow<T>): Flow<T> = flow {
            if (falharLeitura) throw IllegalStateException("leitura falhou")
            origem.collect { emit(it) }
        }

        override fun pessoas(hid: String) = lendo(dados(hid).pessoas)
        override fun contas(hid: String) = lendo(dados(hid).contas)
        override fun cartoes(hid: String) = lendo(dados(hid).cartoes)
        override fun categorias(hid: String) = lendo(dados(hid).categorias)
        override fun nomesDosLugares(hid: String): Flow<NomesDosLugares> = error("a tela não os usa")
        override fun darNome(hid: String, mudanca: MudancaDeNome, aoFalhar: () -> Unit) = error("a tela não o grava")

        override fun salvar(hid: String, cadastro: Cadastro, aoFalhar: () -> Unit): String {
            if (recusar) aoFalhar() else salvos += hid to cadastro
            return cadastro.id
        }
    }
}
