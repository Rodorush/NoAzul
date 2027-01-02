package br.com.rodorush.noazul.ui.caixadeentrada

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.caixadeentrada.CaixaDeEntradaRepository
import br.com.rodorush.noazul.caixadeentrada.MotivoSemCadastro
import br.com.rodorush.noazul.caixadeentrada.Pendente
import br.com.rodorush.noazul.caixadeentrada.StatusPendente
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.ErroCadastro
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomeDeLugar
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import br.com.rodorush.noazul.ui.CadastroRepositoryFalso
import br.com.rodorush.noazul.ui.CompraRepositoryFalso
import br.com.rodorush.noazul.ui.LancamentoRepositoryFalso
import br.com.rodorush.noazul.ui.comum.INTERVALO_DO_DIA_MS
import br.com.rodorush.noazul.ui.lancamentos.AvisoLancamentos
import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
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
class CaixaDeEntradaViewModelTest {

    private val despachante = UnconfinedTestDispatcher()
    private var hoje = LocalDate.of(2026, 12, 21)
    private val auth = AuthRepositoryFalso(Usuario(uid = "ana", nome = null))
    private val casas = CasaRepositoryFalso(mutableMapOf("ana" to "casa1", "bia" to "casa2"))
    private val cadastros = CadastroRepositoryFalso()
    private val repositorio = CaixaDeEntradaRepositoryFalso()
    private val lancamentos = LancamentoRepositoryFalso()
    private val compras = CompraRepositoryFalso()
    private val viewModel by lazy { CaixaDeEntradaViewModel(auth, casas, cadastros, repositorio, lancamentos, compras) { hoje } }

    private val naoEntendida = Pendente(
        id = "c1",
        pacote = "com.exemplo.banco",
        titulo = "Loja te devolveu R$ 10,00",
        texto = "Para mais detalhes, acesse aqui.",
        postedAt = Instant.parse("2026-12-20T20:21:00Z"),
        status = StatusPendente.NAO_ENTENDIDA,
    )
    private val semCadastro = naoEntendida.copy(
        id = "c2",
        titulo = "LOJA EXEMPLO",
        texto = "R$ 12,34 com cartão final 0000",
        postedAt = Instant.parse("2026-12-19T15:00:00Z"),
        status = StatusPendente.SEM_CADASTRO,
        motivo = MotivoSemCadastro.SEM_CARTAO,
    )
    private val despesa = Lancamento(
        id = "",
        data = LocalDate.of(2026, 12, 20),
        descricao = "  Estorno  ",
        valorCentavos = -1234,
        status = StatusLancamento.REALIZADO,
        natureza = Natureza.DESPESA,
        conta = "corrente",
    )
    private val compra = Compra(
        id = "",
        cartao = "cartao1",
        data = LocalDate.of(2026, 12, 19),
        descricao = " LOJA EXEMPLO ",
        valorCentavos = -1234,
    )
    private val pix = Lancamento(
        id = "cap-p1",
        data = LocalDate.of(2026, 12, 20),
        descricao = "CARLA EXEMPLO",
        valorCentavos = 12_000,
        status = StatusLancamento.REALIZADO,
        natureza = Natureza.RECEITA,
        origem = Origem.CAPTURA,
        conta = "corrente",
        captura = "p1",
    )
    private val venda = pix.copy(id = "r1", data = LocalDate.of(2026, 11, 3), descricao = "Venda da cadeira", origem = Origem.MANUAL, captura = null)
    private val anterior = pix.copy(id = "cap-p0", data = LocalDate.of(2026, 10, 5), categoria = "vendas", captura = "p0")

    @Before
    fun prepara() {
        Dispatchers.setMain(despachante)
        cadastros.contas.value = listOf(Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"))
        cadastros.cartoes.value = listOf(Cartao("cartao1", "Cartão", "p1", "corrente", 3, 10))
    }

    @After
    fun limpa() = Dispatchers.resetMain()

    /** O estado só anda com alguém olhando, como a tela. */
    private fun TestScope.observar() {
        backgroundScope.launch { viewModel.estado.collect {} }
    }

    private fun pronto() = viewModel.estado.value as EstadoCaixaDeEntrada.Pronto

    @Test
    fun `lista as pendentes da casa com os cadastros para o formulario`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida, semCadastro)
        observar()

