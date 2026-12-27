package br.com.rodorush.noazul.ui.lancamentos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.caixadeentrada.CaixaDeEntradaRepository
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.CompraRepository
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fatura.ProjecaoDaFatura
import br.com.rodorush.noazul.fatura.ValidacaoCompra
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import br.com.rodorush.noazul.fluxo.MenoresSaldos
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.RecorrenciaRepository
import br.com.rodorush.noazul.recorrencia.Recorrencias
import br.com.rodorush.noazul.sugestao.LugaresConhecidos
import br.com.rodorush.noazul.sugestao.SugestaoDeCategoria
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

sealed interface EstadoLancamentos {
    data object Carregando : EstadoLancamentos
    data object SemCasa : EstadoLancamentos
    data object Erro : EstadoLancamentos

    /**
     * Os lançamentos do [mes] na casa [hid], em ordem de data, as contas, cartões e categorias da casa,
     * arquivados incluídos, a conferência do saldo de hoje e o fluxo de caixa do [mes].
     *
     * @property fluxo o fluxo de caixa do [mes], no total ou na conta escolhida, com as faturas dos
     * cartões. A conta que saiu do fluxo de caixa ou foi arquivada volta ao total.
     * @property compras as compras no cartão da casa, de qualquer data.
     * @property faturas as faturas dos cartões, de qualquer mês, que nascem das [compras], com a projeção na
     * que está aberta hoje e nas próximas.
     * @property pendentes quantos avisos do push esperam na caixa de entrada. Fica em 0 se a leitura da
     * caixa falhar, e o fluxo de caixa continua.
     * @property sugestao a categoria que o histórico da casa sugere para cada lugar. Fica só com o que as
     * [compras] ensinam se a leitura dos lançamentos com categoria falhar, e o fluxo de caixa continua.
     * @property menores o menor saldo de cada conta, de hoje ao fim do mês seguinte, qualquer que seja o [mes].
     * @property lugares os lugares que o casal já usou, para completar a descrição do lançamento novo.
     */
    data class Pronto(
        val hid: String,
        val mes: YearMonth,
        val lancamentos: List<Lancamento>,
        val cadastros: Cadastros,
        val conferencia: Conferencia,
        val fluxo: FluxoDoMes,
        val compras: List<Compra> = emptyList(),
        val faturas: List<Fatura> = emptyList(),
        val pendentes: Int = 0,
        val sugestao: SugestaoDeCategoria = SugestaoDeCategoria(),
        val menores: MenoresSaldos? = null,
        val lugares: LugaresConhecidos = LugaresConhecidos(),
    ) : EstadoLancamentos {

        /**
         * O lançamento gravado com o [id], ou `null` fora do que o formulário abre: os do [mes] e os sem
         * conta que a [conferencia] lista, que podem ser de outro mês.
         */
        fun lancamento(id: String): Lancamento? =
            lancamentos.firstOrNull { it.id == id } ?: conferencia.realizadosSemConta.firstOrNull { it.id == id }
    }
}

/** Aviso que chega depois de o formulário fechar. */
sealed interface AvisoLancamentos {
    data object FalhaAoSalvar : AvisoLancamentos
    data object FalhaAoApagar : AvisoLancamentos
    data object FalhaAoConferir : AvisoLancamentos

    /**
     * O [lancamento] saiu, e o aviso oferece desfazer. Cada lançamento apagado é um aviso novo, e
     * o desfazer vale para o último que saiu, lançamento, compra ou valor de fatura.
     */
    data class Apagado(val lancamento: Lancamento) : AvisoLancamentos

    /** A [compra] saiu, e o aviso oferece desfazer. */
    data class CompraApagada(val compra: Compra) : AvisoLancamentos

    /** A fatura gravada saiu e voltou à soma das compras, e o aviso oferece desfazer. */
    data class VoltouAsCompras(val fatura: Lancamento) : AvisoLancamentos

