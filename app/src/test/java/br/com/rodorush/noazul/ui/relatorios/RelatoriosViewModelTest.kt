package br.com.rodorush.noazul.ui.relatorios

import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.ErroCadastro
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.ColunaDoFechamento
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.RegraDoDia
import br.com.rodorush.noazul.relatorio.LinhaDoFechamento
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomeDeLugar
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import br.com.rodorush.noazul.ui.AncoraRepositoryFalso
import br.com.rodorush.noazul.ui.AuthRepositoryFalso
import br.com.rodorush.noazul.ui.CadastroRepositoryFalso
import br.com.rodorush.noazul.ui.CasaRepositoryFalso
import br.com.rodorush.noazul.ui.CompraRepositoryFalso
import br.com.rodorush.noazul.ui.LancamentoRepositoryFalso
import br.com.rodorush.noazul.ui.RecorrenciaRepositoryFalso
import br.com.rodorush.noazul.ui.comum.INTERVALO_DO_DIA_MS
import br.com.rodorush.noazul.ui.lancamentos.AvisoLancamentos
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelAndJoin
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

/** As contas do relatório estão em `casos/relatorio.json`. Aqui fica o que a tela junta e grava. */
@OptIn(ExperimentalCoroutinesApi::class)
class RelatoriosViewModelTest {

    private val despachante = UnconfinedTestDispatcher()
    private var hoje = LocalDate.of(2027, 3, 10)
    private val casas = CasaRepositoryFalso(mutableMapOf("ana" to "casa1"))
    private val cadastros = CadastroRepositoryFalso()
    private val repositorio = LancamentoRepositoryFalso()
    private val ancoras = AncoraRepositoryFalso()
    private val compras = CompraRepositoryFalso()
    private val auth = AuthRepositoryFalso(Usuario("ana", null))
    private val recorrencias = RecorrenciaRepositoryFalso()
    private val viewModel by lazy {
        RelatoriosViewModel(auth, casas, cadastros, repositorio, ancoras, compras, recorrencias) { hoje }
    }

    private val aluguel = Lancamento(
        "aluguel", LocalDate.of(2027, 3, 15), "Aluguel", -150_000, StatusLancamento.PREVISTO, Natureza.DESPESA,
        conta = "corrente", valorConfirmado = true,
    )
    private val luz = aluguel.copy(id = "luz", descricao = "Luz", valorCentavos = -20_000, valorConfirmado = false)
    private val feira = Compra("feira", "azul", LocalDate.of(2027, 3, 2), "Feira", -5_000)

    @Before
    fun prepara() {
        Dispatchers.setMain(despachante)
        cadastros.contas.value = listOf(Conta("corrente", "Corrente", TipoConta.CAIXA, "p1", fluxoDeCaixa = true))
        cadastros.cartoes.value = listOf(Cartao("azul", "Azul", "p1", "corrente", diaFechamento = 20, diaVencimento = 28))
        cadastros.categorias.value = listOf(Categoria("casa", "Casa"))
        ancoras.lista.value = listOf(Ancora("corrente", LocalDate.of(2027, 3, 1), 1_000_000))
        repositorio.lancamentos.value = listOf(luz, aluguel)
        compras.lista.value = listOf(feira)
    }

    @After
    fun limpa() = Dispatchers.resetMain()

    /** O estado só anda com alguém olhando, como a tela. */
    private fun TestScope.observar() {
        backgroundScope.launch { viewModel.estado.collect {} }
    }

    private fun pronto() = viewModel.estado.value as EstadoRelatorios.Pronto

    @Test
    fun `comeca no mes de hoje, com o saldo realizado, o confirmado e o projetado`() = runTest(despachante) {
        observar()
        assertEquals(YearMonth.of(2027, 3), pronto().relatorio.mes)
        // Nada aconteceu ainda. No confirmado ficam de fora a luz e a fatura sem o valor do banco, de R$ 50,00 em compras.
        val finais = pronto().fechamento?.run { listOf(realizado, confirmado, projetado).map { it.finalCentavos } }
        assertEquals(listOf(1_000_000L, 850_000L, 825_000L), finais)
        assertEquals(175_000L, pronto().relatorio.despesas.soma.valorCentavos)
        assertEquals(150_000L, pronto().relatorio.despesas.soma.confirmadoCentavos)

        viewModel.mesAnterior()
        assertEquals(YearMonth.of(2027, 2), pronto().relatorio.mes)
        assertNull(pronto().fechamento)
        viewModel.proximoMes()
        viewModel.proximoMes()
        assertEquals(YearMonth.of(2027, 4), pronto().relatorio.mes)
    }

