package br.com.rodorush.noazul.ui.patrimonio

import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.ui.AncoraRepositoryFalso
import br.com.rodorush.noazul.ui.AuthRepositoryFalso
import br.com.rodorush.noazul.ui.CadastroRepositoryFalso
import br.com.rodorush.noazul.ui.CasaRepositoryFalso
import br.com.rodorush.noazul.ui.LancamentoRepositoryFalso
import br.com.rodorush.noazul.ui.comum.INTERVALO_DO_DIA_MS
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class PatrimonioViewModelTest {

    private val despachante = UnconfinedTestDispatcher()
    private val auth = AuthRepositoryFalso(Usuario(uid = "ana", nome = null))
    private val casas = CasaRepositoryFalso(mutableMapOf("ana" to "casa1"))
    private val cadastros = CadastroRepositoryFalso()
    private val lancamentos = LancamentoRepositoryFalso()
    private val ancoras = AncoraRepositoryFalso()
    private var hoje = dia(17)
    private val viewModel by lazy { PatrimonioViewModel(auth, casas, cadastros, lancamentos, ancoras) { hoje } }

    private val corrente = Conta("corrente", "Corrente", TipoConta.CAIXA, "p1")
    private val cofre = Conta("cofre", "Cofre", TipoConta.INVESTIMENTO, "p1", mae = "corrente")

    @Before
    fun prepara() {
        Dispatchers.setMain(despachante)
        cadastros.contas.value = listOf(cofre, corrente)
        ancoras.lista.value = listOf(Ancora("corrente", dia(14), 100_000), Ancora("cofre", dia(1), 50_000))
        lancamentos.lancamentos.value = listOf(aporte(10, 1_000), aporte(15, 20_000), aporte(17, 3_000))
    }

    @After
    fun limpa() = Dispatchers.resetMain()

    private fun dia(d: Int): LocalDate = LocalDate.of(2026, 12, d)

    private fun aporte(d: Int, valor: Long) = Lancamento(
        "a$d", dia(d), "Aporte", -valor, StatusLancamento.REALIZADO, Natureza.TRANSFERENCIA,
        conta = "corrente", contraConta = "cofre",
    )

    /** O estado só anda com alguém olhando, como a tela. */
    private fun TestScope.observar() {
        backgroundScope.launch { viewModel.estado.collect {} }
    }

    private fun pronto() = viewModel.estado.value as EstadoPatrimonio.Pronto

    @Test
    fun `soma todas as contas, lidas desde a conferencia mais antiga, com a subconta depois da mae`() = runTest(despachante) {
        observar()

        // O aporte do dia 10 já estava no saldo conferido da corrente, e ainda não no do cofre.
        assertEquals(listOf("corrente" to 77_000L, "cofre" to 74_000L), pronto().patrimonio.contas.map { it.conta.id to it.esperadoNoBanco })
        assertEquals(151_000L, pronto().patrimonio.total)
        assertEquals("Corrente › Cofre", pronto().nomes["cofre"])
        assertEquals("casa1" to dia(1), lancamentos.cortes.last())
    }

    @Test
    fun `conferir grava so a ancora da conta de fora do fluxo, e a recusa vira aviso`() = runTest(despachante) {
        observar()

        assertTrue(viewModel.conferir("cofre", 80_000))
        assertEquals(listOf("casa1" to listOf(Ancora("cofre", dia(16), 77_000))), ancoras.gravadas)
        assertFalse(viewModel.conferir("corrente", 1))
        assertFalse(viewModel.conferir("outra", 1))
        assertEquals(1, ancoras.gravadas.size)

        ancoras.recusar = true
        assertFalse(viewModel.falhaAoConferir.value)
        assertTrue(viewModel.conferir("cofre", 80_000))
        assertTrue(viewModel.falhaAoConferir.value)
        viewModel.falhaVista()
        assertFalse(viewModel.falhaAoConferir.value)
    }

    @Test
    fun `com a tela aberta na virada do dia, a conferencia vale no dia novo, e a tela nao pisca`() = runTest(despachante) {
        lancamentos.lancamentos.value = listOf(aporte(17, 3_000), aporte(18, 500))
        val vistos = mutableListOf<EstadoPatrimonio>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }
        assertEquals(53_000L, pronto().patrimonio.foraDoFluxo)
        vistos.clear()

        // Antes de a tela ver que o dia virou.
        hoje = dia(18)
        assertTrue(viewModel.conferir("cofre", 60_000))
        assertEquals(listOf("casa1" to listOf(Ancora("cofre", dia(17), 59_500))), ancoras.gravadas)

        advanceTimeBy(INTERVALO_DO_DIA_MS + 1)
        assertEquals(53_500L, pronto().patrimonio.foraDoFluxo)
        assertTrue(vistos.none { it is EstadoPatrimonio.Carregando })
    }

    @Test
    fun `sem casa ou com a leitura falhando avisa, e tentar de novo le outra vez`() = runTest(despachante) {
        casas.casas.clear()
        observar()
        assertEquals(EstadoPatrimonio.SemCasa, viewModel.estado.value)

        casas.casas["ana"] = "casa1"
        lancamentos.falharDesde = dia(1)
        viewModel.tentarDeNovo()
        assertEquals(EstadoPatrimonio.Erro, viewModel.estado.value)

        lancamentos.falharDesde = null
        viewModel.tentarDeNovo()
        assertEquals("casa1", pronto().hid)
    }
}