        assertEquals("casa1", pronto().hid)
        assertEquals(listOf("c1", "c2"), pronto().pendentes.map { it.id })
        assertEquals(listOf("corrente"), pronto().cadastros.contas.map { it.id })
        assertEquals(listOf("cartao1"), pronto().cadastros.cartoes.map { it.id })
        assertEquals(listOf("casa1"), repositorio.consultas)
    }

    @Test
    fun `sem casa avisa, e a falha na leitura vira erro`() = runTest(despachante) {
        casas.casas.remove("ana")
        observar()
        assertEquals(EstadoCaixaDeEntrada.SemCasa, viewModel.estado.value)

        casas.casas["ana"] = "casa1"
        repositorio.falharLeitura = true
        viewModel.tentarDeNovo()
        assertEquals(EstadoCaixaDeEntrada.Erro, viewModel.estado.value)
    }

    @Test
    fun `a volta a tela depois da parada nao passa pelo carregando`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida)
        val primeira = backgroundScope.launch { viewModel.estado.collect {} }
        assertEquals("casa1", pronto().hid)
        primeira.cancel()
        advanceTimeBy(6_000)

        val vistos = mutableListOf<EstadoCaixaDeEntrada>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }

        assertTrue(vistos.none { it is EstadoCaixaDeEntrada.Carregando })
        assertEquals(listOf("c1"), pronto().pendentes.map { it.id })
        // A lista voltou a ouvir o Firestore.
        assertEquals(2, repositorio.consultas.size)
    }

    @Test
    fun `na virada do dia, a caixa aberta passa ao dia novo sem piscar`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida)
        val vistos = mutableListOf<EstadoCaixaDeEntrada>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }
        assertEquals(hoje, viewModel.dia.value)
        vistos.clear()

        hoje = LocalDate.of(2026, 12, 22)
        advanceTimeBy(INTERVALO_DO_DIA_MS + 1)
        assertEquals(hoje, viewModel.dia.value)
        assertEquals(listOf("c1"), pronto().pendentes.map { it.id })
        assertTrue(vistos.none { it is EstadoCaixaDeEntrada.Carregando })
    }

    @Test
    fun `a troca de conta passa pelo carregando e le a outra casa`() = runTest(despachante) {
        observar()
        assertEquals("casa1", pronto().hid)

        val vistos = mutableListOf<EstadoCaixaDeEntrada>()
        backgroundScope.launch { viewModel.estado.collect { vistos += it } }
        auth.usuario.value = Usuario(uid = "bia", nome = null)

        assertTrue(vistos.any { it is EstadoCaixaDeEntrada.Carregando })
        assertEquals("casa2", pronto().hid)
    }

    @Test
    fun `lancar grava o lancamento manual com o id da captura e a descricao limpa`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida)
        observar()

        assertNull(viewModel.lancar(naoEntendida, despesa))

        val esperado = despesa.copy(id = "cap-c1", descricao = "Estorno", origem = Origem.MANUAL)
        assertEquals(listOf(Triple("casa1", "c1", esperado)), repositorio.lancados)
    }

    @Test
    fun `lancar a compra no cartao grava a compra manual com o id da captura`() = runTest(despachante) {
        repositorio.lista.value = listOf(semCadastro)
        observar()

        assertNull(viewModel.lancarCompra(semCadastro, compra))

        val esperada = compra.copy(id = "cap-c2", descricao = "LOJA EXEMPLO")
        assertEquals(listOf(Triple("casa1", "c2", esperada)), repositorio.comprasLancadas)
        assertNull(viewModel.aviso.value)
    }

    @Test
    fun `a compra lancada fora da fatura aberta diz em qual caiu`() = runTest(despachante) {
        repositorio.lista.value = listOf(semCadastro)
        observar()
        val cartao = cadastros.cartoes.value.single { it.id == compra.cartao }

        assertNull(viewModel.lancarCompra(semCadastro, compra.copy(data = hoje.minusMonths(2))))

        val aviso = viewModel.aviso.value as AvisoCaixaDeEntrada.CompraEmOutraFatura
        assertEquals(cartao.nome, aviso.ondeCaiu.cartao)
        assertEquals(Faturas.vencimento(cartao, Faturas.mesDaCompra(cartao, hoje.minusMonths(2))), aviso.ondeCaiu.vencimento)
    }

    @Test
    fun `no aparelho de um fuso atras, o lancamento do aviso vale no dia do banco, e nao depois dele`() = runTest(despachante) {
        val daMadrugada = semCadastro.copy(postedAt = Instant.parse("2026-12-22T03:30:00Z"))
        repositorio.lista.value = listOf(daMadrugada)
        observar()
        val amanha = hoje.plusDays(1)

        assertEquals(ErroCompra.REALIZADA_FUTURA, viewModel.lancarCompra(daMadrugada, compra.copy(data = amanha.plusDays(1))))
        assertEquals(ErroLancamento.REALIZADO_FUTURO, viewModel.lancar(daMadrugada, despesa.copy(data = amanha.plusDays(1))))
        assertNull(viewModel.lancarCompra(daMadrugada, compra.copy(data = amanha)))
        assertNull(viewModel.lancar(daMadrugada, despesa.copy(data = amanha)))
        assertEquals(amanha, repositorio.comprasLancadas.single().third.data)
        assertEquals(amanha, repositorio.lancados.single().third.data)
    }

    @Test
    fun `o erro de validacao volta ao formulario e nada se grava`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida)
        observar()

        assertEquals(ErroLancamento.VALOR_INVALIDO, viewModel.lancar(naoEntendida, despesa.copy(valorCentavos = 1234)))
        assertEquals(ErroLancamento.REALIZADO_FUTURO, viewModel.lancar(naoEntendida, despesa.copy(data = hoje.plusDays(1))))
        assertEquals(ErroCompra.CARTAO_INVALIDO, viewModel.lancarCompra(naoEntendida, compra.copy(cartao = "outro")))

        assertTrue(repositorio.lancados.isEmpty())
        assertTrue(repositorio.comprasLancadas.isEmpty())
    }

    @Test
    fun `a captura que saiu da caixa nao se lanca nem se descarta`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida)
        observar()

        assertEquals(ErroLancamento.INDISPONIVEL, viewModel.lancar(semCadastro, despesa))
        assertEquals(ErroCompra.INDISPONIVEL, viewModel.lancarCompra(semCadastro, compra))
        viewModel.descartar(semCadastro)

        assertTrue(repositorio.lancados.isEmpty())
        assertTrue(repositorio.descartadas.isEmpty())
        assertNull(viewModel.aviso.value)
    }

    @Test
    fun `descartar avisa com desfazer, que devolve a captura como estava`() = runTest(despachante) {
        repositorio.lista.value = listOf(semCadastro)
        observar()

        viewModel.descartar(semCadastro)
        assertEquals(listOf("casa1" to "c2"), repositorio.descartadas)
        assertEquals(AvisoCaixaDeEntrada.Descartada(semCadastro), viewModel.aviso.value)

        // A captura descartada sai da caixa antes do desfazer.
        repositorio.lista.value = emptyList()
        viewModel.desfazer()
        assertEquals(listOf("casa1" to semCadastro), repositorio.devolvidas)
        // Não passa pela Cloud Function, que poderia não a devolver à caixa.
        assertTrue(repositorio.lidasDeNovo.isEmpty())

        // O desfazer vale uma vez só.
        viewModel.desfazer()
        assertEquals(1, repositorio.devolvidas.size)
    }

    @Test
    fun `a recusa do desfazer vira aviso`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida)
        observar()
        viewModel.descartar(naoEntendida)
        repositorio.recusar = true

        viewModel.desfazer()

        assertEquals(AvisoCaixaDeEntrada.FalhaAoSalvar, viewModel.aviso.value)
    }

    @Test
    fun `a categoria nova do formulario vai para a casa, e o lancamento do aviso a leva`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida)
        observar()

        assertEquals(NovaCategoria.Recusada(ErroCadastro.NOME_VAZIO), viewModel.cadastrarCategoria(Categoria("", " ")))
        assertEquals(NovaCategoria.Gravada("novo-1"), viewModel.cadastrarCategoria(Categoria("", " Lazer ")))
        assertEquals(listOf("casa1" to Categoria("", "Lazer")), cadastros.salvos)
        assertNull(viewModel.aviso.value)

        cadastros.categorias.value = listOf(Categoria("novo-1", "Lazer"))
        assertNull(viewModel.lancar(naoEntendida, despesa.copy(categoria = "novo-1")))
        assertEquals("novo-1", repositorio.lancados.single().third.categoria)

        cadastros.recusar = true
        viewModel.cadastrarCategoria(Categoria("", "Viagem"))
        assertEquals(AvisoCaixaDeEntrada.FalhaAoCadastrar, viewModel.aviso.value)
    }

    @Test
    fun `ler de novo vale so para a semCadastro`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida, semCadastro)
        observar()

        viewModel.lerDeNovo(naoEntendida)
        viewModel.lerDeNovo(semCadastro)

        assertEquals(listOf("casa1" to "c2"), repositorio.lidasDeNovo)
    }

    @Test
    fun `a recusa do servidor vira aviso`() = runTest(despachante) {
        repositorio.lista.value = listOf(naoEntendida, semCadastro)
        repositorio.recusar = true
        observar()

        assertNull(viewModel.lancar(naoEntendida, despesa))
        assertEquals(AvisoCaixaDeEntrada.FalhaAoSalvar, viewModel.aviso.value)
        viewModel.avisoVisto()

        // A recusa do descarte chega depois do aviso dele e toma o lugar.
        viewModel.descartar(naoEntendida)
        assertEquals(AvisoCaixaDeEntrada.FalhaAoSalvar, viewModel.aviso.value)
        viewModel.avisoVisto()

        viewModel.lerDeNovo(semCadastro)
        assertEquals(AvisoCaixaDeEntrada.FalhaAoSalvar, viewModel.aviso.value)
    }

    @Test
    fun `as receitas sem categoria esperam na caixa, e a sugerida se aceita num toque`() = runTest(despachante) {
        cadastros.categorias.value = listOf(Categoria("vendas", "Vendas"))
        lancamentos.lancamentos.value = listOf(anterior, venda, pix)
        observar()
        assertEquals(listOf("cap-p1", "r1"), pronto().receitas.map { it.id })
        assertEquals(listOf("vendas", null), pronto().receitas.map(pronto().sugestao::para))

        viewModel.aceitarSugestao(venda)
        assertTrue(lancamentos.salvos.isEmpty())
        viewModel.aceitarSugestao(pix)
        assertEquals(listOf("casa1" to pix.copy(categoria = "vendas")), lancamentos.salvos)

        lancamentos.lancamentos.value = listOf(anterior, venda, pix.copy(categoria = "vendas"))
        assertEquals(listOf("r1"), pronto().receitas.map { it.id })
        assertNull(viewModel.avisoDaReceita.value)
    }

    @Test
    fun `a receita aberta no formulario se grava, e a que saiu da caixa nao`() = runTest(despachante) {
        cadastros.categorias.value = listOf(Categoria("vendas", "Vendas"))
        lancamentos.lancamentos.value = listOf(venda)
        observar()

        assertNull(viewModel.salvarReceita(venda.copy(descricao = " Venda da mesa ", categoria = "vendas")))
        assertEquals(listOf("casa1" to venda.copy(descricao = "Venda da mesa", categoria = "vendas")), lancamentos.salvos)
        assertEquals(ErroLancamento.CATEGORIA_INVALIDA, viewModel.salvarReceita(venda.copy(categoria = "outra")))
        assertEquals(ErroLancamento.INDISPONIVEL, viewModel.salvarReceita(pix))
        assertEquals(1, lancamentos.salvos.size)

        lancamentos.recusar = true
        assertNull(viewModel.salvarReceita(venda.copy(categoria = "vendas")))
        assertEquals(AvisoLancamentos.FalhaAoSalvar, viewModel.avisoDaReceita.value)
        viewModel.avisoDaReceitaVisto()
        assertNull(viewModel.avisoDaReceita.value)
        // O aviso das capturas é outro.
        assertNull(viewModel.aviso.value)
    }

    @Test
    fun `a receita apagada volta com o desfazer`() = runTest(despachante) {
        lancamentos.lancamentos.value = listOf(pix)
        observar()

        viewModel.apagarReceita(pix)
        assertEquals(listOf("casa1" to "cap-p1"), lancamentos.apagados)
        assertEquals(AvisoLancamentos.Apagado(pix), viewModel.avisoDaReceita.value)
        lancamentos.lancamentos.value = emptyList()
        viewModel.desfazerReceita()
        assertEquals(listOf("casa1" to pix), lancamentos.salvos)
    }

    @Test
    fun `o nome do lugar vale na caixa, e a recusa dele avisa`() = runTest(despachante) {
        cadastros.nomes.value = NomesDosLugares(listOf(NomeDeLugar("CARLA EXEMPLO", "Carla")))
        lancamentos.lancamentos.value = listOf(pix)
        observar()
        assertEquals("Carla", pronto().cadastros.nomes.dado(pronto().receitas.single()))

        val mudanca = MudancaDeNome("id", "CARLA EXEMPLO", "Carla da feira")
        viewModel.darNome(mudanca)
        assertEquals(listOf("casa1" to mudanca), cadastros.nomesDados)
        assertNull(viewModel.avisoDaReceita.value)
        cadastros.recusar = true
        viewModel.darNome(mudanca.copy(nome = null))
        assertEquals(AvisoLancamentos.FalhaAoSalvar, viewModel.avisoDaReceita.value)
    }

    @Test
    fun `sem ler os lancamentos, a caixa diz que falhou em vez de parecer vazia`() = runTest(despachante) {
        lancamentos.falharLeitura = true
        observar()
        assertEquals(EstadoCaixaDeEntrada.Erro, viewModel.estado.value)

        lancamentos.falharLeitura = false
        lancamentos.lancamentos.value = listOf(pix)
        viewModel.tentarDeNovo()
        assertEquals(listOf("cap-p1"), pronto().receitas.map { it.id })
    }

    @Test
    fun `sem ler as compras, que so ensinam a sugestao, a caixa continua`() = runTest(despachante) {
        compras.falharLeitura = true
        cadastros.categorias.value = listOf(Categoria("vendas", "Vendas"))
        repositorio.lista.value = listOf(naoEntendida)
        lancamentos.lancamentos.value = listOf(anterior, pix)
        observar()

        assertEquals(listOf("c1"), pronto().pendentes.map { it.id })
        assertEquals("vendas", pronto().sugestao.para(pronto().receitas.single()))
    }

    private class AuthRepositoryFalso(inicial: Usuario?) : AuthRepository {
        override val usuario = MutableStateFlow(inicial)
        override suspend fun entrarComGoogle(idToken: String) = Unit
        override suspend fun sair() = Unit
    }

    private class CasaRepositoryFalso(val casas: MutableMap<String, String>) : CasaRepository {
        override suspend fun casaDe(uid: String): String? = casas[uid]
    }

    /** As capturas pendentes, as mesmas para todas as casas, e o registro do que foi pedido a cada uma. */
    private class CaixaDeEntradaRepositoryFalso : CaixaDeEntradaRepository {
        val lista = MutableStateFlow<List<Pendente>>(emptyList())
        val consultas = mutableListOf<String>()
        val lancados = mutableListOf<Triple<String, String, Lancamento>>()
        val comprasLancadas = mutableListOf<Triple<String, String, Compra>>()
        val descartadas = mutableListOf<Pair<String, String>>()
        val devolvidas = mutableListOf<Pair<String, Pendente>>()
        val lidasDeNovo = mutableListOf<Pair<String, String>>()
        var falharLeitura = false
        var recusar = false

        override fun pendentes(hid: String): Flow<List<Pendente>> = flow {
            consultas += hid
            if (falharLeitura) throw IllegalStateException("leitura falhou")
            lista.collect { emit(it) }
        }

        override fun lancar(hid: String, captura: Pendente, lancamento: Lancamento, aoFalhar: () -> Unit) {
            if (recusar) aoFalhar() else lancados += Triple(hid, captura.id, lancamento)
        }

        override fun lancarCompra(hid: String, captura: Pendente, compra: Compra, aoFalhar: () -> Unit) {
            if (recusar) aoFalhar() else comprasLancadas += Triple(hid, captura.id, compra)
        }

        override fun descartar(hid: String, captura: Pendente, aoFalhar: () -> Unit) {
            if (recusar) aoFalhar() else descartadas += hid to captura.id
        }

        override fun devolver(hid: String, captura: Pendente, aoFalhar: () -> Unit) {
            if (recusar) aoFalhar() else devolvidas += hid to captura
        }

        override fun lerDeNovo(hid: String, id: String, aoFalhar: () -> Unit) {
            if (recusar) aoFalhar() else lidasDeNovo += hid to id
        }
    }
}