    /** O ✓ não marcou o lançamento como realizado, pelo [erro]. */
    data class NaoRealizado(val erro: ErroLancamento) : AvisoLancamentos
}

/**
 * O fluxo de caixa de um mês da casa de quem está logado, com os lançamentos e a conferência do
 * saldo. Começa no mês de hoje, no total das contas do fluxo de caixa. As listas seguem a conta de
 * quem está logado: o ViewModel sobrevive à troca de conta, e a casa é da conta.
 *
 * Enquanto o fluxo de caixa está à vista, o previsto das recorrências nasce até o fim do mês seguinte
 * ([Recorrencias.aGerar]). A fatura de cada cartão nasce das compras dele ([Faturas]) e entra no fluxo
 * sem ser gravada, até o casal pagá-la ou corrigi-la com o valor do banco. A que recebe compras hoje e a
 * seguinte entram com o que devem somar no fechamento ([ProjecaoDaFatura]).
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
    private val recorrencias: RecorrenciaRepository,
    private val compras: CompraRepository,
    private val caixa: CaixaDeEntradaRepository,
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

    /** Devolve o último lançamento, compra ou valor de fatura apagado, na casa de onde saiu. */
    private var desfazerApagado: (() -> Unit)? = null

    /** A conta do último [EstadoLancamentos.Pronto] emitido. */
    private var uidDoPronto: String? = null

    /** As recorrências com a geração em andamento, pelo id, para a mesma não ir duas vezes ao servidor. */
    private val gerando = mutableSetOf<String>()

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

    /** Mostra o dia [dia] no fluxo de caixa da conta [id], ou no total, com `null`. */
    fun abrirNoDia(id: String?, dia: LocalDate) {
        mes.value = YearMonth.from(dia)
        contaEscolhida.value = id
    }

    /**
     * Valida e grava [lancamento], com a descrição sem espaço nas pontas. Do importado, grava só a
     * categoria.
     *
     * A fatura do cartão é gravada com o id dela, e daí em diante ocupa o lugar da soma das compras. A
     * fatura que ainda é a soma das compras e chega sem mudança não é gravada.
     *
     * @return o erro que impediu a gravação, ou `null` se ela foi feita. A recusa do servidor chega
     * depois, em [aviso].
     */
    fun salvar(lancamento: Lancamento): ErroLancamento? {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return ErroLancamento.INDISPONIVEL
        val limpo = lancamento.copy(descricao = lancamento.descricao.trim())
        val original = if (ehFatura(limpo)) {
            val fatura = pronto.faturas.firstOrNull { it.id == limpo.id } ?: return ErroLancamento.INDISPONIVEL
            if (fatura.gravada == null && limpo == fatura.derivada) return null
            fatura.gravada
        } else {
            if (limpo.id.isEmpty()) null else pronto.lancamento(limpo.id) ?: return ErroLancamento.INDISPONIVEL
        }
        ValidacaoLancamento.validar(limpo, pronto.cadastros, original, hoje())?.let { return it }
        repositorio.salvar(pronto.hid, limpo) { _aviso.value = AvisoLancamentos.FalhaAoSalvar }
        return null
    }

    /**
     * Valida e grava [compra], com a descrição sem espaço nas pontas. A fatura do cartão segue sozinha.
     *
     * @return o erro que impediu a gravação, ou `null` se ela foi feita. A recusa do servidor chega
     * depois, em [aviso].
     */
    fun salvarCompra(compra: Compra): ErroCompra? {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return ErroCompra.INDISPONIVEL
        val limpa = compra.copy(descricao = compra.descricao.trim())
        val original = pronto.compras.firstOrNull { it.id == limpa.id && limpa.id.isNotEmpty() }
        if (limpa.id.isNotEmpty() && original == null) return ErroCompra.INDISPONIVEL
        ValidacaoCompra.validar(limpa, pronto.cadastros, original)?.let { return it }
        compras.salvar(pronto.hid, limpa) { _aviso.value = AvisoLancamentos.FalhaAoSalvar }
        return null
    }

    /**
     * Grava em cada um dos [lancamentos] a categoria que o app sugere para ele. O que já tem categoria, ou
     * não tem sugestão, fica como está. A recusa do servidor chega depois, em [aviso].
     */
    fun aceitarSugestoes(lancamentos: List<Lancamento>) {
        val sugestao = (estado.value as? EstadoLancamentos.Pronto)?.sugestao ?: return
        lancamentos.forEach { l -> sugestao.para(l)?.let { salvar(l.copy(categoria = it)) } }
    }

    /** Como [aceitarSugestoes], para as [compras] no cartão. */
    fun aceitarSugestoesDasCompras(compras: List<Compra>) {
        val sugestao = (estado.value as? EstadoLancamentos.Pronto)?.sugestao ?: return
        compras.forEach { c -> sugestao.para(c)?.let { salvarCompra(c.copy(categoria = it)) } }
    }

    /** Apaga a compra manual ou a do push e avisa com a opção de desfazer. */
    fun apagarCompra(compra: Compra) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        if (compra.origem !in APAGAVEIS || compra.id.isEmpty()) return
        val hid = pronto.hid
        desfazerApagado = { compras.salvar(hid, compra) { _aviso.value = AvisoLancamentos.FalhaAoSalvar } }
        // O aviso vem antes: a recusa do servidor chega depois e toma o lugar dele.
        _aviso.value = AvisoLancamentos.CompraApagada(compra)
        compras.apagar(hid, compra.id) { _aviso.value = AvisoLancamentos.FalhaAoApagar }
    }

    /**
     * Apaga a fatura gravada da [fatura], que volta a ser a soma das compras, e avisa com a opção de
     * desfazer. Sem fatura gravada, nada muda.
     */
    fun voltarAsCompras(fatura: Fatura) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        val gravada = fatura.gravada ?: return
        val hid = pronto.hid
        desfazerApagado = { repositorio.salvar(hid, gravada) { _aviso.value = AvisoLancamentos.FalhaAoSalvar } }
        _aviso.value = AvisoLancamentos.VoltouAsCompras(gravada)
        repositorio.apagar(hid, gravada.id) { _aviso.value = AvisoLancamentos.FalhaAoApagar }
    }

    /**
     * Marca o previsto como realizado. O de data futura foi pago adiantado e passa para hoje, porque
     * o realizado é o que já está no banco. O atrasado mantém a data: o caso comum é marcar depois o
     * que foi pago no dia. A fatura projetada é paga pela soma das compras, porque a estimativa nunca é
     * gravada. Sem formulário aberto, o erro que impede a gravação chega também em [aviso].
     */
    fun realizar(lancamento: Lancamento): ErroLancamento? {
        val projetada = (estado.value as? EstadoLancamentos.Pronto)?.faturas?.firstOrNull { it.id == lancamento.id && it.projecao != null }
        val aPagar = projetada?.derivada ?: lancamento
        return salvar(aPagar.copy(status = StatusLancamento.REALIZADO, data = minOf(aPagar.data, hoje())))?.also {
            _aviso.value = AvisoLancamentos.NaoRealizado(it)
        }
    }

    /**
     * Apaga o lançamento manual ou o do push e avisa com a opção de desfazer. O importado não se apaga
     * pelo app, e a fatura do cartão volta às compras por [voltarAsCompras].
     */
    fun apagar(lancamento: Lancamento) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        if (lancamento.origem !in APAGAVEIS || lancamento.id.isEmpty() || ehFatura(lancamento)) return
        val hid = pronto.hid
        desfazerApagado = { repositorio.salvar(hid, lancamento) { _aviso.value = AvisoLancamentos.FalhaAoSalvar } }
        // O aviso vem antes: a recusa do servidor chega depois e toma o lugar dele.
        _aviso.value = AvisoLancamentos.Apagado(lancamento)
        repositorio.apagar(hid, lancamento.id) { _aviso.value = AvisoLancamentos.FalhaAoApagar }
    }

    /** Devolve o último lançamento, compra ou valor de fatura apagado, com o mesmo id, na casa de onde saiu. */
    fun desfazer() {
        val acao = desfazerApagado ?: return
        desfazerApagado = null
        acao()
    }

    /**
     * Grava as âncoras da conferência de hoje de todas as contas para os [saldos] no banco, um por conta.
     *
     * @param saldos o saldo de cada conta da conferência, pelo id, em centavos, com sinal.
     * @return `false` se a casa ainda não foi lida ou se falta o saldo de alguma conta, e nada é
     * gravado. A recusa do servidor chega depois, em [aviso].
     */
    fun conferir(saldos: Map<String, Long>): Boolean = gravarAncoras { c ->
        if (c.contas.any { it.conta.id !in saldos }) null else c.novasAncoras(saldos)
    }

    /**
     * Grava só a âncora da [conta] na conferência de hoje. As outras contas e a do caixa todo ficam como
     * estão.
     *
     * @param conta o id de uma conta da conferência.
     * @param saldo o saldo dela no banco, em centavos, com sinal.
     * @return `false` se a casa ainda não foi lida ou se a conta não está na conferência, como a que saiu
     * do fluxo de caixa, e nada é gravado. A recusa do servidor chega depois, em [aviso].
     */
    fun conferirConta(conta: String, saldo: Long): Boolean = gravarAncoras { c ->
        if (c.contas.none { it.conta.id == conta }) null else listOf(c.novaAncora(conta, saldo))
    }

    /** Grava as âncoras que [novas] tira da conferência de hoje, ou nada, se ela devolver `null`. */
    private fun gravarAncoras(novas: (Conferencia) -> List<Ancora>?): Boolean {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return false
        val lista = novas(pronto.conferencia) ?: return false
        ancoras.gravar(pronto.hid, lista) { _aviso.value = AvisoLancamentos.FalhaAoConferir }
        return true
    }

    fun avisoVisto() {
        _aviso.value = null
    }

    private fun daConta(uid: String): Flow<EstadoLancamentos> = channelFlow {
        // A volta à tela, depois de a lista parar de ouvir, recomeça daqui. Sem o carregando, a
        // lista não pisca e o formulário aberto não perde o que foi digitado. A conta nova carrega.
        if (uidDoPronto != uid || estado.value !is EstadoLancamentos.Pronto) send(EstadoLancamentos.Carregando)
        val hid = casas.casaDe(uid)
        if (hid == null) {
            send(EstadoLancamentos.SemCasa)
            return@channelFlow
        }
        val doMes = mes.flatMapLatest { m -> repositorio.doMes(hid, m).map { m to it } }
        val contasDaCasa = cadastros.contas(hid)
        launch {
            combine(recorrencias.todas(hid), contasDaCasa) { lista, contas -> lista to contas }
                // O repositório registra a falha. Sem a geração, o fluxo de caixa continua.
                .catch { }
                .collect { (lista, contas) -> gerarPendentes(hid, lista, contas) }
        }
        val categoriasDaCasa = cadastros.categorias(hid)
        // O repositório registra a falha. Sem os lançamentos, a sugestão aprende só com as compras.
        val historico = repositorio.comCategoria(hid).catch { emit(emptyList()) }
        val semLugares = combine(cadastros.cartoes(hid), compras.todas(hid), repositorio.faturas(hid), historico, categoriasDaCasa) {
                cartoes, lista, gravadas, comCategoria, categorias ->
            val faturas = ProjecaoDaFatura.projetar(Faturas.de(lista, cartoes, gravadas), lista, cartoes, hoje())
            DoCartao(cartoes, lista, faturas, comCategoria, SugestaoDeCategoria.de(comCategoria, lista, categorias))
        }
        // O lugar que ainda não tem categoria também completa a descrição. Sem esta leitura, valem os outros.
        val recentes = repositorio.depoisDe(hid, hoje().minusDays(LugaresConhecidos.JANELA_DIAS)).catch { emit(emptyList()) }
        val doCartao = combine(semLugares, recentes, contasDaCasa) { d, doPeriodo, contas ->
            val lancados = (d.comCategoria + doPeriodo).distinctBy { it.id }
            d.copy(lugares = LugaresConhecidos.de(lancados, d.compras, contas, d.cartoes, d.sugestao))
        }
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
        // O repositório registra a falha. Sem a contagem, o fluxo de caixa continua.
        val pendentes = caixa.pendentes(hid).map { it.size }.catch { emit(0) }
        val escolha = combine(doCartao, contaEscolhida, pendentes) { d, escolhida, n -> Triple(d, escolhida, n) }
        combine(contasDaCasa, categoriasDaCasa, doMes, lidas, escolha) {
                contas, categorias, (m, lista), l, (d, escolhida, n) ->
            uidDoPronto = uid
            val ativas = contas.filter { it.fluxoDeCaixa && !it.arquivada }.map { it.id }
            // A fatura ainda não gravada entra no fluxo como prevista. A gravada já está nas listas.
            val derivadas = d.faturas.filter { it.gravada == null }.map { it.noFluxo }
            // O mês primeiro: a versão dele de um lançamento é a que a lista mostra.
            val todos = (lista + l.posteriores + l.previstos + derivadas).distinctBy { it.id }
            EstadoLancamentos.Pronto(
                hid = hid,
                mes = m,
                lancamentos = lista,
                cadastros = Cadastros(contas = contas, cartoes = d.cartoes, categorias = categorias),
                conferencia = Conferencia.de(l.ancoras, l.posteriores, contas, hoje()),
                fluxo = FluxoDoMes.de(l.ancoras, todos, contas, m, escolhida?.takeIf { it in ativas }),
                compras = d.compras,
                faturas = d.faturas,
                pendentes = n,
                sugestao = d.sugestao,
                menores = MenoresSaldos.de(l.ancoras, todos, contas, hoje()),
                lugares = d.lugares,
            )
        }.collect { send(it) }
    }.catch { emit(EstadoLancamentos.Erro) }

    /** Pede a geração de cada recorrência com previsto por nascer que ainda não está em andamento. */
    private fun gerarPendentes(hid: String, lista: List<Recorrencia>, contas: List<Conta>) {
        val dia = hoje()
        for (r in lista) {
            if (r.id in gerando || Recorrencias.aGerar(r, contas, dia) == null) continue
            gerando += r.id
            recorrencias.gerar(hid, r.id, contas, dia) { gerando -= r.id }
        }
    }

    /** Se [l] é a fatura de um cartão, que nasce das compras dele. */
    private fun ehFatura(l: Lancamento) = l.natureza == Natureza.FATURA && l.cartao != null

    /**
     * Os cartões da casa, as compras neles, as faturas que nascem delas, os lançamentos com categoria, a
     * sugestão, que aprende com as compras e com eles, e os lugares já usados.
     */
    private data class DoCartao(
        val cartoes: List<Cartao>,
        val compras: List<Compra>,
        val faturas: List<Fatura>,
        val comCategoria: List<Lancamento>,
        val sugestao: SugestaoDeCategoria,
        val lugares: LugaresConhecidos = LugaresConhecidos(),
    )

    /** O que a conferência e o saldo do mês leem além do mês: as âncoras e os lançamentos que movem o saldo. */
    private data class Lidas(
        val ancoras: List<Ancora>,
        val posteriores: List<Lancamento>,
        val previstos: List<Lancamento>,
    )

    private companion object {
        /** Fora da tela por mais que isso, as listas param de ouvir o Firestore. */
        const val PARADA_MS = 5_000L

        /** O que o app apaga: o lançado à mão e o que veio do push. O importado sai só pelo import. */
        val APAGAVEIS = setOf(Origem.MANUAL, Origem.CAPTURA)
    }
}
