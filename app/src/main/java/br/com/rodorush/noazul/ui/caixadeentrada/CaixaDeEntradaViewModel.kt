package br.com.rodorush.noazul.ui.caixadeentrada

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.ErroCadastro
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.cadastro.cadastrarCategoria
import br.com.rodorush.noazul.caixadeentrada.CaixaDeEntradaRepository
import br.com.rodorush.noazul.caixadeentrada.Pendente
import br.com.rodorush.noazul.caixadeentrada.StatusPendente
import br.com.rodorush.noazul.caixadeentrada.receitasSemCategoria
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.CompraRepository
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.OndeCaiu
import br.com.rodorush.noazul.fatura.ValidacaoCompra
import br.com.rodorush.noazul.fatura.ondeCaiu
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.SugestaoDeCategoria
import br.com.rodorush.noazul.ui.comum.diaDeHoje
import br.com.rodorush.noazul.ui.lancamentos.AvisoLancamentos
import br.com.rodorush.noazul.ui.lancamentos.EdicaoDeLancamentos
import java.time.LocalDate
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

sealed interface EstadoCaixaDeEntrada {
    data object Carregando : EstadoCaixaDeEntrada
    data object SemCasa : EstadoCaixaDeEntrada
    data object Erro : EstadoCaixaDeEntrada

    /**
     * As capturas pendentes da casa [hid], a mais nova primeiro, com as contas, os cartões e as
     * categorias da casa, arquivados incluídos, para o formulário do lançamento.
     *
     * @property receitas as que ainda não têm categoria ([receitasSemCategoria]). Elas já estão lançadas.
     * @property sugestao a categoria que o histórico da casa sugere para cada lugar. Só vale nas [receitas]: a captura
     * abre o formulário com o título do aviso, e não com o nome do lugar.
     */
    data class Pronto(
        val hid: String,
        val pendentes: List<Pendente>,
        val cadastros: Cadastros,
        val receitas: List<Lancamento> = emptyList(),
        val sugestao: SugestaoDeCategoria = SugestaoDeCategoria(),
    ) : EstadoCaixaDeEntrada
}

/** Aviso que chega depois de uma ação na caixa de entrada. */
sealed interface AvisoCaixaDeEntrada {
    /** O servidor recusou o lançamento, o descarte, o desfazer ou a nova leitura, e a captura volta como estava. */
    data object FalhaAoSalvar : AvisoCaixaDeEntrada

    /** O servidor recusou a categoria cadastrada pelo formulário do lançamento. */
    data object FalhaAoCadastrar : AvisoCaixaDeEntrada

    /** A [captura] foi descartada, e o aviso oferece desfazer. */
    data class Descartada(val captura: Pendente) : AvisoCaixaDeEntrada

    /** A compra lançada não está na fatura aberta, e sim em [ondeCaiu]. */
    data class CompraEmOutraFatura(val ondeCaiu: OndeCaiu) : AvisoCaixaDeEntrada
}

