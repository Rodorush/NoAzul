package br.com.rodorush.noazul.ui.cadastros

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.cadastro.Cadastro
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.ErroCadastro
import br.com.rodorush.noazul.cadastro.Pessoa
import br.com.rodorush.noazul.cadastro.ValidacaoCadastro
import br.com.rodorush.noazul.cadastro.subcontasDepoisDaMae
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.ui.comum.diaDeHoje
import java.text.Collator
import java.time.LocalDate
import java.util.Locale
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

sealed interface EstadoCadastros {
    data object Carregando : EstadoCadastros
    data object SemCasa : EstadoCadastros
    data object Erro : EstadoCadastros

    /**
     * Os cadastros da casa [hid], cada lista em ordem alfabética.
     *
     * @property foraDoFluxo a conferência de cada conta fora do fluxo de caixa, pelo id dela: o saldo dessas contas só
     * aparece aqui. Fica vazia se a leitura dos saldos falhar, e os cadastros continuam.
     */
    data class Pronto(
        val hid: String,
        val cadastros: Cadastros,
        val foraDoFluxo: Map<String, Conferencia> = emptyMap(),
    ) : EstadoCadastros
}

/** Aviso que chega depois de o formulário fechar. */
enum class AvisoCadastros { FALHA_AO_SALVAR, FALHA_AO_CONFERIR }

