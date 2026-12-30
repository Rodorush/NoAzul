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
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.ValidacaoCompra
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.ui.comum.diaDeHoje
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
     */
    data class Pronto(val hid: String, val pendentes: List<Pendente>, val cadastros: Cadastros) : EstadoCaixaDeEntrada
}

/** Aviso que chega depois de uma ação na caixa de entrada. */
sealed interface AvisoCaixaDeEntrada {
    /** O servidor recusou o lançamento, o descarte, o desfazer ou a nova leitura, e a captura volta como estava. */
    data object FalhaAoSalvar : AvisoCaixaDeEntrada

    /** O servidor recusou a categoria cadastrada pelo formulário do lançamento. */
    data object FalhaAoCadastrar : AvisoCaixaDeEntrada

    /** A [captura] foi descartada, e o aviso oferece desfazer. */
    data class Descartada(val captura: Pendente) : AvisoCaixaDeEntrada
}

/**
 * A caixa de entrada da casa de quem está logado: as capturas que a Cloud Function não conseguiu
 * lançar, para o casal lançar à mão, descartar ou, depois de cadastrar o que faltava, mandar ler de
 * novo. As listas seguem a conta: o ViewModel sobrevive à troca de conta, e a casa é da conta.
 *
 * @param hoje o dia de hoje, trocado nos testes.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class CaixaDeEntradaViewModel(
    auth: AuthRepository,
    private val casas: CasaRepository,
    private val cadastros: CadastroRepository,
    private val repositorio: CaixaDeEntradaRepository,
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
        ValidacaoLancamento.validar(limpo, pronto.cadastros, null, hoje())?.let { return it }
        repositorio.lancar(pronto.hid, captura, limpo) { _aviso.value = AvisoCaixaDeEntrada.FalhaAoSalvar }
        return null
    }

    /** Como [lancar], para a compra no cartão, que vai para a fatura dele. */
    fun lancarCompra(captura: Pendente, compra: Compra): ErroCompra? {
        val pronto = prontoCom(captura) ?: return ErroCompra.INDISPONIVEL
        val limpa = compra.copy(id = captura.idDoLancamento, descricao = compra.descricao.trim(), origem = Origem.MANUAL)
        ValidacaoCompra.validar(limpa, pronto.cadastros, null)?.let { return it }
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
        emitAll(
            combine(
                repositorio.pendentes(hid),
                cadastros.contas(hid),
                cadastros.cartoes(hid),
                cadastros.categorias(hid),
            ) { pendentes, contas, cartoes, categorias ->
                uidDoPronto = uid
                EstadoCaixaDeEntrada.Pronto(
                    hid = hid,
                    pendentes = pendentes,
                    cadastros = Cadastros(contas = contas, cartoes = cartoes, categorias = categorias),
                )
            },
        )
    }.catch { emit(EstadoCaixaDeEntrada.Erro) }

    private companion object {
        /** Fora da tela por mais que isso, as listas param de ouvir o Firestore. */
        const val PARADA_MS = 5_000L
    }
}