/**
 * A caixa de entrada da casa de quem está logado: as capturas que a Cloud Function não conseguiu
 * lançar, para o casal lançar à mão, descartar ou, depois de cadastrar o que faltava, mandar ler de
 * novo. Com elas, as receitas que ainda não têm categoria, que saem daqui quando ganham uma. As listas seguem a conta: o
 * ViewModel sobrevive à troca de conta, e a casa é da conta.
 *
 * Lê todos os lançamentos da casa, como os relatórios, e só enquanto a tela está à vista: deles saem as receitas e a
 * sugestão para elas.
 *
 * @param hoje o dia de hoje, trocado nos testes.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class CaixaDeEntradaViewModel(
    auth: AuthRepository,
    private val casas: CasaRepository,
    private val cadastros: CadastroRepository,
    private val repositorio: CaixaDeEntradaRepository,
    private val lancamentos: LancamentoRepository,
    private val compras: CompraRepository,
    private val hoje: () -> LocalDate = LocalDate::now,
) : ViewModel() {

    private val tentativas = MutableStateFlow(0)

    /** O dia de hoje. Quando ele vira com a tela aberta, tudo se lê de novo, como na volta a ela. */
    val dia: StateFlow<LocalDate> = viewModelScope.diaDeHoje(PARADA_MS, hoje)

    val estado: StateFlow<EstadoCaixaDeEntrada> =
        combine(auth.usuario.map { it?.uid }.distinctUntilChanged(), tentativas, dia) { uid, _, _ -> uid }
            .flatMapLatest { uid -> if (uid == null) flowOf(EstadoCaixaDeEntrada.SemCasa) else daConta(uid) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(PARADA_MS), EstadoCaixaDeEntrada.Carregando)

    private val _aviso = MutableStateFlow<AvisoCaixaDeEntrada?>(null)
    val aviso: StateFlow<AvisoCaixaDeEntrada?> = _aviso.asStateFlow()

    private val edicao = EdicaoDeLancamentos(lancamentos, compras, hoje)

    /** O que falhou ao gravar ou apagar uma receita, ou a apagada, com o desfazer. O das capturas é o [aviso]. */
    val avisoDaReceita: StateFlow<AvisoLancamentos?> = edicao.aviso

    /** A conta do último [EstadoCaixaDeEntrada.Pronto] emitido. */
    private var uidDoPronto: String? = null

    /** Devolve a última captura descartada à caixa, na casa de onde saiu. */
    private var desfazerDescarte: (() -> Unit)? = null

    /** Lê de novo a casa e as capturas, depois de a casa não ser achada ou de a leitura falhar. */
    fun tentarDeNovo() {
        tentativas.value++
    }

    /**
     * Valida e grava [lancamento], manual e com a descrição sem espaço nas pontas, com o id
     * `cap-{captura}`, e tira a [captura] da caixa no mesmo lote.
     *
     * @return o erro que impediu a gravação, ou `null` se ela foi feita. A recusa do servidor chega
     * depois, em [aviso].
     */
    fun lancar(captura: Pendente, lancamento: Lancamento): ErroLancamento? {
        val pronto = prontoCom(captura) ?: return ErroLancamento.INDISPONIVEL
        val limpo = lancamento.copy(id = captura.idDoLancamento, descricao = lancamento.descricao.trim(), origem = Origem.MANUAL)
        ValidacaoLancamento.validar(limpo, pronto.cadastros, null, captura.hojeNoFormulario(hoje()))?.let { return it }
        repositorio.lancar(pronto.hid, captura, limpo) { _aviso.value = AvisoCaixaDeEntrada.FalhaAoSalvar }
        return null
    }

    /** Como [lancar], para a compra no cartão. Se ela não está na fatura aberta, o [aviso] diz em qual caiu. */
    fun lancarCompra(captura: Pendente, compra: Compra): ErroCompra? {
        val pronto = prontoCom(captura) ?: return ErroCompra.INDISPONIVEL
        val limpa = compra.copy(id = captura.idDoLancamento, descricao = compra.descricao.trim(), origem = Origem.MANUAL)
        val dia = captura.hojeNoFormulario(hoje())
        ValidacaoCompra.validar(limpa, pronto.cadastros, null, dia)?.let { return it }
        ondeCaiu(limpa, null, pronto.cadastros.cartoes, dia)?.let { _aviso.value = AvisoCaixaDeEntrada.CompraEmOutraFatura(it) }
        repositorio.lancarCompra(pronto.hid, captura, limpa) { _aviso.value = AvisoCaixaDeEntrada.FalhaAoSalvar }
        return null
    }

    /** Cadastra a [categoria] que falta no formulário. A recusa do servidor chega depois, em [aviso]. */
    fun cadastrarCategoria(categoria: Categoria): NovaCategoria {
        val pronto = estado.value as? EstadoCaixaDeEntrada.Pronto ?: return NovaCategoria.Recusada(ErroCadastro.INDISPONIVEL)
        return cadastros.cadastrarCategoria(pronto.hid, categoria, pronto.cadastros) { _aviso.value = AvisoCaixaDeEntrada.FalhaAoCadastrar }
    }

    /** Descarta a [captura] e avisa com a opção de desfazer, que a devolve como estava. */
    fun descartar(captura: Pendente) {
        val pronto = prontoCom(captura) ?: return
        val hid = pronto.hid
        desfazerDescarte = { repositorio.devolver(hid, captura) { _aviso.value = AvisoCaixaDeEntrada.FalhaAoSalvar } }
        // O aviso vem antes: a recusa do servidor chega depois e toma o lugar dele.
        _aviso.value = AvisoCaixaDeEntrada.Descartada(captura)
        repositorio.descartar(hid, captura) { _aviso.value = AvisoCaixaDeEntrada.FalhaAoSalvar }
    }

    /**
     * Manda a Cloud Function ler de novo a [captura] semCadastro, depois de o casal cadastrar a conta ou o
     * cartão que faltava ou lançar a compra do estorno. A que o parser não entendeu não muda: a leitura nova daria o mesmo resultado.
     */
    fun lerDeNovo(captura: Pendente) {
        val pronto = prontoCom(captura) ?: return
        if (captura.status != StatusPendente.SEM_CADASTRO) return
        repositorio.lerDeNovo(pronto.hid, captura.id) { _aviso.value = AvisoCaixaDeEntrada.FalhaAoSalvar }
    }

    /** Devolve a última captura descartada à caixa, como ela estava. */
    fun desfazer() {
        val acao = desfazerDescarte ?: return
        desfazerDescarte = null
        acao()
    }

    fun avisoVisto() {
        _aviso.value = null
    }

    /**
     * Valida e grava a [receita] aberta no formulário, com a descrição sem espaço nas pontas. Com uma categoria, ela sai
     * da caixa.
     *
     * @return o erro que impediu a gravação, ou `null` se ela foi feita. A recusa do servidor chega depois, em
     * [avisoDaReceita].
     */
    fun salvarReceita(receita: Lancamento): ErroLancamento? {
        val pronto = estado.value as? EstadoCaixaDeEntrada.Pronto ?: return ErroLancamento.INDISPONIVEL
        val original = pronto.receitas.firstOrNull { it.id == receita.id } ?: return ErroLancamento.INDISPONIVEL
        return edicao.salvar(pronto.hid, receita.copy(descricao = receita.descricao.trim()), pronto.cadastros, original)
    }

    /** Grava na [receita] a categoria que o app sugere para ela. Sem sugestão, nada muda. */
    fun aceitarSugestao(receita: Lancamento) {
        val categoria = (estado.value as? EstadoCaixaDeEntrada.Pronto)?.sugestao?.para(receita) ?: return
        salvarReceita(receita.copy(categoria = categoria))
    }

    /** Apaga a [receita] e avisa com a opção de desfazer, em [avisoDaReceita]. */
    fun apagarReceita(receita: Lancamento) {
        val pronto = estado.value as? EstadoCaixaDeEntrada.Pronto ?: return
        edicao.apagar(pronto.hid, receita)
    }

    /** Dá, troca ou tira o nome do lugar de uma receita do push. A recusa do servidor chega em [avisoDaReceita]. */
    fun darNome(mudanca: MudancaDeNome) {
        val pronto = estado.value as? EstadoCaixaDeEntrada.Pronto ?: return
        cadastros.darNome(pronto.hid, mudanca) { edicao.avisar(AvisoLancamentos.FalhaAoSalvar) }
    }

    /** Devolve a última receita apagada, com o mesmo id. */
    fun desfazerReceita() = edicao.desfazer()

    fun avisoDaReceitaVisto() = edicao.avisoVisto()

    /** O estado pronto, se a [captura] ainda está na caixa. A que saiu dela não se lança nem se descarta. */
    private fun prontoCom(captura: Pendente): EstadoCaixaDeEntrada.Pronto? =
        (estado.value as? EstadoCaixaDeEntrada.Pronto)?.takeIf { p -> p.pendentes.any { it.id == captura.id } }

    private fun daConta(uid: String): Flow<EstadoCaixaDeEntrada> = flow {
        // A volta à tela, depois de a lista parar de ouvir, recomeça daqui. Sem o carregando, o
        // formulário aberto não perde o que foi digitado. A conta nova carrega.
        if (uidDoPronto != uid || estado.value !is EstadoCaixaDeEntrada.Pronto) emit(EstadoCaixaDeEntrada.Carregando)
        val hid = casas.casaDe(uid)
        if (hid == null) {
            emit(EstadoCaixaDeEntrada.SemCasa)
            return@flow
        }
        val doCadastro = combine(cadastros.contas(hid), cadastros.cartoes(hid), cadastros.categorias(hid), cadastros.nomesDosLugares(hid)) {
                contas, cartoes, categorias, nomes ->
            Cadastros(contas = contas, cartoes = cartoes, categorias = categorias, nomes = nomes)
        }
        // O repositório registra a falha. As compras só ensinam a sugestão: sem elas, a caixa continua.
        val doCartao = compras.todas(hid).catch { emit(emptyList()) }
        emitAll(
            combine(repositorio.pendentes(hid), lancamentos.todos(hid), doCartao, doCadastro) { pendentes, lista, naFatura, c ->
                uidDoPronto = uid
                EstadoCaixaDeEntrada.Pronto(
                    hid = hid,
                    pendentes = pendentes,
                    cadastros = c,
                    receitas = receitasSemCategoria(lista, c.contas),
                    sugestao = SugestaoDeCategoria.de(lista.filter { it.categoria != null }, naFatura, c.categorias, c.nomes),
                )
            },
        )
    }.catch { emit(EstadoCaixaDeEntrada.Erro) }

    private companion object {
        /** Fora da tela por mais que isso, as listas param de ouvir o Firestore. */
        const val PARADA_MS = 5_000L
    }
}
