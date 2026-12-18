package br.com.rodorush.noazul.ui.lancamentos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.fluxo.FluxoDoMes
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
     * Os lançamentos do [mes] na casa [hid], em ordem de data, as contas e categorias da casa,
     * arquivadas incluídas, a conferência do saldo de hoje e o fluxo de caixa do [mes].
     *
     * @property fluxo o fluxo de caixa do [mes], no total ou na conta escolhida. A conta que saiu
     * do fluxo de caixa ou foi arquivada volta ao total.
     */
    data class Pronto(
        val hid: String,
        val mes: YearMonth,
        val lancamentos: List<Lancamento>,
        val cadastros: Cadastros,
        val conferencia: Conferencia,
        val fluxo: FluxoDoMes,
    ) : EstadoLancamentos
}

/** Aviso que chega depois de o formulário fechar. */
sealed interface AvisoLancamentos {
    data object FalhaAoSalvar : AvisoLancamentos
    data object FalhaAoApagar : AvisoLancamentos
    data object FalhaAoConferir : AvisoLancamentos

    /**
     * O [lancamento] saiu, e o aviso oferece desfazer. Cada lançamento apagado é um aviso novo, e
     * o desfazer vale para o último.
     */
    data class Apagado(val lancamento: Lancamento) : AvisoLancamentos

    /** O ✓ não marcou o lançamento como realizado, pelo [erro]. */
    data class NaoRealizado(val erro: ErroLancamento) : AvisoLancamentos
}