/**
 * Cadastros da casa de quem está logado. As listas seguem a conta: o ViewModel sobrevive à troca
 * de conta, e a casa é da conta.
 *
 * @param hoje o dia de hoje, trocado nos testes.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class CadastrosViewModel(
    auth: AuthRepository,
    private val casas: CasaRepository,
    private val repositorio: CadastroRepository,
    private val lancamentos: LancamentoRepository,
    private val ancoras: AncoraRepository,
    private val hoje: () -> LocalDate = LocalDate::now,
) : ViewModel() {

    private val tentativas = MutableStateFlow(0)

    /** O dia de hoje. Quando ele vira com a tela aberta, tudo se lê de novo, como na volta a ela. */
    private val dia: StateFlow<LocalDate> = viewModelScope.diaDeHoje(PARADA_MS, hoje)

    val estado: StateFlow<EstadoCadastros> =
        combine(auth.usuario.map { it?.uid }.distinctUntilChanged(), tentativas, dia) { uid, _, _ -> uid }
            .flatMapLatest { uid -> if (uid == null) flowOf(EstadoCadastros.SemCasa) else daConta(uid) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(PARADA_MS), EstadoCadastros.Carregando)

    private val _aviso = MutableStateFlow<AvisoCadastros?>(null)
    val aviso: StateFlow<AvisoCadastros?> = _aviso.asStateFlow()

    /** A conta do último [EstadoCadastros.Pronto] emitido. */
    private var uidDoPronto: String? = null

    /** De onde saiu o `foraDoFluxo` do último [EstadoCadastros.Pronto] emitido. */
    private var foraDoPronto = ForaDoFluxo()

    /** Lê de novo a casa e os cadastros, depois de a casa não ser achada ou de a leitura falhar. */
    fun tentarDeNovo() {
        tentativas.value++
    }

    /**
     * Valida e grava [cadastro], com o nome sem espaço nas pontas. Arquivar é salvar a cópia com
     * `arquivada = true`.
     *
     * @return o erro que impediu a gravação, ou `null` se ela foi feita. A recusa do servidor chega
     * depois, em [aviso].
     */
    fun salvar(cadastro: Cadastro): ErroCadastro? {
        val pronto = estado.value as? EstadoCadastros.Pronto ?: return ErroCadastro.INDISPONIVEL
        val limpo = cadastro.comNomeLimpo()
        ValidacaoCadastro.validar(limpo, pronto.cadastros)?.let { return it }
        repositorio.salvar(pronto.hid, limpo) { _aviso.value = AvisoCadastros.FALHA_AO_SALVAR }
        return null
    }

    /**
     * Grava a âncora da [conta] fora do fluxo de caixa para o [saldo] dela no banco hoje, em centavos, com sinal.
     *
     * @return `false` se a conferência dela não foi lida, como a da conta que entrou no fluxo, e nada é gravado. A
     * recusa do servidor chega depois, em [aviso].
     */
    fun conferir(conta: String, saldo: Long): Boolean {
        val pronto = estado.value as? EstadoCadastros.Pronto ?: return false
        // Refeita agora: até a tela aberta conferir que o dia virou, a do estado ainda é a de ontem.
        val conferencia = foraDoPronto.conferencias(hoje())[conta] ?: return false
        ancoras.gravar(pronto.hid, listOf(conferencia.novaAncora(conta, saldo))) { _aviso.value = AvisoCadastros.FALHA_AO_CONFERIR }
        return true
    }

    fun avisoVisto() {
        _aviso.value = null
    }

    private fun daConta(uid: String): Flow<EstadoCadastros> = flow {
        // A volta à tela, depois de a lista parar de ouvir, recomeça daqui. Sem o carregando, o
        // formulário aberto não perde o que foi digitado. A conta nova carrega.
        if (uidDoPronto != uid || estado.value !is EstadoCadastros.Pronto) emit(EstadoCadastros.Carregando)
        val hid = casas.casaDe(uid)
        if (hid == null) {
            emit(EstadoCadastros.SemCasa)
            return@flow
        }
        emitAll(
            combine(
                repositorio.pessoas(hid),
                repositorio.contas(hid),
                repositorio.cartoes(hid),
                repositorio.categorias(hid),
                foraDoFluxo(hid),
            ) { pessoas, contas, cartoes, categorias, fora ->
                uidDoPronto = uid
                foraDoPronto = fora
                EstadoCadastros.Pronto(
                    hid,
                    Cadastros(
                        pessoas.sortedWith(compareBy(ordem) { it.nome }),
                        subcontasDepoisDaMae(contas.sortedWith(compareBy(ordem) { it.nome })),
                        cartoes.sortedWith(compareBy(ordem) { it.nome }),
                        categorias.sortedWith(compareBy(ordem) { it.nome }),
                    ),
                    fora.conferencias(hoje()),
                )
            },
        )
    }.catch { emit(EstadoCadastros.Erro) }

    /** O que a conferência das contas fora do fluxo de caixa da casa [hid] lê. O repositório registra a falha, e fica vazio. */
    private fun foraDoFluxo(hid: String): Flow<ForaDoFluxo> =
        combine(ancoras.todas(hid), repositorio.contas(hid)) { a, contas -> a to contas.filter { !it.fluxoDeCaixa } }
            .flatMapLatest { (daCasa, fora) ->
                if (fora.isEmpty()) return@flatMapLatest flowOf(ForaDoFluxo())
                lancamentos.depoisDe(hid, Conferencia.desdeForaDoFluxo(daCasa, fora, hoje())).map { ForaDoFluxo(fora, daCasa, it) }
            }
            .catch { emit(ForaDoFluxo()) }

    /** As [contas] fora do fluxo de caixa, com as âncoras e os lançamentos de que sai o saldo delas. */
    private class ForaDoFluxo(
        private val contas: List<Conta> = emptyList(),
        private val ancoras: List<Ancora> = emptyList(),
        private val lancamentos: List<Lancamento> = emptyList(),
    ) {
        /** A conferência de cada conta no dia [hoje], pelo id dela. */
        fun conferencias(hoje: LocalDate): Map<String, Conferencia> =
            contas.associate { it.id to Conferencia.daConta(it, ancoras, lancamentos, hoje) }
    }

    private fun Cadastro.comNomeLimpo(): Cadastro {
        val nome = nome.trim()
        return when (this) {
            is Pessoa -> copy(nome = nome, nomeCompleto = nomeCompleto?.trim()?.ifEmpty { null })
            is Conta -> copy(nome = nome)
            is Cartao -> copy(nome = nome)
            is Categoria -> copy(nome = nome)
        }
    }

    private companion object {
        /** Fora da tela por mais que isso, as listas param de ouvir o Firestore. */
        const val PARADA_MS = 5_000L

        /** Ordem alfabética do português, com "Água" antes de "Banco" e sem separar maiúscula. */
        val ordem: Collator = Collator.getInstance(Locale.forLanguageTag("pt-BR")).apply {
            strength = Collator.SECONDARY
        }
    }
}
