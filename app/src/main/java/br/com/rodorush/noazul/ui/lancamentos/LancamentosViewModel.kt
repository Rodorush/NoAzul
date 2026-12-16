package br.com.rodorush.noazul.ui.lancamentos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import java.time.LocalDate
import java.time.YearMonth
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

sealed interface EstadoLancamentos {
    data object Carregando : EstadoLancamentos
    data object SemCasa : EstadoLancamentos
    data object Erro : EstadoLancamentos

    /**
     * Os lançamentos do [mes] na casa [hid], em ordem de data, e as contas e categorias da casa,
     * arquivadas incluídas.
     */
    data class Pronto(
        val hid: String,
        val mes: YearMonth,
        val lancamentos: List<Lancamento>,
        val cadastros: Cadastros,
    ) : EstadoLancamentos
}

/** Aviso que chega depois de o formulário fechar. */
enum class AvisoLancamentos {
    FALHA_AO_SALVAR,
    FALHA_AO_APAGAR,

    /** O lançamento saiu, e o aviso oferece desfazer. */
    APAGADO,
}

/**
 * Lançamentos de um mês da casa de quem está logado. Começa no mês de hoje. As listas seguem a
 * conta: o ViewModel sobrevive à troca de conta, e a casa é da conta.
 *
 * @param hoje o dia de hoje, trocado nos testes.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class LancamentosViewModel(
    auth: AuthRepository,
    private val casas: CasaRepository,
    private val cadastros: CadastroRepository,
    private val repositorio: LancamentoRepository,
    hoje: () -> LocalDate = LocalDate::now,
) : ViewModel() {

    private val tentativas = MutableStateFlow(0)
    private val mes = MutableStateFlow(YearMonth.from(hoje()))

    val estado: StateFlow<EstadoLancamentos> =
        combine(auth.usuario.map { it?.uid }.distinctUntilChanged(), tentativas) { uid, _ -> uid }
            .flatMapLatest { uid -> if (uid == null) flowOf(EstadoLancamentos.SemCasa) else daConta(uid) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(PARADA_MS), EstadoLancamentos.Carregando)

    private val _aviso = MutableStateFlow<AvisoLancamentos?>(null)
    val aviso: StateFlow<AvisoLancamentos?> = _aviso.asStateFlow()

    /** O último lançamento apagado, que o [desfazer] devolve. */
    private var apagado: Pair<String, Lancamento>? = null

    /** Lê de novo a casa e os lançamentos, depois de a casa não ser achada ou de a leitura falhar. */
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
     * Valida e grava [lancamento], com a descrição sem espaço nas pontas. Do importado, grava só a
     * categoria.
     *
     * @return o erro que impediu a gravação, ou `null` se ela foi feita. A recusa do servidor chega
     * depois, em [aviso].
     */
    fun salvar(lancamento: Lancamento): ErroLancamento? {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return ErroLancamento.INDISPONIVEL
        val limpo = lancamento.copy(descricao = lancamento.descricao.trim())
        val original = pronto.lancamentos.firstOrNull { it.id == limpo.id && limpo.id.isNotEmpty() }
        if (limpo.id.isNotEmpty() && original == null) return ErroLancamento.INDISPONIVEL
        ValidacaoLancamento.validar(limpo, pronto.cadastros, original)?.let { return it }
        repositorio.salvar(pronto.hid, limpo) { _aviso.value = AvisoLancamentos.FALHA_AO_SALVAR }
        return null
    }

    /** Marca o previsto como realizado, sem mudar mais nada. */
    fun realizar(lancamento: Lancamento): ErroLancamento? = salvar(lancamento.copy(status = StatusLancamento.REALIZADO))

    /** Apaga o lançamento manual e avisa com a opção de desfazer. O importado não se apaga pelo app. */
    fun apagar(lancamento: Lancamento) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        if (lancamento.origem != Origem.MANUAL || lancamento.id.isEmpty()) return
        apagado = pronto.hid to lancamento
        // O aviso vem antes: a recusa do servidor chega depois e toma o lugar dele.
        _aviso.value = AvisoLancamentos.APAGADO
        repositorio.apagar(pronto.hid, lancamento.id) { _aviso.value = AvisoLancamentos.FALHA_AO_APAGAR }
    }

    /** Devolve o último lançamento apagado, com o mesmo id, na casa de onde ele saiu. */
    fun desfazer() {
        val (hid, lancamento) = apagado ?: return
        apagado = null
        repositorio.salvar(hid, lancamento) { _aviso.value = AvisoLancamentos.FALHA_AO_SALVAR }
    }

    fun avisoVisto() {
        _aviso.value = null
    }

    private fun daConta(uid: String): Flow<EstadoLancamentos> = flow {
        emit(EstadoLancamentos.Carregando)
        val hid = casas.casaDe(uid)
        if (hid == null) {
            emit(EstadoLancamentos.SemCasa)
            return@flow
        }
        val doMes = mes.flatMapLatest { m -> repositorio.doMes(hid, m).map { m to it } }
        emitAll(
            combine(cadastros.contas(hid), cadastros.categorias(hid), doMes) { contas, categorias, (m, lista) ->
                EstadoLancamentos.Pronto(hid, m, lista, Cadastros(contas = contas, categorias = categorias))
            },
        )
    }.catch { emit(EstadoLancamentos.Erro) }

    private companion object {
        /** Fora da tela por mais que isso, as listas param de ouvir o Firestore. */
        const val PARADA_MS = 5_000L
    }
}
