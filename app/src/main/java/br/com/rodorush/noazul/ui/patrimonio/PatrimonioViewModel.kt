package br.com.rodorush.noazul.ui.patrimonio

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.ORDEM_DOS_NOMES
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.cadastro.subcontasDepoisDaMae
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.fluxo.Patrimonio
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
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

sealed interface EstadoPatrimonio {
    data object Carregando : EstadoPatrimonio
    data object SemCasa : EstadoPatrimonio
    data object Erro : EstadoPatrimonio

    /**
     * O [patrimonio] de hoje da casa [hid], com as contas em ordem alfabética.
     *
     * @property nomes o nome de cada conta pelo id, como as telas o mostram.
     */
    data class Pronto(val hid: String, val patrimonio: Patrimonio, val nomes: Map<String, String>) : EstadoPatrimonio
}

/**
 * O patrimônio da casa de quem está logado, e a conferência das contas fora do fluxo de caixa.
 *
 * @param hoje o dia de hoje, trocado nos testes.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class PatrimonioViewModel(
    auth: AuthRepository,
    private val casas: CasaRepository,
    private val cadastros: CadastroRepository,
    private val lancamentos: LancamentoRepository,
    private val ancoras: AncoraRepository,
    private val hoje: () -> LocalDate = LocalDate::now,
) : ViewModel() {

    private val tentativas = MutableStateFlow(0)

    /** O dia de hoje. Quando ele vira com a tela aberta, tudo se lê de novo, como na volta a ela. */
    private val dia: StateFlow<LocalDate> = viewModelScope.diaDeHoje(PARADA_MS, hoje)

    val estado: StateFlow<EstadoPatrimonio> =
        combine(auth.usuario.map { it?.uid }.distinctUntilChanged(), tentativas, dia) { uid, _, _ -> uid }
            .flatMapLatest { uid -> if (uid == null) flowOf(EstadoPatrimonio.SemCasa) else daConta(uid) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(PARADA_MS), EstadoPatrimonio.Carregando)

    private val _falhaAoConferir = MutableStateFlow(false)

    /** Se o servidor recusou a última conferência, que já tinha saído da tela. */
    val falhaAoConferir: StateFlow<Boolean> = _falhaAoConferir.asStateFlow()

    /** A conta do último [EstadoPatrimonio.Pronto] emitido. */
    private var uidDoPronto: String? = null

    /** De onde saiu o último [EstadoPatrimonio.Pronto] emitido. */
    private var lidoDoPronto = Lido()

    /** Lê tudo de novo, depois de a casa não ser achada ou de a leitura falhar. */
    fun tentarDeNovo() {
        tentativas.value++
    }

    /**
     * Grava a âncora da [conta] fora do fluxo de caixa para o [saldo] dela no banco hoje, em centavos, com sinal.
     *
     * @return `false` se ela não está mais fora do fluxo, e nada é gravado: a do fluxo se confere lá. A recusa do
     * servidor chega depois, em [falhaAoConferir].
     */
    fun conferir(conta: String, saldo: Long): Boolean {
        val pronto = estado.value as? EstadoPatrimonio.Pronto ?: return false
        // Refeita agora: até a tela aberta conferir que o dia virou, a do estado ainda é a de ontem.
        val conferencia = lidoDoPronto.conferenciaDe(conta, hoje()) ?: return false
        ancoras.gravar(pronto.hid, listOf(conferencia.novaAncora(conta, saldo))) { _falhaAoConferir.value = true }
        return true
    }

    fun falhaVista() {
        _falhaAoConferir.value = false
    }

    private fun daConta(uid: String): Flow<EstadoPatrimonio> = flow {
        // Na volta à tela, o que já estava nela continua até a leitura nova chegar. A conta nova carrega.
        if (uidDoPronto != uid || estado.value !is EstadoPatrimonio.Pronto) emit(EstadoPatrimonio.Carregando)
        val hid = casas.casaDe(uid)
        if (hid == null) {
            emit(EstadoPatrimonio.SemCasa)
            return@flow
        }
        emitAll(
            lido(hid).map { lido ->
                uidDoPronto = uid
                lidoDoPronto = lido
                EstadoPatrimonio.Pronto(hid, lido.patrimonio(hoje()), nomesDasContas(lido.contas))
            },
        )
    }.catch { emit(EstadoPatrimonio.Erro) }

    private fun lido(hid: String): Flow<Lido> =
        combine(cadastros.contas(hid), ancoras.todas(hid)) { contas, daCasa ->
            subcontasDepoisDaMae(contas.sortedWith(compareBy(ORDEM_DOS_NOMES) { it.nome })) to daCasa
        }.flatMapLatest { (contas, daCasa) ->
            lancamentos.depoisDe(hid, Patrimonio.desde(daCasa, contas, hoje())).map { Lido(contas, daCasa, it) }
        }

    /** As contas da casa, com as âncoras e os lançamentos de que sai o saldo delas. */
    private class Lido(
        val contas: List<Conta> = emptyList(),
        private val ancoras: List<Ancora> = emptyList(),
        private val lancamentos: List<Lancamento> = emptyList(),
    ) {
        fun patrimonio(hoje: LocalDate) = Patrimonio.de(ancoras, lancamentos, contas, hoje)

        /** A conferência da conta do [id] em [hoje], ou `null` se ela não está fora do fluxo de caixa. */
        fun conferenciaDe(id: String, hoje: LocalDate): Conferencia? =
            contas.firstOrNull { it.id == id && !it.fluxoDeCaixa }?.let { Conferencia.daConta(it, ancoras, lancamentos, hoje) }
    }

    private companion object {
        /** Fora da tela por mais que isso, as listas param de ouvir o Firestore. */
        const val PARADA_MS = 5_000L
    }
}
