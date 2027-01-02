package br.com.rodorush.noazul.ui.relatorios

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.ErroCadastro
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.cadastro.cadastrarCategoria
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.CompraRepository
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fatura.ProjecaoDaFatura
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.fluxo.FechamentoDoMes
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.recorrencia.GeracaoDoPrevisto
import br.com.rodorush.noazul.recorrencia.RecorrenciaRepository
import br.com.rodorush.noazul.relatorio.ItensDoFechamento
import br.com.rodorush.noazul.relatorio.Relatorio
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.SugestaoDeCategoria
import br.com.rodorush.noazul.ui.comum.diaDeHoje
import br.com.rodorush.noazul.ui.lancamentos.AvisoLancamentos
import br.com.rodorush.noazul.ui.lancamentos.EdicaoDeLancamentos
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

sealed interface EstadoRelatorios {
    data object Carregando : EstadoRelatorios
    data object SemCasa : EstadoRelatorios
    data object Erro : EstadoRelatorios

    /**
     * O relatório de um mês da casa [hid].
     *
     * @property fechamento do saldo inicial ao final do fluxo de caixa no mês, ou `null` sem nenhuma conferência até lá.
     * @property itens o que forma cada valor do [fechamento].
     * @property lancamentos os da casa, de qualquer data, como as [compras].
     * @property sugestao a categoria que o histórico da casa sugere para cada lugar.
     */
    data class Pronto(
        val hid: String,
        val relatorio: Relatorio,
        val fechamento: FechamentoDoMes?,
        val cadastros: Cadastros,
        val itens: ItensDoFechamento = ItensDoFechamento.VAZIO,
        val lancamentos: List<Lancamento> = emptyList(),
        val compras: List<Compra> = emptyList(),
        val sugestao: SugestaoDeCategoria = SugestaoDeCategoria(),
    ) : EstadoRelatorios
}

