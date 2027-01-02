package br.com.rodorush.noazul.ui.lancamentos

import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.ErroCadastro
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.caixadeentrada.CaixaDeEntradaRepository
import br.com.rodorush.noazul.caixadeentrada.Pendente
import br.com.rodorush.noazul.caixadeentrada.StatusPendente
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.OndeCaiu
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.MenorSaldo
import br.com.rodorush.noazul.fluxo.SaldoDoDia
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.RegraDoDia
import br.com.rodorush.noazul.sugestao.LugarConhecido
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
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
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
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class LancamentosViewModelTest {

    private val despachante = UnconfinedTestDispatcher()
    private var hoje = LocalDate.of(2026, 12, 16)
    private val auth = AuthRepositoryFalso(Usuario(uid = "ana", nome = null))
    private val casas = CasaRepositoryFalso(mutableMapOf("ana" to "casa1"))
    private val cadastros = CadastroRepositoryFalso()
    private val repositorio = LancamentoRepositoryFalso()
    private val ancoras = AncoraRepositoryFalso()
    private val recorrencias = RecorrenciaRepositoryFalso()
    private val compras = CompraRepositoryFalso()
    private val caixa = CaixaDeEntradaRepositoryFalso()
    private val viewModel by lazy {
        LancamentosViewModel(auth, casas, cadastros, repositorio, ancoras, recorrencias, compras, caixa) { hoje }
    }

    private val mercado = Lancamento(
        id = "m1",
        data = LocalDate.of(2026, 12, 20),
        descricao = "Mercado",
        valorCentavos = -12345,
        status = StatusLancamento.PREVISTO,
        natureza = Natureza.DESPESA,
    )
    private val luz = mercado.copy(
        id = "imp-1",
        data = LocalDate.of(2026, 11, 5),
        descricao = "Luz",
        status = StatusLancamento.REALIZADO,
        origem = Origem.IMPORT,
    )

    @Before
    fun prepara() = Dispatchers.setMain(despachante)

    @After
    fun limpa() = Dispatchers.resetMain()

    /** O estado só anda com alguém olhando, como a tela. */
    private fun TestScope.observar() {
        backgroundScope.launch { viewModel.estado.collect {} }
    }

    private fun pronto() = viewModel.estado.value as EstadoLancamentos.Pronto

    @Test
    fun `comeca no mes de hoje e navega entre os meses`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(mercado, luz)
        observar()
        assertEquals(YearMonth.of(2026, 12), pronto().mes)
        assertEquals(listOf("m1"), pronto().lancamentos.map { it.id })

        viewModel.mesAnterior()
        assertEquals(YearMonth.of(2026, 11), pronto().mes)
        assertEquals(listOf("imp-1"), pronto().lancamentos.map { it.id })

        viewModel.proximoMes()
        viewModel.proximoMes()
        assertEquals(YearMonth.of(2027, 1), pronto().mes)
        assertTrue(pronto().lancamentos.isEmpty())
        assertEquals(listOf("casa1" to YearMonth.of(2026, 12), "casa1" to YearMonth.of(2026, 11), "casa1" to YearMonth.of(2026, 12), "casa1" to YearMonth.of(2027, 1)), repositorio.consultas)
    }

    @Test
    fun `traz as contas e categorias da casa para o formulario`() = runTest(despachante) {
        cadastros.contas.value = listOf(Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"))
        cadastros.categorias.value = listOf(Categoria("uber", "Uber"))
        observar()

        assertEquals(listOf("corrente"), pronto().cadastros.contas.map { it.id })
        assertEquals(listOf("uber"), pronto().cadastros.categorias.map { it.id })
    }

    @Test
    fun `sem casa avisa, e a falha na leitura vira erro`() = runTest(despachante) {
        casas.casas.clear()
        observar()
        assertEquals(EstadoLancamentos.SemCasa, viewModel.estado.value)

        casas.casas["ana"] = "casa1"
        repositorio.falharLeitura = true
        viewModel.tentarDeNovo()
        assertEquals(EstadoLancamentos.Erro, viewModel.estado.value)

        repositorio.falharLeitura = false
        viewModel.tentarDeNovo()
        assertEquals("casa1", pronto().hid)
    }

    @Test
    fun `salvar grava o novo com a descricao sem espaco nas pontas`() = runTest(despachante) {
        observar()

        assertNull(viewModel.salvar(mercado.copy(id = "", descricao = "  Feira  ")))

        assertEquals(listOf("casa1" to mercado.copy(id = "", descricao = "Feira")), repositorio.salvos)
    }

    @Test
    fun `o lancamento invalido nao e gravado e devolve o erro`() = runTest(despachante) {
        observar()

        assertEquals(ErroLancamento.DESCRICAO_VAZIA, viewModel.salvar(mercado.copy(id = "", descricao = " ")))
        assertEquals(ErroLancamento.VALOR_INVALIDO, viewModel.salvar(mercado.copy(id = "", valorCentavos = 0)))
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `a transferencia e gravada com as duas contas, e a de uma conta so nao`() = runTest(despachante) {
        cadastros.contas.value = listOf(
            Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
            Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p1"),
        )
        observar()
        val aporte = mercado.copy(
            id = "",
            descricao = "Aporte",
            valorCentavos = -30_000,
            natureza = Natureza.TRANSFERENCIA,
            conta = "corrente",
            contraConta = "reserva",
        )

        assertNull(viewModel.salvar(aporte))
        assertEquals(ErroLancamento.CONTRA_CONTA_INVALIDA, viewModel.salvar(aporte.copy(contraConta = "corrente")))
        assertEquals(ErroLancamento.CONTA_INVALIDA, viewModel.salvar(aporte.copy(conta = "reserva", contraConta = "corrente")))

        assertEquals(listOf("casa1" to aporte), repositorio.salvos)
    }

    @Test
    fun `realizar a transferencia prevista mantem as contas e o sinal`() = runTest(despachante) {
        cadastros.contas.value = listOf(
            Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
            Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p1"),
        )
        val resgate = mercado.copy(
            id = "t1",
            descricao = "Resgate",
            valorCentavos = 10_000,
            natureza = Natureza.TRANSFERENCIA,
            conta = "corrente",
            contraConta = "reserva",
        )
        repositorio.lancamentos.value = listOf(resgate)
        observar()

        assertNull(viewModel.realizar(resgate))

        assertEquals(listOf("casa1" to resgate.copy(status = StatusLancamento.REALIZADO, data = hoje)), repositorio.salvos)
    }

    @Test
    fun `antes de ler a casa, ou com o id fora da lista, nada e gravado`() = runTest(despachante) {
        casas.casas.clear()
        observar()
        assertEquals(ErroLancamento.INDISPONIVEL, viewModel.salvar(mercado.copy(id = "")))

        casas.casas["ana"] = "casa1"
        viewModel.tentarDeNovo()
        assertEquals(ErroLancamento.INDISPONIVEL, viewModel.salvar(mercado.copy(id = "sumiu")))
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `a edicao do previsto espera o servidor, e a falha vai para o aviso se o formulario ja fechou`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(mercado)
        observar()
        val mudado = mercado.copy(valorCentavos = -60_000)
        val recebidas = mutableListOf<FalhaNoPrevisto?>()

        assertNull(viewModel.salvar(mudado, eraPrevisto = true) { recebidas += it; true })
        assertEquals(listOf("casa1" to mudado), repositorio.editados)
        assertTrue(recebidas.isEmpty())
        repositorio.respostasDaEdicao.last()(null)
        assertEquals(listOf(null), recebidas)

        FalhaNoPrevisto.entries.forEach { falha ->
            viewModel.avisoVisto()
            viewModel.salvar(mudado, eraPrevisto = true) { recebidas += it; true }
            repositorio.respostasDaEdicao.last()(falha)
            assertEquals(falha, recebidas.last())
            assertNull(viewModel.aviso.value)

            viewModel.salvar(mudado, eraPrevisto = true) { false }
            repositorio.respostasDaEdicao.last()(falha)
            assertEquals(AvisoLancamentos.PrevistoNaoSalvo(falha), viewModel.aviso.value)
        }
        // Na fila do cache, a gravação comum desfaria depois a baixa do aviso do banco.
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `o previsto pago com o formulario aberto fica como esta`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(mercado.copy(data = hoje, status = StatusLancamento.REALIZADO))
        observar()
        val recebidas = mutableListOf<FalhaNoPrevisto?>()

        listOf(mercado, mercado.copy(data = hoje, status = StatusLancamento.REALIZADO, valorCentavos = -1)).forEach {
            assertNull(viewModel.salvar(it, eraPrevisto = true) { falha -> recebidas += falha; true })
        }

        assertEquals(listOf(FalhaNoPrevisto.MUDOU, FalhaNoPrevisto.MUDOU), recebidas)
        assertTrue(repositorio.editados.isEmpty())
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `o previsto que saiu do mes com o formulario aberto nao se grava nem se apaga`() = runTest(despachante) {
        // O aviso do banco o pagou com data do mês anterior.
        repositorio.lancamentos.value = listOf(mercado.copy(data = mercado.data.minusMonths(1), status = StatusLancamento.REALIZADO))
        observar()
        val recebidas = mutableListOf<FalhaNoPrevisto?>()

        // O da recorrência também: contra nada gravado, a validação recusaria o vínculo com ela.
        listOf(mercado, mercado.copy(recorrencia = "r1")).forEach {
            assertNull(viewModel.salvar(it, eraPrevisto = true) { falha -> recebidas += falha; true })
        }
        assertEquals(listOf(FalhaNoPrevisto.MUDOU, FalhaNoPrevisto.MUDOU), recebidas)
        viewModel.apagar(mercado)
        assertEquals(AvisoLancamentos.PrevistoNaoSalvo(FalhaNoPrevisto.MUDOU), viewModel.aviso.value)

        assertTrue(repositorio.editados.isEmpty())
        assertTrue(repositorio.salvos.isEmpty())
        assertTrue(repositorio.apagados.isEmpty())
    }

    @Test
    fun `pagar o previsto e devolver o realizado a previsto valem na hora, sem esperar o servidor`() = runTest(despachante) {
        val pago = mercado.copy(data = hoje, status = StatusLancamento.REALIZADO)
        val recebidas = mutableListOf<FalhaNoPrevisto?>()
        repositorio.lancamentos.value = listOf(mercado)
        observar()
        assertNull(viewModel.salvar(pago, eraPrevisto = true) { recebidas += it; true })
        repositorio.lancamentos.value = listOf(pago)
        assertNull(viewModel.salvar(mercado, eraPrevisto = false) { recebidas += it; true })

        assertEquals(listOf("casa1" to pago, "casa1" to mercado), repositorio.salvos)
        assertEquals(listOf(null, null), recebidas)
        assertTrue(repositorio.editados.isEmpty())
    }

    @Test
    fun `realizar o previsto futuro grava o realizado com a data de hoje`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(mercado)
        observar()

        assertNull(viewModel.realizar(mercado))

        assertEquals(listOf("casa1" to mercado.copy(status = StatusLancamento.REALIZADO, data = hoje)), repositorio.salvos)
    }

    @Test
    fun `realizar o previsto atrasado ou de hoje mantem a data`() = runTest(despachante) {
        val atrasado = mercado.copy(id = "m2", data = LocalDate.of(2026, 12, 10))
        val deHoje = mercado.copy(id = "m3", data = hoje)
        repositorio.lancamentos.value = listOf(atrasado, deHoje)
        observar()

        assertNull(viewModel.realizar(atrasado))
        assertNull(viewModel.realizar(deHoje))

        assertEquals(
            listOf(
                "casa1" to atrasado.copy(status = StatusLancamento.REALIZADO),
                "casa1" to deHoje.copy(status = StatusLancamento.REALIZADO),
            ),
            repositorio.salvos,
        )
    }

    @Test
    fun `confirmar poe so a marca no previsto, e o que nao tem o que confirmar nao se grava`() = runTest(despachante) {
        val daRecorrencia = mercado.copy(id = "r1-2026-12", recorrencia = "r1")
        val certo = mercado.copy(id = "m2", valorConfirmado = true)
        val pago = mercado.copy(id = "m3", data = hoje, status = StatusLancamento.REALIZADO)
        repositorio.lancamentos.value = listOf(mercado, daRecorrencia, certo, pago)
        observar()

        listOf(mercado, daRecorrencia, certo, pago).forEach { assertNull(viewModel.confirmar(it)) }

        assertEquals(listOf("casa1" to mercado, "casa1" to daRecorrencia), repositorio.confirmados)
        // O documento inteiro desfaria o que mudou enquanto a tela não sabe, como a baixa do aviso do banco.
        assertTrue(repositorio.salvos.isEmpty())
        assertNull(viewModel.aviso.value)
    }

    @Test
    fun `confirmar espera o servidor, uma vez so, e a falha diz por que e se pede de novo`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(mercado)
        observar()

        FalhaNoPrevisto.entries.forEachIndexed { i, falha ->
            assertNull(viewModel.confirmar(mercado))
            assertNull(viewModel.confirmar(mercado))
            assertEquals(i + 1, repositorio.confirmados.size)
            assertEquals(setOf(mercado.id), viewModel.aCaminho.value)
            repositorio.respostasDoConfirmar[i](falha)
            assertTrue(viewModel.aCaminho.value.isEmpty())
            assertEquals(AvisoLancamentos.NaoConfirmado(falha), viewModel.aviso.value)
        }

        viewModel.avisoVisto()
        viewModel.confirmar(mercado)
        repositorio.respostasDoConfirmar.last()(null)
        assertTrue(viewModel.aCaminho.value.isEmpty())
        assertNull(viewModel.aviso.value)
    }

    @Test
    fun `o confirmar recusado vira aviso, sem gravar`() = runTest(despachante) {
        val semCategoria = mercado.copy(categoria = "sumiu")
        repositorio.lancamentos.value = listOf(semCategoria)
        observar()

        assertEquals(ErroLancamento.CATEGORIA_INVALIDA, viewModel.confirmar(semCategoria))

        assertEquals(AvisoLancamentos.NaoGravado(ErroLancamento.CATEGORIA_INVALIDA), viewModel.aviso.value)
        assertTrue(repositorio.confirmados.isEmpty())
    }

    @Test
    fun `a categoria nova do formulario vai para a casa, e o lancamento a leva`() = runTest(despachante) {
        cadastros.categorias.value = listOf(Categoria("casa", "Casa"), Categoria("feira", "Feira", mae = "casa"))
        observar()

        assertEquals(NovaCategoria.Recusada(ErroCadastro.NOME_VAZIO), viewModel.cadastrarCategoria(Categoria("", "  ")))
        // Só a categoria de primeiro nível tem subcategorias.
        assertEquals(NovaCategoria.Recusada(ErroCadastro.MAE_INVALIDA), viewModel.cadastrarCategoria(Categoria("", "Luz", mae = "feira")))
        assertTrue(cadastros.salvos.isEmpty())

        assertEquals(NovaCategoria.Gravada("novo-1"), viewModel.cadastrarCategoria(Categoria("", " Luz ", mae = "casa")))
        assertEquals(listOf("casa1" to Categoria("", "Luz", mae = "casa")), cadastros.salvos)
        // Quem grava o lançamento é o Salvar.
        assertTrue(repositorio.salvos.isEmpty())
        cadastros.categorias.value += Categoria("novo-1", "Luz", mae = "casa")
        assertNull(viewModel.salvar(mercado.copy(id = "", categoria = "novo-1")))
        assertEquals("novo-1", repositorio.salvos.single().second.categoria)
        assertNull(viewModel.aviso.value)

        cadastros.recusar = true
        viewModel.cadastrarCategoria(Categoria("", "Viagem"))
        assertEquals(AvisoLancamentos.FalhaAoCadastrar, viewModel.aviso.value)
    }

    @Test
    fun `o nome do lugar vai para a casa, e vale na tela, na sugestao e na descricao do lancamento novo`() = runTest(despachante) {
        val jota = NomeDeLugar("JOTASILVA", "Lava Rápido do Jota")
        cadastros.categorias.value = listOf(Categoria("casa", "Casa"))
        repositorio.lancamentos.value = listOf(mercado.copy(descricao = "JotaSilva", categoria = "casa", origem = Origem.CAPTURA))
        cadastros.nomes.value = NomesDosLugares(listOf(jota))
        observar()

        val pronto = viewModel.estado.value as EstadoLancamentos.Pronto
        assertEquals("Lava Rápido do Jota", pronto.cadastros.nomes.dado(pronto.lancamentos.single()))
        assertEquals("casa", pronto.sugestao.paraCompra("Lava Rápido do Jota"))
        assertEquals(listOf("Lava Rápido do Jota"), pronto.lugares.para("lava").map { it.nome })

        val mudanca = MudancaDeNome("id", "JOTASILVA", "Lava Rápido")
        viewModel.darNome(mudanca)
        assertEquals(listOf("casa1" to mudanca), cadastros.nomesDados)
        assertNull(viewModel.aviso.value)
        cadastros.recusar = true
        viewModel.darNome(mudanca.copy(nome = null))
        assertEquals(AvisoLancamentos.FalhaAoSalvar, viewModel.aviso.value)
    }

    @Test
    fun `o realizado com data futura nao e gravado`() = runTest(despachante) {
        observar()

        assertEquals(
            ErroLancamento.REALIZADO_FUTURO,
            viewModel.salvar(mercado.copy(id = "", status = StatusLancamento.REALIZADO)),
        )
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `no importado grava so a troca de categoria`() = runTest(despachante) {
        cadastros.categorias.value = listOf(Categoria("casa", "Casa"))
        repositorio.lancamentos.value = listOf(luz)
        observar()
        viewModel.mesAnterior()

        assertEquals(ErroLancamento.IMPORTADO_IMUTAVEL, viewModel.salvar(luz.copy(valorCentavos = -1)))
        assertNull(viewModel.salvar(luz.copy(categoria = "casa")))

        assertEquals(listOf("casa1" to luz.copy(categoria = "casa")), repositorio.salvos)
    }

    @Test
    fun `apagar avisa, e desfazer devolve o mesmo lancamento na mesma casa`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(mercado)
        observar()

        viewModel.apagar(mercado)
        assertEquals(listOf("casa1" to "m1"), repositorio.apagados)
        assertEquals(AvisoLancamentos.Apagado(mercado), viewModel.aviso.value)

        viewModel.avisoVisto()
        viewModel.desfazer()
        assertEquals(listOf("casa1" to mercado), repositorio.salvos)
        assertNull(viewModel.aviso.value)

        // O desfazer vale uma vez só.
        viewModel.desfazer()
        assertEquals(1, repositorio.salvos.size)
    }

    @Test
    fun `apagar outro logo depois troca o aviso, e o desfazer devolve o ultimo`() = runTest(despachante) {
        val feira = mercado.copy(id = "m2", descricao = "Feira")
        repositorio.lancamentos.value = listOf(mercado, feira)
        observar()

        viewModel.apagar(mercado)
        viewModel.apagar(feira)
        assertEquals(AvisoLancamentos.Apagado(feira), viewModel.aviso.value)

        viewModel.desfazer()
        assertEquals(listOf("casa1" to feira), repositorio.salvos)
    }

    @Test
    fun `o realizar recusado vira aviso, sem gravar`() = runTest(despachante) {
        // A categoria que não existe mais na casa: o lançamento não passa pela validação.
        val semCategoria = mercado.copy(categoria = "sumiu")
        repositorio.lancamentos.value = listOf(semCategoria)
        observar()

        assertEquals(ErroLancamento.CATEGORIA_INVALIDA, viewModel.realizar(semCategoria))

        assertEquals(AvisoLancamentos.NaoGravado(ErroLancamento.CATEGORIA_INVALIDA), viewModel.aviso.value)
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `a volta a tela depois da parada nao passa pelo carregando`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(mercado)
        val primeira = backgroundScope.launch { viewModel.estado.collect {} }
        assertEquals("casa1", pronto().hid)
        primeira.cancel()
        advanceTimeBy(6_000)

        val vistos = mutableListOf<EstadoLancamentos>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }

        assertTrue(vistos.none { it is EstadoLancamentos.Carregando })
        assertEquals(listOf("m1"), pronto().lancamentos.map { it.id })
        // A lista voltou a ouvir o Firestore.
        assertEquals(2, repositorio.consultas.size)
    }

    @Test
    fun `o importado nao se apaga pelo app`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(luz)
        observar()

        viewModel.apagar(luz)

        assertTrue(repositorio.apagados.isEmpty())
        assertNull(viewModel.aviso.value)
    }

    /** O previsto de janeiro e o aviso de hoje que pode pagá-lo, de valor 5% maior. */
    private val luzDeJaneiro = mercado.copy(
        id = "luz", data = LocalDate.of(2026, 12, 20), descricao = "Luz", valorCentavos = -20_000, conta = "corrente", recorrencia = "luz",
    )
    private val avisoDaLuz = luzDeJaneiro.copy(
        id = "cap-x9", data = hoje, descricao = "Companhia Exemplo", valorCentavos = -21_000, status = StatusLancamento.REALIZADO,
        origem = Origem.CAPTURA, captura = "x9", recorrencia = null, categoria = "casa",
    )

    @Test
    fun `a baixa espera o servidor, uma vez so, e o desfazer devolve os dois`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(luzDeJaneiro, avisoDaLuz)
        observar()
        assertEquals(mapOf("cap-x9" to luzDeJaneiro), pronto().baixas)

        viewModel.darBaixa(avisoDaLuz)
        viewModel.darBaixa(avisoDaLuz)
        assertEquals(listOf(Triple("casa1", luzDeJaneiro, avisoDaLuz)), repositorio.baixas)
        assertNull(viewModel.aviso.value)
        assertEquals(setOf("luz", "cap-x9"), viewModel.aCaminho.value)
        repositorio.respostasDasBaixas.single()(null)
        assertTrue(viewModel.aCaminho.value.isEmpty())
        assertEquals(AvisoLancamentos.BaixaDada(luzDeJaneiro), viewModel.aviso.value)

        viewModel.desfazer()
        viewModel.desfazer()
        assertEquals(listOf(Triple("casa1", luzDeJaneiro, avisoDaLuz)), repositorio.baixasDesfeitas)
    }

    @Test
    fun `a baixa que nao foi dada diz por que, nao tem desfazer e se pede de novo`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(luzDeJaneiro, avisoDaLuz)
        observar()
        viewModel.darBaixa(luzDeJaneiro)
        assertTrue(repositorio.baixas.isEmpty())

        FalhaNoPrevisto.entries.forEachIndexed { i, falha ->
            viewModel.darBaixa(avisoDaLuz)
            repositorio.respostasDasBaixas[i](falha)
            assertEquals(AvisoLancamentos.BaixaNaoDada(falha), viewModel.aviso.value)
        }
        viewModel.desfazer()
        assertTrue(repositorio.baixasDesfeitas.isEmpty())
    }

    @Test
    fun `o previsto e do aviso mais perto, mesmo com o outro noutro mes`() = runTest(despachante) {
        val doMesVizinho = luzDeJaneiro.copy(id = "luz", data = LocalDate.of(2027, 1, 2))
        val maisPerto = avisoDaLuz.copy(id = "cap-y1", data = LocalDate.of(2026, 12, 30), captura = "y1")
        val outro = avisoDaLuz.copy(id = "cap-y2", data = LocalDate.of(2027, 1, 7), captura = "y2")
        repositorio.lancamentos.value = listOf(doMesVizinho, maisPerto, outro)
        observar()
        viewModel.proximoMes()

        assertEquals(listOf("luz", "cap-y2"), pronto().lancamentos.map { it.id })
        assertEquals(mapOf("cap-y1" to doMesVizinho), pronto().baixas)
    }

    @Test
    fun `o do push muda so a categoria, se apaga e o desfazer o devolve`() = runTest(despachante) {
        val pix = mercado.copy(
            id = "cap-x1",
            descricao = "Pix de Fulano",
            valorCentavos = 5_000,
            status = StatusLancamento.REALIZADO,
            natureza = Natureza.RECEITA,
            origem = Origem.CAPTURA,
            captura = "x1",
        )
        repositorio.lancamentos.value = listOf(pix)
        cadastros.categorias.value = listOf(Categoria("casa", "Casa"))
        observar()

        assertEquals(ErroLancamento.DO_PUSH_IMUTAVEL, viewModel.salvar(pix.copy(valorCentavos = 1)))
        assertNull(viewModel.salvar(pix.copy(categoria = "casa")))
        viewModel.apagar(pix)
        assertEquals(listOf("casa1" to "cap-x1"), repositorio.apagados)
        assertEquals(AvisoLancamentos.Apagado(pix), viewModel.aviso.value)
        viewModel.desfazer()

        assertEquals(listOf("casa1" to pix.copy(categoria = "casa"), "casa1" to pix), repositorio.salvos)
    }

    @Test
    fun `a recusa do servidor vira aviso`() = runTest(despachante) {
        repositorio.lancamentos.value = listOf(mercado)
        observar()
        repositorio.recusar = true

        assertNull(viewModel.salvar(mercado.copy(id = "")))
        assertEquals(AvisoLancamentos.FalhaAoSalvar, viewModel.aviso.value)

        viewModel.apagar(mercado)
        assertEquals(AvisoLancamentos.FalhaAoApagar, viewModel.aviso.value)
    }

    @Test
    fun `a troca de conta le os lancamentos da casa da conta nova`() = runTest(despachante) {
        casas.casas["bia"] = "casa2"
        observar()
        assertEquals("casa1", pronto().hid)

        auth.usuario.value = Usuario(uid = "bia", nome = null)
        assertEquals("casa2", pronto().hid)

        auth.usuario.value = null
        assertEquals(EstadoLancamentos.SemCasa, viewModel.estado.value)
    }

    private val corrente = Conta("corrente", "Corrente", TipoConta.CAIXA, "p1")
    private val carteira = Conta("carteira", "Carteira", TipoConta.CAIXA, "p1")

    /** A leitura dos últimos 90 dias, de onde saem os lugares já usados. */
    private val dosLugares = "casa1" to LocalDate.of(2026, 9, 17)

    @Test
    fun `a conferencia le os lancamentos depois da ancora vigente mais antiga e espera o saldo de cada conta`() =
        runTest(despachante) {
            cadastros.contas.value = listOf(corrente, carteira)
            ancoras.lista.value = listOf(
                Ancora("corrente", LocalDate.of(2026, 12, 5), 1),
                Ancora("corrente", LocalDate.of(2026, 12, 10), 100_000),
                Ancora("carteira", LocalDate.of(2026, 12, 12), 2_000),
            )
            val pago = mercado.copy(id = "m2", data = LocalDate.of(2026, 12, 12), status = StatusLancamento.REALIZADO, conta = "corrente")
            val antes = mercado.copy(id = "m3", data = LocalDate.of(2026, 12, 9), status = StatusLancamento.REALIZADO, conta = "corrente")
            repositorio.lancamentos.value = listOf(mercado, pago, antes)
            observar()

            assertEquals(listOf("casa1" to LocalDate.of(2026, 12, 10)), repositorio.cortes - dosLugares)
            val conferencia = pronto().conferencia
            assertEquals(
                listOf("corrente" to 100_000L - 12_345, "carteira" to 2_000L),
                conferencia.contas.map { it.conta.id to it.esperadoNoBanco },
            )
            assertEquals(100_000L - 12_345 + 2_000, conferencia.total)
        }

    @Test
    fun `sem ancora a conferencia le desde ontem, e as ancoras gravadas passam a valer`() = runTest(despachante) {
        cadastros.contas.value = listOf(corrente)
        observar()
        assertEquals(listOf("casa1" to hoje.minusDays(1)), repositorio.cortes - dosLugares)
        assertEquals(1, repositorio.cortes.count { it == dosLugares })
        assertNull(pronto().conferencia.total)
        assertNull(pronto().conferencia.contas.single().esperadoNoBanco)

        ancoras.lista.value = listOf(Ancora("corrente", hoje.minusDays(1), 5_000), Ancora(null, hoje.minusDays(1), 0))
        assertEquals(5_000L, pronto().conferencia.contas.single().esperadoNoBanco)
        assertEquals(5_000L, pronto().conferencia.total)
    }

    @Test
    fun `conferir grava a ancora de cada conta e a do caixa todo no fim de ontem, sem o realizado de hoje`() =
        runTest(despachante) {
            cadastros.contas.value = listOf(corrente, carteira)
            val pagoHoje = mercado.copy(id = "m2", data = hoje, status = StatusLancamento.REALIZADO, conta = "corrente")
            val semConta = mercado.copy(id = "m3", data = hoje, status = StatusLancamento.REALIZADO, valorCentavos = -500)
            repositorio.lancamentos.value = listOf(mercado, pagoHoje, semConta)
            observar()

            assertTrue(viewModel.conferir(mapOf("corrente" to -10_000L, "carteira" to 300L)))

            val ontem = hoje.minusDays(1)
            assertEquals(
                listOf(
                    "casa1" to listOf(
                        Ancora("corrente", ontem, -10_000L + 12_345),
                        Ancora("carteira", ontem, 300),
                        Ancora(null, ontem, 500),
                    ),
                ),
                ancoras.gravadas,
            )
        }

    @Test
    fun `sem a casa lida ou sem o saldo de todas as contas nada e gravado, e a recusa do servidor vira aviso`() =
        runTest(despachante) {
            cadastros.contas.value = listOf(corrente, carteira)
            casas.casas.clear()
            observar()
            val saldos = mapOf("corrente" to 1_000L, "carteira" to 0L)
            assertFalse(viewModel.conferir(saldos))

            casas.casas["ana"] = "casa1"
            viewModel.tentarDeNovo()
            assertFalse(viewModel.conferir(mapOf("corrente" to 1_000L)))
            assertTrue(ancoras.gravadas.isEmpty())

            ancoras.recusar = true
            assertTrue(viewModel.conferir(saldos))
            assertEquals(AvisoLancamentos.FalhaAoConferir, viewModel.aviso.value)
        }

    @Test
    fun `conferir uma conta grava so a ancora dela, e a do caixa todo nao anda`() = runTest(despachante) {
        cadastros.contas.value = listOf(corrente, carteira)
        val ontem = hoje.minusDays(1)
        repositorio.lancamentos.value = listOf(
            mercado.copy(id = "m2", data = hoje, status = StatusLancamento.REALIZADO, conta = "corrente"),
            mercado.copy(id = "m3", data = hoje, status = StatusLancamento.REALIZADO),
        )
        observar()

        assertTrue(viewModel.conferirConta("corrente", -10_000))
        assertEquals(listOf("casa1" to listOf(Ancora("corrente", ontem, -10_000L + 12_345))), ancoras.gravadas)

        assertTrue(viewModel.conferirConta("carteira", 0))
        assertEquals("casa1" to listOf(Ancora("carteira", ontem, 0)), ancoras.gravadas.last())
    }

    @Test
    fun `com a tela aberta na virada do dia, a conferencia vale no dia em que e salva`() = runTest(despachante) {
        val aberta = hoje
        cadastros.contas.value = listOf(corrente, carteira)
        ancoras.lista.value = listOf(Ancora("corrente", aberta.minusDays(3), 50_000), Ancora(null, aberta.minusDays(3), 0))
        repositorio.lancamentos.value = listOf(
            mercado.copy(id = "m2", data = aberta, status = StatusLancamento.REALIZADO, conta = "corrente"),
            mercado.copy(id = "m3", data = aberta, status = StatusLancamento.REALIZADO, valorCentavos = -500),
        )
        observar()

        // Os do dia em que a tela abriu passam a estar nas âncoras, que agora são as do fim dele.
        hoje = aberta.plusDays(1)
        assertTrue(viewModel.conferir(mapOf("corrente" to 40_000L, "carteira" to 300L)))
        assertEquals(
            listOf("casa1" to listOf(Ancora("corrente", aberta, 40_000), Ancora("carteira", aberta, 300), Ancora(null, aberta, 0))),
            ancoras.gravadas,
        )

        assertTrue(viewModel.conferirConta("corrente", 39_000))
        assertEquals("casa1" to listOf(Ancora("corrente", aberta, 39_000)), ancoras.gravadas.last())
    }

    @Test
    fun `conferir a conta fora da conferencia ou sem a casa lida nao grava, e a recusa do servidor vira aviso`() =
        runTest(despachante) {
            cadastros.contas.value = listOf(corrente, carteira.copy(fluxoDeCaixa = false))
            casas.casas.clear()
            observar()
            assertFalse(viewModel.conferirConta("corrente", 1_000))

            casas.casas["ana"] = "casa1"
            viewModel.tentarDeNovo()
            assertFalse(viewModel.conferirConta("carteira", 1_000))
            assertFalse(viewModel.conferirConta("nao-existe", 1_000))
            cadastros.contas.value = listOf(corrente.copy(arquivada = true))
            assertFalse(viewModel.conferirConta("corrente", 1_000))
            assertTrue(ancoras.gravadas.isEmpty())
            assertNull(viewModel.aviso.value)

            cadastros.contas.value = listOf(corrente)
            ancoras.recusar = true
            assertTrue(viewModel.conferirConta("corrente", 1_000))
            assertEquals(AvisoLancamentos.FalhaAoConferir, viewModel.aviso.value)
        }

    @Test
    fun `o realizado sem conta de outro mes, listado na conferencia, recebe a conta`() = runTest(despachante) {
        cadastros.contas.value = listOf(corrente)
        ancoras.lista.value = listOf(Ancora("corrente", LocalDate.of(2026, 11, 20), 1_000), Ancora(null, LocalDate.of(2026, 11, 20), 0))
        val semConta = mercado.copy(id = "n1", data = LocalDate.of(2026, 11, 25), status = StatusLancamento.REALIZADO)
        val coberto = semConta.copy(id = "n2", data = LocalDate.of(2026, 11, 18))
        repositorio.lancamentos.value = listOf(mercado, semConta, coberto)
        observar()
        assertEquals(listOf("m1"), pronto().lancamentos.map { it.id })
        assertEquals(semConta, pronto().lancamento("n1"))
        assertEquals(mercado, pronto().lancamento("m1"))
        assertNull(pronto().lancamento("n2"))

        assertNull(viewModel.salvar(semConta.copy(conta = "corrente")))
        assertEquals(listOf("casa1" to semConta.copy(conta = "corrente")), repositorio.salvos)
        // O de fora do mês e da lista continua recusado.
        assertEquals(ErroLancamento.INDISPONIVEL, viewModel.salvar(coberto.copy(conta = "corrente")))
        assertEquals(1, repositorio.salvos.size)

        // Com a conta, ele sai da lista.
        repositorio.lancamentos.value = listOf(mercado, semConta.copy(conta = "corrente"))
        assertTrue(pronto().conferencia.realizadosSemConta.isEmpty())
        assertNull(pronto().lancamento("n1"))
    }

    @Test
    fun `escolher uma conta mostra o fluxo so dela, e a que sai do fluxo volta ao total`() = runTest(despachante) {
        cadastros.contas.value = listOf(corrente, carteira)
        ancoras.lista.value = listOf(Ancora("corrente", hoje.minusDays(1), 1_000), Ancora("carteira", hoje.minusDays(1), 300))
        val naCorrente = mercado.copy(id = "m2", data = LocalDate.of(2026, 12, 18), valorCentavos = -200, conta = "corrente")
        repositorio.lancamentos.value = listOf(mercado, naCorrente)
        observar()
        assertNull(pronto().fluxo.conta)
        assertEquals(listOf("m2", "m1"), pronto().fluxo.lancamentos.map { it.lancamento.id })
        assertEquals(1_300L, pronto().fluxo.saldoAnterior)
        // O topo tem o saldo do fim do mês de todas, que é o da última linha, e o de cada conta, escolhida ou não.
        assertEquals(
            mapOf(null to pronto().fluxo.saldoFinal, "corrente" to 800L, "carteira" to 300L),
            pronto().noFim.mapValues { it.value.saldoCentavos },
        )

        viewModel.escolherConta("corrente")
        assertEquals("corrente", pronto().fluxo.conta)
        assertEquals(listOf("m2" to 800L), pronto().fluxo.lancamentos.map { it.lancamento.id to it.saldo })
        // A lista do formulário continua com o mês todo.
        assertEquals(listOf("m1", "m2"), pronto().lancamentos.map { it.id })

        cadastros.contas.value = listOf(corrente.copy(fluxoDeCaixa = false), carteira)
        assertNull(pronto().fluxo.conta)
        assertEquals(setOf(null, "carteira"), pronto().noFim.keys)
        cadastros.contas.value = listOf(corrente.copy(arquivada = true), carteira)
        assertNull(pronto().fluxo.conta)

        cadastros.contas.value = listOf(corrente, carteira)
        viewModel.escolherConta(null)
        assertNull(pronto().fluxo.conta)
    }

    @Test
    fun `o previsto atrasado de antes da ancora entra no saldo do mes seguinte`() = runTest(despachante) {
        cadastros.contas.value = listOf(corrente)
        ancoras.lista.value = listOf(Ancora("corrente", hoje.minusDays(1), 1_000))
        val atrasado = mercado.copy(id = "a1", data = LocalDate.of(2026, 12, 10), valorCentavos = -100, conta = "corrente")
        repositorio.lancamentos.value = listOf(atrasado)
        observar()
        assertEquals(900L, pronto().fluxo.saldoFinal)

        viewModel.proximoMes()
        assertEquals(YearMonth.of(2027, 1), pronto().fluxo.mes)
        assertEquals(900L, pronto().fluxo.saldoAnterior)
    }

    @Test
    fun `o fluxo le desde a ancora que da o saldo do fim do mes anterior`() = runTest(despachante) {
        cadastros.contas.value = listOf(corrente)
        ancoras.lista.value = listOf(Ancora("corrente", LocalDate.of(2026, 10, 15), 1_000), Ancora("corrente", hoje.minusDays(1), 5_000))
        val outubro = mercado.copy(id = "o1", data = LocalDate.of(2026, 10, 20), status = StatusLancamento.REALIZADO, valorCentavos = -100, conta = "corrente")
        repositorio.lancamentos.value = listOf(outubro)
        observar()
        // Dezembro parte do saldo de novembro, que sai da âncora de outubro.
        assertEquals(LocalDate.of(2026, 10, 15), repositorio.cortes.last().second)
        assertEquals(900L, pronto().fluxo.saldoAnterior)
        assertEquals(5_000L, pronto().fluxo.saldoFinal)

        viewModel.mesAnterior()
        assertEquals(900L, pronto().fluxo.saldoAnterior)
        assertEquals(900L, pronto().fluxo.saldoFinal)
    }

    private val aluguel = Recorrencia("aluguel", "Aluguel", -150_000, Natureza.DESPESA, RegraDoDia.DIA_FIXO, 25)

    @Test
    fun `o previsto das recorrencias por nascer e pedido uma vez, e a em dia ou arquivada nao`() = runTest(despachante) {
        val emDia = aluguel.copy(id = "luz", geradoAte = YearMonth.of(2027, 1))
        val arquivada = aluguel.copy(id = "velha", arquivada = true)
        recorrencias.lista.value = listOf(aluguel, emDia, arquivada)
        observar()
        assertEquals(listOf(Triple("casa1", "aluguel", hoje)), recorrencias.geracoes.map { Triple(it.hid, it.id, it.hoje) })

        // Com a geração em andamento, a nova emissão não pede de novo.
        cadastros.contas.value = listOf(corrente)
        assertEquals(1, recorrencias.geracoes.size)

        // A geração terminou e gravou o mês: nada mais falta.
        recorrencias.geracoes.single().aoTerminar()
        recorrencias.lista.value = listOf(aluguel.copy(geradoAte = YearMonth.of(2027, 1)), emDia, arquivada)
        assertEquals(1, recorrencias.geracoes.size)
    }

    @Test
    fun `a geracao que falhou e pedida de novo na emissao seguinte`() = runTest(despachante) {
        recorrencias.lista.value = listOf(aluguel)
        observar()
        recorrencias.geracoes.single().aoTerminar()

        cadastros.contas.value = listOf(corrente)
        assertEquals(2, recorrencias.geracoes.size)
    }

    @Test
    fun `a recorrencia com a conta fora do fluxo de caixa nao gera`() = runTest(despachante) {
        cadastros.contas.value = listOf(corrente.copy(fluxoDeCaixa = false))
        recorrencias.lista.value = listOf(aluguel.copy(conta = "corrente"))
        observar()
        assertTrue(recorrencias.geracoes.isEmpty())

        cadastros.contas.value = listOf(corrente)
        assertEquals(listOf("aluguel"), recorrencias.geracoes.map { it.id })
        assertEquals(listOf(corrente), recorrencias.geracoes.single().contas)
    }

    @Test
    fun `a falha ao ler as recorrencias nao derruba o fluxo de caixa`() = runTest(despachante) {
        recorrencias.falharLeitura = true
        repositorio.lancamentos.value = listOf(mercado)
        observar()

        assertEquals(listOf("m1"), pronto().lancamentos.map { it.id })
        assertTrue(recorrencias.geracoes.isEmpty())
    }

    @Test
    fun `conta os avisos que esperam na caixa de entrada`() = runTest(despachante) {
        observar()
        assertEquals(0, pronto().pendentes)

        val aviso = Pendente("c1", "com.exemplo.banco", "Aviso", "R$ 1,23", Instant.parse("2026-12-15T12:00:00Z"), StatusPendente.NAO_ENTENDIDA)
        caixa.lista.value = listOf(aviso, aviso.copy(id = "c2", status = StatusPendente.SEM_CADASTRO))
        assertEquals(2, pronto().pendentes)
        assertEquals(0, pronto().semCategoria)
    }

    @Test
    fun `conta as receitas sem categoria de qualquer mes, e a que ganha uma sai da conta`() = runTest(despachante) {
        cadastros.contas.value = listOf(corrente)
        val pix = mercado.copy(id = "cap-p1", valorCentavos = 12_000, natureza = Natureza.RECEITA, status = StatusLancamento.REALIZADO)
        val antiga = pix.copy(id = "r2", data = LocalDate.of(2026, 3, 2))
        repositorio.lancamentos.value = listOf(pix, antiga, pix.copy(id = "r3", categoria = "casa"), mercado)
        observar()
        assertEquals(2, pronto().semCategoria)
        assertEquals(0, pronto().pendentes)

        repositorio.lancamentos.value = listOf(pix.copy(categoria = "casa"), antiga)
        assertEquals(1, pronto().semCategoria)
    }

    @Test
    fun `a falha ao ler as receitas nao derruba o fluxo de caixa nem a contagem dos avisos`() = runTest(despachante) {
        repositorio.falharReceitas = true
        repositorio.lancamentos.value = listOf(mercado)
        caixa.lista.value =
            listOf(Pendente("c1", "com.exemplo.banco", "Aviso", "R$ 1,23", Instant.parse("2026-12-15T12:00:00Z"), StatusPendente.NAO_ENTENDIDA))
        observar()

        assertEquals(listOf("m1"), pronto().lancamentos.map { it.id })
        assertEquals(1, pronto().pendentes)
        assertEquals(0, pronto().semCategoria)
    }

    @Test
    fun `a falha ao ler a caixa de entrada nao derruba o fluxo de caixa`() = runTest(despachante) {
        caixa.falharLeitura = true
        repositorio.lancamentos.value = listOf(mercado)
        observar()

        assertEquals(listOf("m1"), pronto().lancamentos.map { it.id })
        assertEquals(0, pronto().pendentes)
    }

    @Test
    fun `editar o previsto da recorrencia mantem o vinculo, e troca-lo nao grava`() = runTest(despachante) {
        val gerado = mercado.copy(id = "aluguel-2026-12", recorrencia = "aluguel")
        repositorio.lancamentos.value = listOf(gerado)
        observar()

        assertNull(viewModel.realizar(gerado))
        assertEquals(ErroLancamento.RECORRENCIA_IMUTAVEL, viewModel.salvar(gerado.copy(recorrencia = null)))

        assertEquals(listOf("casa1" to gerado.copy(status = StatusLancamento.REALIZADO, data = hoje)), repositorio.salvos)
    }

    // Cartão que fecha no dia 20 e vence no 28, debitado na corrente. 28/12/2026 é segunda-feira.
    private val nubank = Cartao("nu", "Nubank", "p1", contaDebito = "corrente", diaFechamento = 20, diaVencimento = 28)
    private val feira = Compra("c1", "nu", LocalDate.of(2026, 12, 10), "Feira", -10_000)
    private val farmacia = Compra("c2", "nu", LocalDate.of(2026, 12, 18), "Farmácia", -2_000)

    /** A casa com a corrente conferida ontem em R$ 500,00, o cartão e as [lista] compras. */
    private fun comCompras(vararg lista: Compra) {
        cadastros.contas.value = listOf(corrente)
        cadastros.cartoes.value = listOf(nubank)
        ancoras.lista.value = listOf(Ancora("corrente", hoje.minusDays(1), 50_000))
        compras.lista.value = lista.toList()
    }

    private fun faturaDeDezembro() = pronto().faturas.first { it.id == "fatura-nu-2026-12" }

    @Test
    fun `a fatura nasce das compras no mes do vencimento, na conta de debito`() = runTest(despachante) {
        // A compra do dia do fechamento já vai para a fatura de janeiro.
        val noFechamento = Compra("c3", "nu", LocalDate.of(2026, 12, 20), "Livro", -3_000)
        comCompras(feira, farmacia, noFechamento)
        observar()

        val linha = pronto().fluxo.lancamentos.single()
        assertEquals("fatura-nu-2026-12", linha.lancamento.id)
        assertEquals(LocalDate.of(2026, 12, 28), linha.lancamento.data)
        assertEquals(-12_000L, linha.valor)
        assertEquals(38_000L, linha.saldo)
        assertEquals("corrente", linha.lancamento.conta)
        assertEquals(StatusLancamento.PREVISTO, linha.lancamento.status)
        assertEquals(listOf("nu"), pronto().cadastros.cartoes.map { it.id })
        assertTrue(repositorio.salvos.isEmpty())

        viewModel.escolherConta("corrente")
        assertEquals(listOf("fatura-nu-2026-12"), pronto().fluxo.lancamentos.map { it.lancamento.id })

        viewModel.proximoMes()
        val janeiro = pronto().fluxo.lancamentos.single()
        assertEquals("fatura-nu-2027-01", janeiro.lancamento.id)
        assertEquals(-3_000L, janeiro.valor)
        assertEquals(35_000L, janeiro.saldo)
    }

    @Test
    fun `o check grava a fatura realizada no id dela, e a gravada toma o lugar da soma`() = runTest(despachante) {
        comCompras(feira)
        observar()
        val derivada = faturaDeDezembro().derivada

        assertNull(viewModel.realizar(derivada))
        val paga = derivada.copy(status = StatusLancamento.REALIZADO, data = hoje)
        assertEquals(listOf("casa1" to paga), repositorio.salvos)

        repositorio.lancamentos.value = listOf(paga)
        compras.lista.value = listOf(feira, farmacia)
        assertEquals(paga, faturaDeDezembro().gravada)
        assertEquals(listOf(paga), pronto().fluxo.lancamentos.map { it.lancamento })
        assertEquals(-12_000L, faturaDeDezembro().somaCentavos)
    }

    @Test
    fun `o valor do banco grava a fatura, e voltar as compras a apaga com desfazer`() = runTest(despachante) {
        comCompras(feira)
        observar()
        val doBanco = faturaDeDezembro().derivada.copy(valorCentavos = -12_500)

        assertNull(viewModel.salvar(doBanco))
        assertEquals(listOf("casa1" to doBanco), repositorio.salvos)

        repositorio.lancamentos.value = listOf(doBanco)
        assertEquals(-12_500L, pronto().fluxo.lancamentos.single().valor)
        viewModel.voltarAsCompras(faturaDeDezembro())
        assertEquals(listOf("casa1" to "fatura-nu-2026-12"), repositorio.apagados)
        assertEquals(AvisoLancamentos.VoltouAsCompras(doBanco), viewModel.aviso.value)

        viewModel.desfazer()
        assertEquals("casa1" to doBanco, repositorio.salvos.last())
    }

    @Test
    fun `a fatura sem mudanca nao e gravada, e a que nao existe nao se salva`() = runTest(despachante) {
        comCompras(feira)
        observar()
        val derivada = faturaDeDezembro().derivada

        assertNull(viewModel.salvar(derivada))
        assertEquals(ErroLancamento.INDISPONIVEL, viewModel.salvar(derivada.copy(id = "fatura-nu-2027-05")))
        assertEquals(ErroLancamento.CARTAO_INVALIDO, viewModel.salvar(derivada.copy(conta = "outra", valorCentavos = -1)))
        viewModel.apagar(derivada)
        assertTrue(repositorio.salvos.isEmpty())
        assertTrue(repositorio.apagados.isEmpty())
    }

    @Test
    fun `a soma que ja e o valor do banco grava a fatura sem mudanca`() = runTest(despachante) {
        comCompras(feira)
        observar()
        val derivada = faturaDeDezembro().derivada

        assertNull(viewModel.salvar(derivada, valorDoBanco = true))
        assertEquals(listOf("casa1" to derivada), repositorio.salvos)
    }

    @Test
    fun `confirmar grava a fatura fechada com a soma das compras, e a aberta e a gravada ficam como estao`() = runTest(despachante) {
        comCompras(feira)
        observar()
        fun confirmarALinha() = assertNull(viewModel.confirmar(pronto().fluxo.lancamentos.single().lancamento))

        // Aberta até 20/12, sem projeção por ter poucos dias de histórico, e depois com ela.
        assertNull(faturaDeDezembro().projecao)
        confirmarALinha()
        comCompras(doCicloAberto)
        confirmarALinha()
        assertTrue(repositorio.confirmados.isEmpty())

        comCompras(feira)
        cadastros.cartoes.value = listOf(nubank.copy(diaFechamento = 15))
        val derivada = faturaDeDezembro().derivada
        confirmarALinha()
        assertEquals(listOf("casa1" to derivada), repositorio.confirmados)
        repositorio.respostasDoConfirmar.single()(null)

        repositorio.lancamentos.value = listOf(derivada)
        confirmarALinha()
        assertEquals(1, repositorio.confirmados.size)
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `com a tela aberta ate o fechamento, a fatura ainda projetada nao se confirma pela estimativa`() = runTest(despachante) {
        comCompras(doCicloAberto)
        observar()
        val linha = pronto().fluxo.lancamentos.single().lancamento
        assertEquals(faturaDeDezembro().projecao?.valorCentavos, linha.valorCentavos)

        hoje = LocalDate.of(2026, 12, 20)
        assertNull(viewModel.confirmar(linha))
        assertTrue(repositorio.confirmados.isEmpty())
    }

    @Test
    fun `na virada do dia, a tela aberta refaz a projecao e o saldo, sem piscar nem trocar o mes`() = runTest(despachante) {
        comCompras(doCicloAberto)
        val vistos = mutableListOf<EstadoLancamentos>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }
        assertEquals(-23_000L, pronto().fluxo.lancamentos.single().valor)
        assertEquals(hoje, pronto().conferencia.hoje)
        vistos.clear()

        // R$ 200,00 em 21 dias, com 2 dias por vir.
        hoje = LocalDate.of(2026, 12, 17)
        advanceTimeBy(INTERVALO_DO_DIA_MS + 1)
        assertEquals(hoje, viewModel.dia.value)
        assertEquals(-21_904L, pronto().fluxo.lancamentos.single().valor)
        assertEquals(hoje, pronto().conferencia.hoje)

        // Fechada, ela é só a soma das compras. A virada do mês não tira o casal do que ele está vendo.
        hoje = LocalDate.of(2027, 1, 1)
        advanceTimeBy(INTERVALO_DO_DIA_MS)
        assertEquals(-20_000L, pronto().fluxo.lancamentos.single().valor)
        assertEquals(YearMonth.of(2026, 12), pronto().mes)
        assertTrue(vistos.none { it is EstadoLancamentos.Carregando })
    }

    @Test
    fun `a virada do mes com a tela aberta gera o previsto do mes novo`() = runTest(despachante) {
        recorrencias.lista.value = listOf(aluguel.copy(geradoAte = YearMonth.of(2027, 1)))
        observar()
        assertTrue(recorrencias.geracoes.isEmpty())

        hoje = LocalDate.of(2027, 1, 1)
        advanceTimeBy(INTERVALO_DO_DIA_MS + 1)
        assertEquals(listOf("aluguel" to hoje), recorrencias.geracoes.map { it.id to it.hoje })
    }

    @Test
    fun `a data sozinha nao grava a fatura, que ficaria confirmada sem o valor do banco`() = runTest(despachante) {
        comCompras(feira)
        observar()
        val adiada = faturaDeDezembro().derivada.let { it.copy(data = it.data.plusDays(1)) }

        assertEquals(ErroLancamento.FATURA_SEM_VALOR_DO_BANCO, viewModel.salvar(adiada))
        assertTrue(repositorio.salvos.isEmpty())

        assertNull(viewModel.salvar(adiada, valorDoBanco = true))
        val gravada = adiada.copy(valorCentavos = -12_500)
        assertNull(viewModel.salvar(gravada))
        repositorio.lancamentos.value = listOf(gravada)
        // A gravada já tem o valor do banco, e a data dela muda à vontade.
        val antes = gravada.copy(data = gravada.data.minusDays(2))
        assertNull(viewModel.salvar(antes))
        assertEquals(listOf(adiada, gravada, antes), repositorio.salvos.map { it.second })
    }

    /** 20 dias de compras até hoje, 16/12: R$ 200,00, ou R$ 10,00 por dia. Faltam 3 dias, de 17 a 19/12. */
    private val doCicloAberto = Compra("c0", "nu", LocalDate.of(2026, 11, 27), "Mercado", -20_000)

    @Test
    fun `a fatura aberta entra no saldo com a projecao, no total e na conta`() = runTest(despachante) {
        comCompras(doCicloAberto)
        observar()

        val linha = pronto().fluxo.lancamentos.single()
        assertEquals(-23_000L, linha.valor)
        assertEquals(27_000L, linha.saldo)
        assertEquals(27_000L, pronto().fluxo.saldoFinal)
        assertEquals(-20_000L, faturaDeDezembro().derivada.valorCentavos)
        // O que está no banco hoje não conta a estimativa.
        assertEquals(50_000L, pronto().conferencia.total)

        viewModel.escolherConta("corrente")
        assertEquals(27_000L, pronto().fluxo.lancamentos.single().saldo)

        // A compra de hoje entra inteira, e a média anda com ela: R$ 14,00 por dia.
        compras.lista.value = listOf(doCicloAberto, Compra("c9", "nu", hoje, "Padaria", -8_000))
        assertEquals(-28_000L - 3 * 1_400, pronto().fluxo.lancamentos.single().valor)
        assertTrue(repositorio.salvos.isEmpty())
    }

    @Test
    fun `a projecao nunca e gravada, nem pelo check nem sem mudanca`() = runTest(despachante) {
        comCompras(doCicloAberto)
        observar()
        val projetada = pronto().fluxo.lancamentos.single().lancamento
        val derivada = faturaDeDezembro().derivada

        assertNull(viewModel.salvar(derivada))
        assertTrue(repositorio.salvos.isEmpty())

        assertNull(viewModel.realizar(projetada))
        assertEquals(listOf("casa1" to derivada.copy(status = StatusLancamento.REALIZADO, data = hoje)), repositorio.salvos)
    }

    @Test
    fun `o valor do banco desliga a projecao, e voltar as compras a religa`() = runTest(despachante) {
        comCompras(doCicloAberto)
        observar()
        val doBanco = faturaDeDezembro().derivada.copy(valorCentavos = -21_500)

        assertNull(viewModel.salvar(doBanco))
        repositorio.lancamentos.value = listOf(doBanco)
        assertNull(faturaDeDezembro().projecao)
        assertEquals(-21_500L, pronto().fluxo.lancamentos.single().valor)

        viewModel.voltarAsCompras(faturaDeDezembro())
        repositorio.lancamentos.value = emptyList()
        assertEquals(-23_000L, pronto().fluxo.lancamentos.single().valor)
    }

    @Test
    fun `o menor saldo conta a fatura projetada e nao muda com o mes nem com a conta`() = runTest(despachante) {
        comCompras(doCicloAberto)
        repositorio.lancamentos.value = listOf(
            mercado.copy(id = "aluguel", data = LocalDate.of(2027, 1, 5), valorCentavos = -30_000, conta = "corrente"),
        )
        observar()

        // R$ 500,00 menos a fatura de 28/12, de R$ 230,00, e o aluguel. Depois vem a de janeiro, R$ 10,00 por 31 dias.
        val menor = pronto().menorSaldo!!
        assertEquals(MenorSaldo(LocalDate.of(2027, 1, 31), SaldoDoDia(LocalDate.of(2027, 1, 28), 50_000L - 23_000 - 30_000 - 31_000), LocalDate.of(2027, 1, 5)), menor)

        viewModel.mesAnterior()
        assertEquals(menor, pronto().menorSaldo)
        viewModel.escolherConta("corrente")
        assertEquals(menor, pronto().menorSaldo)

        viewModel.abrirNoDia(menor.menor.data)
        assertEquals(YearMonth.of(2027, 1), pronto().mes)
        assertNull(pronto().fluxo.conta)
        assertEquals(menor.menor.saldoCentavos, pronto().fluxo.saldoFinal)
    }

    @Test
    fun `salvar a compra valida e grava, com a descricao sem espaco nas pontas`() = runTest(despachante) {
        comCompras(feira)
        observar()

        assertNull(viewModel.salvarCompra(Compra("", "nu", hoje, "  Padaria  ", -500, parcelas = 2)))
        assertEquals(listOf("casa1" to Compra("", "nu", hoje, "Padaria", -500, parcelas = 2)), compras.salvas)
        assertEquals(ErroCompra.CARTAO_INVALIDO, viewModel.salvarCompra(Compra("", "outro", hoje, "Padaria", -500)))
        assertEquals(ErroCompra.INDISPONIVEL, viewModel.salvarCompra(feira.copy(id = "nao-existe")))
        assertNull(viewModel.salvarCompra(feira.copy(valorCentavos = -9_000)))
        assertEquals(2, compras.salvas.size)
    }

    @Test
    fun `a realizada nao aceita data futura, e a prevista salva diz em qual fatura caiu`() = runTest(despachante) {
        comCompras(feira)
        observar()

        val futura = Compra("", "nu", LocalDate.of(2026, 12, 20), "Anuidade", -5_000)
        assertEquals(ErroCompra.REALIZADA_FUTURA, viewModel.salvarCompra(futura))
        assertNull(viewModel.aviso.value)

        assertNull(viewModel.salvarCompra(futura.copy(prevista = true)))
        val deJaneiro = OndeCaiu("Nubank", LocalDate.of(2027, 1, 28), parcelada = false, prevista = true)
        assertEquals(AvisoLancamentos.CompraEmOutraFatura(deJaneiro), viewModel.aviso.value)

        // A recusa toma o lugar do aviso.
        compras.recusar = true
        assertNull(viewModel.salvarCompra(futura.copy(prevista = true)))
        assertEquals(AvisoLancamentos.FalhaAoSalvar, viewModel.aviso.value)
    }

    /** A compra que o casal esperava e a do aviso do banco, de outro nome e 4% mais cara. */
    private val anuidade = Compra("c9", "nu", LocalDate.of(2026, 12, 17), "Anuidade", -5_000, categoria = "casa", prevista = true)
    private val doBanco = Compra("cap-x9", "nu", hoje, "LOJA EXEMPLO", -5_200, origem = Origem.CAPTURA, captura = "x9")

    @Test
    fun `a prevista entra no fluxo sem entrar na soma da fatura`() = runTest(despachante) {
        comCompras(feira, anuidade)
        observar()

        assertEquals(-10_000L, faturaDeDezembro().somaCentavos)
        assertEquals(listOf("c9"), faturaDeDezembro().previstas.map { it.compra.id })
        assertEquals(-15_000L, pronto().fluxo.lancamentos.single().valor)
    }

    @Test
    fun `confirmar a prevista espera o servidor, uma vez so, e o desfazer devolve as duas`() = runTest(despachante) {
        comCompras(anuidade, doBanco)
        observar()
        assertEquals(mapOf("cap-x9" to anuidade), pronto().previstas)

        viewModel.confirmarPrevista(doBanco)
        viewModel.confirmarPrevista(doBanco)
        assertEquals(listOf(Triple("casa1", anuidade, doBanco)), compras.confirmadas)
        assertNull(viewModel.aviso.value)
        assertEquals(setOf("c9", "cap-x9"), viewModel.aCaminho.value)
        compras.respostasDasConfirmadas.single()(null)
        assertTrue(viewModel.aCaminho.value.isEmpty())
        assertEquals(AvisoLancamentos.PrevistaConfirmada(anuidade), viewModel.aviso.value)

        viewModel.desfazer()
        viewModel.desfazer()
        assertEquals(listOf(Triple("casa1", anuidade, doBanco)), compras.confirmadasDesfeitas)
    }

    @Test
    fun `a prevista que nao foi confirmada diz por que, nao tem desfazer e se pede de novo`() = runTest(despachante) {
        comCompras(anuidade, doBanco)
        observar()
        viewModel.confirmarPrevista(anuidade)
        assertTrue(compras.confirmadas.isEmpty())

        FalhaNoPrevisto.entries.forEachIndexed { i, falha ->
            viewModel.confirmarPrevista(doBanco)
            compras.respostasDasConfirmadas[i](falha)
            assertEquals(AvisoLancamentos.PrevistaNaoConfirmada(falha), viewModel.aviso.value)
        }
        viewModel.desfazer()
        assertTrue(compras.confirmadasDesfeitas.isEmpty())
    }

    @Test
    fun `apagar a compra avisa, desfazer a devolve, e a recusa avisa`() = runTest(despachante) {
        comCompras(feira)
        observar()

        viewModel.apagarCompra(feira)
        assertEquals(listOf("casa1" to "c1"), compras.apagadas)
        assertEquals(AvisoLancamentos.CompraApagada(feira), viewModel.aviso.value)
        viewModel.desfazer()
        assertEquals(listOf("casa1" to feira), compras.salvas)

        compras.recusar = true
        viewModel.apagarCompra(feira)
        assertEquals(AvisoLancamentos.FalhaAoApagar, viewModel.aviso.value)
    }

    @Test
    fun `a compra editada so se grava se ainda existe, e a nova e a devolvida sempre`() = runTest(despachante) {
        // O aviso do banco pode confirmar a prevista, e ela sair, com a edição à espera da rede.
        val prevista = feira.copy(prevista = true)
        comCompras(prevista)
        observar()

        assertNull(viewModel.salvarCompra(prevista.copy(descricao = "Feira grande")))
        assertEquals(listOf("c1"), compras.existentes)
        assertNull(viewModel.salvarCompra(prevista.copy(id = "")))
        viewModel.apagarCompra(prevista)
        viewModel.desfazer()
        assertEquals(3, compras.salvas.size)
        assertEquals(listOf("c1"), compras.existentes)
    }

    @Test
    fun `marcar o estorno grava a compra, e a fatura a perde da soma`() = runTest(despachante) {
        val doPush = feira.copy(id = "cap-x2", origem = Origem.CAPTURA, captura = "x2")
        comCompras(doPush, farmacia)
        observar()

        assertEquals(ErroCompra.ESTORNO_ANTES_DA_COMPRA, viewModel.salvarCompra(doPush.copy(estornadaEm = LocalDate.of(2026, 12, 9))))
        val estornada = doPush.copy(estornadaEm = LocalDate.of(2026, 12, 18))
        assertNull(viewModel.salvarCompra(estornada))
        assertEquals(listOf("casa1" to estornada), compras.salvas)
        assertTrue(compras.comOEstornoDoServidor.isEmpty())
        // Sem mexer no estorno, fica o que está no servidor.
        assertNull(viewModel.salvarCompra(doPush, manterEstorno = true))
        assertEquals(listOf("cap-x2"), compras.comOEstornoDoServidor)

        compras.lista.value = listOf(estornada, farmacia)
        val linha = pronto().fluxo.lancamentos.single()
        assertEquals(-2_000L, linha.valor)
        assertEquals(48_000L, linha.saldo)
    }

    @Test
    fun `a compra do push muda so a categoria, se apaga e o desfazer a devolve`() = runTest(despachante) {
        val doPush = feira.copy(id = "cap-x2", origem = Origem.CAPTURA, captura = "x2")
        comCompras(doPush)
        cadastros.categorias.value = listOf(Categoria("casa", "Casa"))
        observar()

        assertEquals(ErroCompra.ORIGEM_INVALIDA, viewModel.salvarCompra(doPush.copy(valorCentavos = -1)))
        assertNull(viewModel.salvarCompra(doPush.copy(categoria = "casa")))
        viewModel.apagarCompra(doPush)
        assertEquals(listOf("casa1" to "cap-x2"), compras.apagadas)
        viewModel.desfazer()

        assertEquals(listOf("casa1" to doPush.copy(categoria = "casa"), "casa1" to doPush), compras.salvas)
    }

    private val transporte = Categoria("transporte", "Transporte")
    private val taxi = Categoria("taxi", "Táxi", mae = "transporte")

    @Test
    fun `aceitar a sugestao do lancamento muda so a categoria, no manual e no do push`() = runTest(despachante) {
        cadastros.categorias.value = listOf(transporte, taxi)
        // O histórico é de um mês que não está à vista.
        val antigo = mercado.copy(id = "a1", data = LocalDate.of(2026, 3, 2), descricao = "Caronas", status = StatusLancamento.REALIZADO, categoria = "taxi")
        val manual = mercado.copy(id = "m2", descricao = "CARONAS")
        val doPush = manual.copy(id = "cap-x1", descricao = "Caronas CARONAS * PENDING", status = StatusLancamento.REALIZADO, origem = Origem.CAPTURA, captura = "x1")
        val outro = mercado.copy(id = "m3", descricao = "Livraria")
        repositorio.lancamentos.value = listOf(antigo, manual, doPush, outro)
        observar()
        assertEquals("taxi", pronto().sugestao.para(manual))
        assertTrue(repositorio.salvos.isEmpty())

        viewModel.aceitarSugestoes(listOf(manual))
        // O manual ainda está previsto, e a edição dele espera o servidor.
        assertEquals(listOf("casa1" to manual.copy(categoria = "taxi")), repositorio.editados)
        // Até a resposta, a linha não se toca, e o segundo toque não vale: a lista ainda o mostra sem a categoria.
        assertEquals(setOf("m2"), viewModel.aCaminho.value)
        viewModel.aceitarSugestoes(listOf(manual))
        repositorio.respostasDaEdicao.single()(FalhaNoPrevisto.SEM_CONEXAO)
        assertTrue(viewModel.aCaminho.value.isEmpty())
        assertEquals(AvisoLancamentos.PrevistoNaoSalvo(FalhaNoPrevisto.SEM_CONEXAO), viewModel.aviso.value)

        viewModel.aceitarSugestoes(listOf(doPush, outro, antigo))
        assertEquals(listOf("casa1" to doPush.copy(categoria = "taxi")), repositorio.salvos)
        assertEquals(1, repositorio.editados.size)
    }

    @Test
    fun `aceitar a sugestao da compra muda so a categoria, na manual e na do push`() = runTest(despachante) {
        cadastros.categorias.value = listOf(transporte, taxi)
        val antiga = feira.copy(id = "a1", data = LocalDate.of(2026, 3, 2), descricao = "Caronas", categoria = "taxi")
        val manual = feira.copy(id = "c5", descricao = "caronas")
        val doPush = feira.copy(id = "cap-x2", descricao = "DL *Caronas", origem = Origem.CAPTURA, captura = "x2", estornadaEm = hoje)
        comCompras(antiga, manual, doPush, farmacia)
        observar()
        assertTrue(compras.salvas.isEmpty())

        viewModel.aceitarSugestoesDasCompras(listOf(manual, doPush, farmacia, antiga))
        assertEquals(listOf("casa1" to manual.copy(categoria = "taxi"), "casa1" to doPush.copy(categoria = "taxi")), compras.salvas)
        assertEquals(listOf("c5", "cap-x2"), compras.comOEstornoDoServidor)
    }

    @Test
    fun `a categoria nova ensina na hora, e a recusa do servidor avisa`() = runTest(despachante) {
        cadastros.categorias.value = listOf(transporte, taxi)
        val sem = feira.copy(descricao = "Caronas")
        comCompras(sem)
        observar()
        assertNull(pronto().sugestao.para(sem))
        viewModel.aceitarSugestoesDasCompras(listOf(sem))
        assertTrue(compras.salvas.isEmpty())

        compras.lista.value = listOf(sem, sem.copy(id = "c9", categoria = "transporte"))
        assertEquals("transporte", pronto().sugestao.para(sem))
        compras.recusar = true
        viewModel.aceitarSugestoesDasCompras(listOf(sem))
        assertEquals(AvisoLancamentos.FalhaAoSalvar, viewModel.aviso.value)
    }

    @Test
    fun `a falha ao ler o historico nao derruba o fluxo de caixa, e as compras ainda ensinam`() = runTest(despachante) {
        repositorio.falharHistorico = true
        cadastros.categorias.value = listOf(transporte, taxi)
        comCompras(feira.copy(descricao = "Caronas", categoria = "taxi"))
        val semCategoria = mercado.copy(descricao = "Caronas")
        repositorio.lancamentos.value = listOf(semCategoria)
        observar()

        assertEquals(listOf("m1"), pronto().lancamentos.map { it.id })
        assertEquals("taxi", pronto().sugestao.para(semCategoria))
    }

    @Test
    fun `os lugares vem das compras, do que tem categoria e dos ultimos 90 dias`() = runTest(despachante) {
        cadastros.categorias.value = listOf(transporte, taxi)
        comCompras(feira.copy(data = LocalDate.of(2026, 1, 5), descricao = "Loja da compra"))
        val base = mercado.copy(status = StatusLancamento.REALIZADO, conta = "corrente")
        repositorio.lancamentos.value = listOf(
            base.copy(id = "a", data = LocalDate.of(2026, 9, 18), descricao = "Loja recente"),
            base.copy(id = "b", data = LocalDate.of(2026, 9, 17), descricao = "Loja antiga"),
            base.copy(id = "c", data = LocalDate.of(2026, 2, 1), descricao = "Loja com categoria", categoria = "taxi"),
        )
        observar()

        val esperados = listOf(
            LugarConhecido("Loja recente", Natureza.DESPESA, conta = "corrente"),
            LugarConhecido("Loja com categoria", Natureza.DESPESA, conta = "corrente", categoria = "taxi"),
            LugarConhecido("Loja da compra", natureza = null, cartao = "nu"),
        )
        assertEquals(esperados, pronto().lugares.para("loja"))
    }

    @Test
    fun `a falha ao ler os ultimos 90 dias nao derruba o fluxo de caixa, e os outros lugares ficam`() = runTest(despachante) {
        repositorio.falharDesde = dosLugares.second
        comCompras(feira)
        repositorio.lancamentos.value = listOf(mercado)
        observar()

        assertEquals(listOf("m1"), pronto().lancamentos.map { it.id })
        assertEquals(1, pronto().lugares.para(feira.descricao).size)
        assertTrue(pronto().lugares.para(mercado.descricao).isEmpty())
    }

    /** As capturas pendentes, as mesmas para todas as casas. O fluxo de caixa só as conta. */
    private class CaixaDeEntradaRepositoryFalso : CaixaDeEntradaRepository {
        val lista = MutableStateFlow<List<Pendente>>(emptyList())
        var falharLeitura = false

        override fun pendentes(hid: String): Flow<List<Pendente>> = flow {
            if (falharLeitura) throw IllegalStateException("leitura falhou")
            lista.collect { emit(it) }
        }

        override fun lancar(hid: String, captura: Pendente, lancamento: Lancamento, aoFalhar: () -> Unit) = Unit
        override fun lancarCompra(hid: String, captura: Pendente, compra: Compra, aoFalhar: () -> Unit) = Unit
        override fun descartar(hid: String, captura: Pendente, aoFalhar: () -> Unit) = Unit
        override fun devolver(hid: String, captura: Pendente, aoFalhar: () -> Unit) = Unit
        override fun lerDeNovo(hid: String, id: String, aoFalhar: () -> Unit) = Unit
    }
}
