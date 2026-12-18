package br.com.rodorush.noazul.ui.recorrencias

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.recorrencia.ErroRecorrencia
import br.com.rodorush.noazul.recorrencia.FalhaAoSalvar
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.RecorrenciaRepository
import br.com.rodorush.noazul.recorrencia.ValidacaoRecorrencia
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

sealed interface EstadoRecorrencias {
    data object Carregando : EstadoRecorrencias
    data object SemCasa : EstadoRecorrencias
    data object Erro : EstadoRecorrencias

    /**
     * As recorrências da casa [hid], em ordem alfabética, com as contas e categorias da casa,
     * arquivadas incluídas.
     */
    data class Pronto(val hid: String, val recorrencias: List<Recorrencia>, val cadastros: Cadastros) : EstadoRecorrencias
}

/** Aviso que chega depois de o formulário fechar: nada foi gravado. */
enum class AvisoRecorrencias { FALHA_AO_SALVAR, SEM_CONEXAO }

/**
 * As recorrências da casa de quem está logado. Salvar leva junto o previsto já gerado que ninguém
 * mexeu ([Recorrencias.aoSalvar]), e por isso precisa de rede. O previsto novo nasce no fluxo de caixa.
 * As listas seguem a conta: o ViewModel sobrevive à troca de conta, e a casa é da conta.
 *
 * @param hoje o dia de hoje, trocado nos testes.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class RecorrenciasViewModel(
    auth: AuthRepository,
    private val casas: CasaRepository,
    private val cadastros: CadastroRepository,
    private val repositorio: RecorrenciaRepository,
    private val hoje: () -> LocalDate = LocalDate::now,
) : ViewModel() {

    private val tentativas = MutableStateFlow(0)

    val estado: StateFlow<EstadoRecorrencias> =
        combine(auth.usuario.map { it?.uid }.distinctUntilChanged(), tentativas) { uid, _ -> uid }
            .flatMapLatest { uid -> if (uid == null) flowOf(EstadoRecorrencias.SemCasa) else daConta(uid) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(PARADA_MS), EstadoRecorrencias.Carregando)

    private val _aviso = MutableStateFlow<AvisoRecorrencias?>(null)
    val aviso: StateFlow<AvisoRecorrencias?> = _aviso.asStateFlow()

    /** A conta do último [EstadoRecorrencias.Pronto] emitido. */
    private var uidDoPronto: String? = null

    /** Lê de novo a casa e as recorrências, depois de a casa não ser achada ou de a leitura falhar. */
    fun tentarDeNovo() {
        tentativas.value++
    }

    /**
     * Valida e grava [recorrencia], com a descrição sem espaço nas pontas, e o previsto já gerado que
     * segue a mudança. Arquivar e reativar é salvar a cópia com a troca de `arquivada`.
     *
     * @return o erro que impediu a gravação, ou `null` se ela foi pedida. A falta de rede e a recusa do
     * servidor chegam depois, em [aviso].
     */
    fun salvar(recorrencia: Recorrencia): ErroRecorrencia? {
        val pronto = estado.value as? EstadoRecorrencias.Pronto ?: return ErroRecorrencia.INDISPONIVEL
        val limpa = recorrencia.copy(descricao = recorrencia.descricao.trim())
        val original = pronto.recorrencias.firstOrNull { it.id == limpa.id && limpa.id.isNotEmpty() }
        if (limpa.id.isNotEmpty() && original == null) return ErroRecorrencia.INDISPONIVEL
        ValidacaoRecorrencia.validar(limpa, pronto.cadastros, original)?.let { return it }
        repositorio.salvar(pronto.hid, limpa, hoje()) { falha ->
            _aviso.value = when (falha) {
                FalhaAoSalvar.SEM_CONEXAO -> AvisoRecorrencias.SEM_CONEXAO
                FalhaAoSalvar.RECUSADA -> AvisoRecorrencias.FALHA_AO_SALVAR
            }
        }
        return null
    }

    fun avisoVisto() {
        _aviso.value = null
    }

    private fun daConta(uid: String): Flow<EstadoRecorrencias> = flow {
        // A volta à tela, depois de a lista parar de ouvir, recomeça daqui. Sem o carregando, o
        // formulário aberto não perde o que foi digitado. A conta nova carrega.
        if (uidDoPronto != uid || estado.value !is EstadoRecorrencias.Pronto) emit(EstadoRecorrencias.Carregando)
        val hid = casas.casaDe(uid)
        if (hid == null) {
            emit(EstadoRecorrencias.SemCasa)
            return@flow
        }
        emitAll(
            combine(repositorio.todas(hid), cadastros.contas(hid), cadastros.categorias(hid)) { recorrencias, contas, categorias ->
                uidDoPronto = uid
                EstadoRecorrencias.Pronto(
                    hid = hid,
                    recorrencias = recorrencias.sortedWith(compareBy(ordem) { it.descricao }),
                    cadastros = Cadastros(contas = contas, categorias = categorias),
                )
            },
        )
    }.catch { emit(EstadoRecorrencias.Erro) }

    private companion object {
        /** Fora da tela por mais que isso, as listas param de ouvir o Firestore. */
        const val PARADA_MS = 5_000L

        /** Ordem alfabética do português, com "Água" antes de "Banco" e sem separar maiúscula. */
        val ordem: Collator = Collator.getInstance(Locale.forLanguageTag("pt-BR")).apply {
            strength = Collator.SECONDARY
        }
    }
}