/**
 * O fluxo de caixa de um mês da casa de quem está logado, com os lançamentos e a conferência do
 * saldo. Começa no mês de hoje, no total das contas do fluxo de caixa. As listas seguem a conta de
 * quem está logado: o ViewModel sobrevive à troca de conta, e a casa é da conta.
 *
 * @param hoje o dia de hoje, trocado nos testes.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class LancamentosViewModel(
    auth: AuthRepository,
    private val casas: CasaRepository,
    private val cadastros: CadastroRepository,
    private val repositorio: LancamentoRepository,
    private val ancoras: AncoraRepository,
    private val hoje: () -> LocalDate = LocalDate::now,
) : ViewModel() {

    private val tentativas = MutableStateFlow(0)
    private val mes = MutableStateFlow(YearMonth.from(hoje()))

    /** O id da conta escolhida no fluxo de caixa, ou `null` para o total. */
    private val contaEscolhida = MutableStateFlow<String?>(null)

    val estado: StateFlow<EstadoLancamentos> =
        combine(auth.usuario.map { it?.uid }.distinctUntilChanged(), tentativas) { uid, _ -> uid }
            .flatMapLatest { uid -> if (uid == null) flowOf(EstadoLancamentos.SemCasa) else daConta(uid) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(PARADA_MS), EstadoLancamentos.Carregando)

    private val _aviso = MutableStateFlow<AvisoLancamentos?>(null)
    val aviso: StateFlow<AvisoLancamentos?> = _aviso.asStateFlow()

    /** O último lançamento apagado, que o [desfazer] devolve, com a casa de onde saiu. */
    private var apagado: Pair<String, Lancamento>? = null

    /** A conta do último [EstadoLancamentos.Pronto] emitido. */
    private var uidDoPronto: String? = null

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

    /** Mostra o fluxo de caixa só da conta [id], ou o total, com `null`. */
    fun escolherConta(id: String?) {
        contaEscolhida.value = id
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
        ValidacaoLancamento.validar(limpo, pronto.cadastros, original, hoje())?.let { return it }
        repositorio.salvar(pronto.hid, limpo) { _aviso.value = AvisoLancamentos.FalhaAoSalvar }
        return null
    }

    /**
     * Marca o previsto como realizado. O de data futura foi pago adiantado e passa para hoje, porque
     * o realizado é o que já está no banco. O atrasado mantém a data: o caso comum é marcar depois o
     * que foi pago no dia. Sem formulário aberto, o erro que impede a gravação chega também em
     * [aviso].
     */
    fun realizar(lancamento: Lancamento): ErroLancamento? =
        salvar(lancamento.copy(status = StatusLancamento.REALIZADO, data = minOf(lancamento.data, hoje())))?.also {
            _aviso.value = AvisoLancamentos.NaoRealizado(it)
        }

    /** Apaga o lançamento manual e avisa com a opção de desfazer. O importado não se apaga pelo app. */
    fun apagar(lancamento: Lancamento) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        if (lancamento.origem != Origem.MANUAL || lancamento.id.isEmpty()) return
        apagado = pronto.hid to lancamento
        // O aviso vem antes: a recusa do servidor chega depois e toma o lugar dele.
        _aviso.value = AvisoLancamentos.Apagado(lancamento)
        repositorio.apagar(pronto.hid, lancamento.id) { _aviso.value = AvisoLancamentos.FalhaAoApagar }
    }

    /** Devolve o último lançamento apagado, com o mesmo id, na casa de onde ele saiu. */
    fun desfazer() {
        val (hid, lancamento) = apagado ?: return
        apagado = null
        repositorio.salvar(hid, lancamento) { _aviso.value = AvisoLancamentos.FalhaAoSalvar }
    }

    /**
     * Grava as âncoras da conferência de hoje para os [saldos] no banco, um por conta.
     *
     * @param saldos o saldo de cada conta da conferência, pelo id, em centavos, com sinal.
     * @return `false` se a casa ainda não foi lida ou se falta o saldo de alguma conta, e nada é
     * gravado. A recusa do servidor chega depois, em [aviso].
     */
    fun conferir(saldos: Map<String, Long>): Boolean {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return false
        val conferencia = pronto.conferencia
        if (conferencia.contas.any { it.conta.id !in saldos }) return false
        ancoras.gravar(pronto.hid, conferencia.novasAncoras(saldos)) {
            _aviso.value = AvisoLancamentos.FalhaAoConferir
        }
        return true
    }

    fun avisoVisto() {
        _aviso.value = null
    }

    private fun daConta(uid: String): Flow<EstadoLancamentos> = flow {
        // A volta à tela, depois de a lista parar de ouvir, recomeça daqui. Sem o carregando, a
        // lista não pisca e o formulário aberto não perde o que foi digitado. A conta nova carrega.
        if (uidDoPronto != uid || estado.value !is EstadoLancamentos.Pronto) emit(EstadoLancamentos.Carregando)
        val hid = casas.casaDe(uid)
        if (hid == null) {
            emit(EstadoLancamentos.SemCasa)
            return@flow
        }
        val doMes = mes.flatMapLatest { m -> repositorio.doMes(hid, m).map { m to it } }
        val contasDaCasa = cadastros.contas(hid)
        val ancorasDaCasa = ancoras.todas(hid)
        // A conferência lê os lançamentos depois da âncora vigente mais antiga, e os de hoje mesmo
        // com a âncora no futuro. O fluxo de um mês passado pode partir de uma âncora mais antiga.
        val depois = combine(ancorasDaCasa, contasDaCasa, mes) { a, c, m ->
            val daConferencia = Conferencia.desde(a, c, hoje())
            FluxoDoMes.desde(a, c, m)?.let { minOf(it, daConferencia) } ?: daConferencia
        }
            .distinctUntilChanged()
            .flatMapLatest { desde -> repositorio.depoisDe(hid, desde) }
        // O saldo do mês precisa também do previsto atrasado, de antes da âncora mais antiga.
        val lidas = combine(ancorasDaCasa, depois, repositorio.previstos(hid)) { a, d, p -> Lidas(a, d, p) }
        emitAll(
            combine(contasDaCasa, cadastros.categorias(hid), doMes, lidas, contaEscolhida) {
                    contas, categorias, (m, lista), l, escolhida ->
                uidDoPronto = uid
                val ativas = contas.filter { it.fluxoDeCaixa && !it.arquivada }.map { it.id }
                // O mês primeiro: a versão dele de um lançamento é a que a lista mostra.
                val todos = (lista + l.posteriores + l.previstos).distinctBy { it.id }
                EstadoLancamentos.Pronto(
                    hid = hid,
                    mes = m,
                    lancamentos = lista,
                    cadastros = Cadastros(contas = contas, categorias = categorias),
                    conferencia = Conferencia.de(l.ancoras, l.posteriores, contas, hoje()),
                    fluxo = FluxoDoMes.de(l.ancoras, todos, contas, m, escolhida?.takeIf { it in ativas }),
                )
            },
        )
    }.catch { emit(EstadoLancamentos.Erro) }

    /** O que a conferência e o saldo do mês leem além do mês: as âncoras e os lançamentos que movem o saldo. */
    private data class Lidas(
        val ancoras: List<Ancora>,
        val posteriores: List<Lancamento>,
        val previstos: List<Lancamento>,
    )

    private companion object {
        /** Fora da tela por mais que isso, as listas param de ouvir o Firestore. */
        const val PARADA_MS = 5_000L
    }
}