    @Test
    fun `a volta a tela mantem o relatorio a vista, e a outra conta nao o ve`() = runTest(despachante) {
        val casaDaBia = CompletableDeferred<String?>()
        val casas = object : CasaRepository {
            override suspend fun casaDe(uid: String) = if (uid == "ana") "casa1" else casaDaBia.await()
        }
        val viewModel = RelatoriosViewModel(auth, casas, cadastros, repositorio, ancoras, compras, recorrencias) { hoje }
        suspend fun sairDaTela(coleta: Job) {
            coleta.cancelAndJoin()
            testScheduler.advanceTimeBy(6_000)
        }
        val vistos = mutableListOf<EstadoRelatorios>()
        sairDaTela(launch { viewModel.estado.collect { vistos += it } })
        assertEquals("casa1", (vistos.last() as EstadoRelatorios.Pronto).hid)

        vistos.clear()
        sairDaTela(launch { viewModel.estado.collect { vistos += it } })
        assertTrue(vistos.none { it == EstadoRelatorios.Carregando })

        auth.usuario.value = Usuario("bia", null)
        val daBia = launch { viewModel.estado.collect {} }
        assertEquals(EstadoRelatorios.Carregando, viewModel.estado.value)
        assertEquals(ErroLancamento.INDISPONIVEL, viewModel.salvar(luz))
        casaDaBia.complete("casa2")
        assertEquals("casa2", (viewModel.estado.value as EstadoRelatorios.Pronto).hid)
        daBia.cancel()
    }

    @Test
    fun `na virada do dia, o relatorio aberto refaz a projecao, sem piscar nem trocar o mes`() = runTest(despachante) {
        // R$ 200,00 em 20 dias, até hoje, e 9 por vir antes do fechamento.
        compras.lista.value = listOf(feira.copy(data = LocalDate.of(2027, 2, 19), valorCentavos = -20_000))
        val vistos = mutableListOf<EstadoRelatorios>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }
        viewModel.mesAnterior()
        viewModel.proximoMes()
        fun daFatura() = pronto().relatorio.despesas.soma.valorCentavos - 170_000
        assertEquals(20_000L + 9 * 1_000, daFatura())
        vistos.clear()

        hoje = LocalDate.of(2027, 3, 20)
        advanceTimeBy(INTERVALO_DO_DIA_MS + 1)
        assertEquals(hoje, viewModel.dia.value)
        assertEquals(20_000L, daFatura())