/**
 * O relatório de um mês da casa de quem está logado, a partir do mês de hoje, e o que se categoriza por ele. Lê
 * todos os lançamentos da casa, e só enquanto a tela está à vista. Nesse tempo, nasce também o previsto das recorrências
 * ([GeracaoDoPrevisto]).
 *
 * @param hoje o dia de hoje, trocado nos testes.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class RelatoriosViewModel(
    auth: AuthRepository,
    private val casas: CasaRepository,
    private val cadastros: CadastroRepository,
    private val repositorio: LancamentoRepository,
    private val ancoras: AncoraRepository,
    private val compras: CompraRepository,
    recorrencias: RecorrenciaRepository,
    private val hoje: () -> LocalDate = LocalDate::now,
) : ViewModel() {

    private val tentativas = MutableStateFlow(0)
    private val mes = MutableStateFlow(YearMonth.from(hoje()))
    private val edicao = EdicaoDeLancamentos(repositorio, compras, hoje)
    private val geracao = GeracaoDoPrevisto(recorrencias, hoje)

    /** A conta do último [EstadoRelatorios.Pronto] emitido. */
    private var uidDoPronto: String? = null

    val aviso: StateFlow<AvisoLancamentos?> = edicao.aviso

    /** O dia de hoje. Quando ele vira com a tela aberta, tudo se lê de novo, como na volta a ela. */
    val dia: StateFlow<LocalDate> = viewModelScope.diaDeHoje(PARADA_MS, hoje)

    val estado: StateFlow<EstadoRelatorios> =
        combine(auth.usuario.map { it?.uid }.distinctUntilChanged(), tentativas, dia) { uid, _, _ -> uid }
            .flatMapLatest { uid -> if (uid == null) flowOf(EstadoRelatorios.SemCasa) else daConta(uid) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(PARADA_MS), EstadoRelatorios.Carregando)

    /** Lê a casa de novo, depois de ela não ser achada ou de a leitura falhar. */
    fun tentarDeNovo() {
        tentativas.value++
    }

    fun mesAnterior() {
        mes.value = mes.value.minusMonths(1)
    }

    fun proximoMes() {
        mes.value = mes.value.plusMonths(1)
    }

    /**
     * Valida e grava o [lancamento] aberto pelo relatório. Devolve o erro que impediu o pedido, ou `null`.
     *
     * @param eraPrevisto se o formulário abriu com ele previsto.
     * @param aoTerminar como em [EdicaoDeLancamentos.salvar].
     */
    fun salvar(
        lancamento: Lancamento,
        eraPrevisto: Boolean = false,
        aoTerminar: (FalhaNoPrevisto?) -> Boolean = { false },
    ): ErroLancamento? {
        val pronto = estado.value as? EstadoRelatorios.Pronto ?: return ErroLancamento.INDISPONIVEL
        val original = pronto.lancamentos.firstOrNull { it.id == lancamento.id } ?: return ErroLancamento.INDISPONIVEL
        val limpo = lancamento.copy(descricao = lancamento.descricao.trim())
        return edicao.salvar(pronto.hid, limpo, pronto.cadastros, original, eraPrevisto, aoTerminar)
    }

    /** Como [salvar], para a [compra]. O [manterEstorno] diz que o estorno não foi mexido. */
    fun salvarCompra(compra: Compra, manterEstorno: Boolean): ErroCompra? {
        val pronto = estado.value as? EstadoRelatorios.Pronto ?: return ErroCompra.INDISPONIVEL
        if (compra.id.isEmpty()) return ErroCompra.INDISPONIVEL
        return edicao.salvarCompra(pronto.hid, compra, pronto.cadastros, pronto.compras, manterEstorno)
    }

    /** Dá, troca ou tira o nome do lugar de um lançamento ou de uma compra do push. A recusa do servidor chega em [aviso]. */
    fun darNome(mudanca: MudancaDeNome) {
        val pronto = estado.value as? EstadoRelatorios.Pronto ?: return
        cadastros.darNome(pronto.hid, mudanca) { edicao.avisar(AvisoLancamentos.FalhaAoSalvar) }
    }

    /** Cadastra a [categoria] que falta no formulário. A recusa do servidor chega depois, em [aviso]. */
    fun cadastrarCategoria(categoria: Categoria): NovaCategoria {
        val pronto = estado.value as? EstadoRelatorios.Pronto ?: return NovaCategoria.Recusada(ErroCadastro.INDISPONIVEL)
        return cadastros.cadastrarCategoria(pronto.hid, categoria, pronto.cadastros) { edicao.avisar(AvisoLancamentos.FalhaAoCadastrar) }
    }

    fun apagar(lancamento: Lancamento) {
        val pronto = estado.value as? EstadoRelatorios.Pronto ?: return
        edicao.apagar(pronto.hid, lancamento)
    }

    fun apagarCompra(compra: Compra) {
        val pronto = estado.value as? EstadoRelatorios.Pronto ?: return
        edicao.apagarCompra(pronto.hid, compra)
    }

    fun desfazer() = edicao.desfazer()

    fun avisoVisto() = edicao.avisoVisto()

    private fun daConta(uid: String): Flow<EstadoRelatorios> = channelFlow {
        // Na volta à tela, o relatório lido continua à vista até o novo. O da outra conta não: ele é de outra casa.
        if (uidDoPronto != uid || estado.value !is EstadoRelatorios.Pronto) send(EstadoRelatorios.Carregando)
        val hid = casas.casaDe(uid)
        if (hid == null) {
            send(EstadoRelatorios.SemCasa)
            return@channelFlow
        }
        val contasDaCasa = cadastros.contas(hid)
        launch { geracao.manter(hid, contasDaCasa) }
        val doCadastro = combine(contasDaCasa, cadastros.cartoes(hid), cadastros.categorias(hid), cadastros.nomesDosLugares(hid)) {
                contas, cartoes, categorias, nomes ->
            Cadastros(contas = contas, cartoes = cartoes, categorias = categorias, nomes = nomes)
        }
        val lidos = combine(repositorio.todos(hid), compras.todas(hid), ancoras.todas(hid), doCadastro) { lancamentos, lista, a, c ->
            val dia = hoje()
            val faturas = ProjecaoDaFatura.projetar(Faturas.de(lista, c.cartoes, lancamentos, dia), lista, c.cartoes, dia)
            // A fatura ainda não gravada entra no saldo como prevista. A gravada já é um lançamento.
            val noSaldo = lancamentos + faturas.filter { it.gravada == null }.map { it.noFluxo }
            val sugestao = SugestaoDeCategoria.de(lancamentos.filter { it.categoria != null }, lista, c.categorias, c.nomes);
            { m: YearMonth ->
                val relatorio = Relatorio.de(lancamentos, faturas, c.categorias, c.contas, m, dia)
                EstadoRelatorios.Pronto(
                    hid = hid,
                    relatorio = relatorio,
                    fechamento = FechamentoDoMes.de(a, noSaldo, c.contas, faturas, m),
                    cadastros = c,
                    itens = ItensDoFechamento.de(a, noSaldo, c.contas, faturas, relatorio),
                    lancamentos = lancamentos,
                    compras = lista,
                    sugestao = sugestao,
                )
            }
        }
        combine(lidos, mes) { prontoEm, m -> prontoEm(m) }.collect {
            uidDoPronto = uid
            send(it)
        }
    }.catch { emit(EstadoRelatorios.Erro) }

    private companion object {
        /** Fora da tela por mais que isso, as listas param de ouvir o Firestore. */
        const val PARADA_MS = 5_000L
    }
}