        hoje = LocalDate.of(2027, 4, 1)
        advanceTimeBy(INTERVALO_DO_DIA_MS)
        assertEquals(YearMonth.of(2027, 3), pronto().relatorio.mes)
        assertTrue(vistos.none { it is EstadoRelatorios.Carregando })
    }

    @Test
    fun `cada valor do quadro tem o que o forma, com a compra na fatura ainda nao gravada`() = runTest(despachante) {
        observar()
        val despesas = { coluna: ColunaDoFechamento ->
            pronto().itens.de(LinhaDoFechamento.DESPESAS, coluna).map { it.fatura?.id to it.valorCentavos }
        }
        assertEquals(emptyList<Any>(), despesas(ColunaDoFechamento.REALIZADO))
        assertEquals(listOf(null to -150_000L), despesas(ColunaDoFechamento.CONFIRMADO))
        assertEquals(listOf(null to -170_000L, "fatura-azul-2027-03" to -5_000L), despesas(ColunaDoFechamento.PROJETADO))
    }

    @Test
    fun `o relatorio aberto sem passar pelo fluxo de caixa tambem faz nascer o previsto`() = runTest(despachante) {
        recorrencias.lista.value = listOf(Recorrencia("salario", "Salário", 500_000, Natureza.RECEITA, RegraDoDia.DIA_FIXO, 5))
        observar()
        assertEquals(listOf("casa1" to "salario"), recorrencias.geracoes.map { it.hid to it.id })
    }

    @Test
    fun `a categoria se poe pelo relatorio, no lancamento e na compra`() = runTest(despachante) {
        observar()
        assertNull(viewModel.salvar(luz.copy(categoria = "casa", descricao = " Luz ")))
        assertEquals(listOf("casa1" to luz.copy(categoria = "casa")), repositorio.salvos)
        assertNull(viewModel.salvarCompra(feira.copy(categoria = "casa"), manterEstorno = true))
        assertEquals(listOf("casa1" to feira.copy(categoria = "casa")), compras.salvas)
        assertEquals(listOf("feira"), compras.comOEstornoDoServidor)

        assertEquals(ErroLancamento.CATEGORIA_INVALIDA, viewModel.salvar(luz.copy(categoria = "nenhuma")))
        repositorio.recusar = true
        assertNull(viewModel.salvar(luz))
        assertEquals(AvisoLancamentos.FalhaAoSalvar, viewModel.aviso.value)
    }

    @Test
    fun `o relatorio nao cria nada, e o que sumiu nao se salva`() = runTest(despachante) {
        observar()
        assertEquals(ErroLancamento.INDISPONIVEL, viewModel.salvar(luz.copy(id = "")))
        assertEquals(ErroLancamento.INDISPONIVEL, viewModel.salvar(luz.copy(id = "sumiu")))
        assertEquals(ErroCompra.INDISPONIVEL, viewModel.salvarCompra(feira.copy(id = ""), manterEstorno = false))
        assertEquals(ErroCompra.INDISPONIVEL, viewModel.salvarCompra(feira.copy(id = "sumiu"), manterEstorno = false))
        assertTrue(repositorio.salvos.isEmpty() && compras.salvas.isEmpty())
    }

    @Test
    fun `a categoria nova do formulario vai para a casa, e a recusa vira aviso`() = runTest(despachante) {
        assertEquals(NovaCategoria.Recusada(ErroCadastro.INDISPONIVEL), viewModel.cadastrarCategoria(Categoria("", "Lazer")))
        observar()

        assertEquals(NovaCategoria.Recusada(ErroCadastro.MAE_INVALIDA), viewModel.cadastrarCategoria(Categoria("", "Luz", mae = "sumiu")))
        assertEquals(NovaCategoria.Gravada("novo-1"), viewModel.cadastrarCategoria(Categoria("", " Luz ", mae = "casa")))
        assertEquals(listOf("casa1" to Categoria("", "Luz", mae = "casa")), cadastros.salvos)
        assertNull(viewModel.aviso.value)

        cadastros.recusar = true
        viewModel.cadastrarCategoria(Categoria("", "Viagem"))
        assertEquals(AvisoLancamentos.FalhaAoCadastrar, viewModel.aviso.value)
    }

    @Test
    fun `o nome do lugar vai para a casa, e a recusa vira aviso`() = runTest(despachante) {
        val mudanca = MudancaDeNome("id", "JOTASILVA", "Lava Rápido")
        viewModel.darNome(mudanca)
        assertTrue(cadastros.nomesDados.isEmpty())
        cadastros.nomes.value = NomesDosLugares(listOf(NomeDeLugar("JOTASILVA", "Lava Rápido")))
        observar()
        assertEquals(cadastros.nomes.value, (viewModel.estado.value as EstadoRelatorios.Pronto).cadastros.nomes)

        viewModel.darNome(mudanca)
        assertEquals(listOf("casa1" to mudanca), cadastros.nomesDados)
        assertNull(viewModel.aviso.value)
        cadastros.recusar = true
        viewModel.darNome(mudanca)
        assertEquals(AvisoLancamentos.FalhaAoSalvar, viewModel.aviso.value)
    }

    @Test
    fun `o apagado volta com o desfazer`() = runTest(despachante) {
        observar()
        viewModel.apagar(luz)
        assertEquals(listOf("casa1" to "luz"), repositorio.apagados)
        assertEquals(AvisoLancamentos.Apagado(luz), viewModel.aviso.value)
        viewModel.avisoVisto()
        assertNull(viewModel.aviso.value)
        viewModel.desfazer()
        assertEquals(listOf("casa1" to luz), repositorio.salvos)

        viewModel.apagarCompra(feira)
        assertEquals(listOf("casa1" to "feira"), compras.apagadas)
        viewModel.desfazer()
        assertEquals(listOf("casa1" to feira), compras.salvas)
    }

    @Test
    fun `sem casa avisa, e a falha na leitura vira erro ate tentar de novo`() = runTest(despachante) {
        casas.casas.clear()
        observar()
        assertEquals(EstadoRelatorios.SemCasa, viewModel.estado.value)
        casas.casas["ana"] = "casa1"
        repositorio.falharLeitura = true
        viewModel.tentarDeNovo()
        assertEquals(EstadoRelatorios.Erro, viewModel.estado.value)
        repositorio.falharLeitura = false
        viewModel.tentarDeNovo()
        assertEquals(YearMonth.of(2027, 3), pronto().relatorio.mes)
    }
}
