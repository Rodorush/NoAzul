package br.com.rodorush.noazul.ui.lancamentos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.ErroCadastro
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.cadastro.cadastrarCategoria
import br.com.rodorush.noazul.caixadeentrada.CaixaDeEntradaRepository
import br.com.rodorush.noazul.caixadeentrada.receitasSemCategoria
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.CompraRepository
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fatura.OndeCaiu
import br.com.rodorush.noazul.fatura.ProjecaoDaFatura
import br.com.rodorush.noazul.fatura.previstasDosAvisos
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import br.com.rodorush.noazul.fluxo.MenorSaldo
import br.com.rodorush.noazul.fluxo.SaldoNoFim
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.baixas
import br.com.rodorush.noazul.lancamento.podeConfirmar
import br.com.rodorush.noazul.lancamento.realizado
import br.com.rodorush.noazul.recorrencia.GeracaoDoPrevisto
import br.com.rodorush.noazul.recorrencia.RecorrenciaRepository
import br.com.rodorush.noazul.sugestao.LugaresConhecidos
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import br.com.rodorush.noazul.sugestao.SugestaoDeCategoria
import br.com.rodorush.noazul.ui.comum.diaDeHoje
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
     * @property noFim o saldo no fim do [mes] de cada conta ativa do fluxo de caixa, pelo id dela, e o do total, em `null`.
     * Fica de fora quem não tem conferência até lá.
     * @property compras as compras no cartão da casa, de qualquer data.
     * @property faturas as faturas dos cartões, de qualquer mês, que nascem das [compras], com a projeção na
     * que está aberta hoje e nas próximas.
     * @property pendentes quantos avisos do push esperam na caixa de entrada. Fica em 0 se a leitura da
     * caixa falhar, e o fluxo de caixa continua.
     * @property semCategoria quantas receitas esperam uma categoria na caixa de entrada, com a mesma saída na falha.
     * @property sugestao a categoria que o histórico da casa sugere para cada lugar. Fica só com o que as
     * [compras] ensinam se a leitura dos lançamentos com categoria falhar, e o fluxo de caixa continua.
     * @property menorSaldo o menor saldo do total, de hoje ao fim do mês seguinte, qualquer que seja o [mes] ou a
     * conta escolhida. `null` sem nenhuma conferência.
     * @property lugares os lugares que o casal já usou, para completar a descrição do lançamento novo.
     * @property baixas o previsto em que o lançamento do aviso do banco pode dar baixa, pelo id do lançamento.
     * @property previstas a compra prevista que a do aviso do banco pode confirmar, pelo id da do aviso.
     */
    data class Pronto(
        val hid: String,
        val mes: YearMonth,
        val lancamentos: List<Lancamento>,
        val cadastros: Cadastros,
        val conferencia: Conferencia,
        val fluxo: FluxoDoMes,
        val noFim: Map<String?, SaldoNoFim> = emptyMap(),
        val compras: List<Compra> = emptyList(),
        val faturas: List<Fatura> = emptyList(),
        val pendentes: Int = 0,
        val semCategoria: Int = 0,
        val sugestao: SugestaoDeCategoria = SugestaoDeCategoria(),
        val menorSaldo: MenorSaldo? = null,
        val lugares: LugaresConhecidos = LugaresConhecidos(),
        val baixas: Map<String, Lancamento> = emptyMap(),
        val previstas: Map<String, Compra> = emptyMap(),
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

    /** O servidor recusou a categoria cadastrada pelo formulário do lançamento. */
    data object FalhaAoCadastrar : AvisoLancamentos

    /**
     * O [lancamento] saiu, e o aviso oferece desfazer. Cada lançamento apagado é um aviso novo, e
     * o desfazer vale para o último que saiu, lançamento, compra ou valor de fatura.
     */
    data class Apagado(val lancamento: Lancamento) : AvisoLancamentos

    /** A [compra] saiu, e o aviso oferece desfazer. */
    data class CompraApagada(val compra: Compra) : AvisoLancamentos

    /** A fatura gravada saiu e voltou à soma das compras, e o aviso oferece desfazer. */
    data class VoltouAsCompras(val fatura: Lancamento) : AvisoLancamentos

    /** O [previsto] foi pago com o dia e o valor do aviso do banco, e o aviso oferece desfazer. */
    data class BaixaDada(val previsto: Lancamento) : AvisoLancamentos

    /** A baixa não foi dada, pela [falha], e nada foi gravado. */
    data class BaixaNaoDada(val falha: FalhaNoPrevisto) : AvisoLancamentos

    /** A edição do previsto não foi salva, pela [falha], e nada foi gravado. */
    data class PrevistoNaoSalvo(val falha: FalhaNoPrevisto) : AvisoLancamentos

    /** O valor do previsto não foi confirmado, pela [falha], e nada foi gravado. */
    data class NaoConfirmado(val falha: FalhaNoPrevisto) : AvisoLancamentos

    /** A compra salva não está na fatura aberta, e sim em [ondeCaiu]. */
    data class CompraEmOutraFatura(val ondeCaiu: OndeCaiu) : AvisoLancamentos

    /** A compra [prevista] saiu, a do aviso do banco ficou no lugar dela, e o aviso oferece desfazer. */
    data class PrevistaConfirmada(val prevista: Compra) : AvisoLancamentos

    /** A compra prevista não foi confirmada, pela [falha], e nada foi gravado. */
    data class PrevistaNaoConfirmada(val falha: FalhaNoPrevisto) : AvisoLancamentos

    /** O ✓ ou o botão de confirmar, na lista, não gravou o lançamento, pelo [erro]. */
    data class NaoGravado(val erro: ErroLancamento) : AvisoLancamentos
}

/**
 * O fluxo de caixa de um mês da casa de quem está logado, com os lançamentos e a conferência do
 * saldo. Começa no mês de hoje, no total das contas do fluxo de caixa. As listas seguem a conta de
 * quem está logado: o ViewModel sobrevive à troca de conta, e a casa é da conta.
 *
 * Enquanto o fluxo de caixa está à vista, o previsto das recorrências nasce até o fim do mês seguinte
 * ([GeracaoDoPrevisto]). A fatura de cada cartão nasce das compras dele ([Faturas]) e entra no fluxo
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
    recorrencias: RecorrenciaRepository,
    private val compras: CompraRepository,
    private val caixa: CaixaDeEntradaRepository,
    private val hoje: () -> LocalDate = LocalDate::now,
) : ViewModel() {

    private val tentativas = MutableStateFlow(0)
    private val mes = MutableStateFlow(YearMonth.from(hoje()))

    /** O id da conta escolhida no fluxo de caixa, ou `null` para o total. */
    private val contaEscolhida = MutableStateFlow<String?>(null)

    /** O dia de hoje. Quando ele vira com a tela aberta, tudo se lê de novo, como na volta a ela. */
    val dia: StateFlow<LocalDate> = viewModelScope.diaDeHoje(PARADA_MS, hoje)

    val estado: StateFlow<EstadoLancamentos> =
        combine(auth.usuario.map { it?.uid }.distinctUntilChanged(), tentativas, dia) { uid, _, _ -> uid }
            .flatMapLatest { uid -> if (uid == null) flowOf(EstadoLancamentos.SemCasa) else daConta(uid) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(PARADA_MS), EstadoLancamentos.Carregando)

    private val edicao = EdicaoDeLancamentos(repositorio, compras, hoje)
    val aviso: StateFlow<AvisoLancamentos?> = edicao.aviso

    /** Os ids das linhas e das compras que esperam o servidor, por uma baixa ou por confirmar: até ele responder, nada muda nelas. */
    val aCaminho: StateFlow<Set<String>> = edicao.aCaminho

    /** A conta do último [EstadoLancamentos.Pronto] emitido. */
    private var uidDoPronto: String? = null

    /** A conferência do último [EstadoLancamentos.Pronto] emitido, no dia que se pedir. Só vale depois dele. */
    private var conferenciaDoPronto: (LocalDate) -> Conferencia = { error("a casa ainda não foi lida") }

    private val geracao = GeracaoDoPrevisto(recorrencias, hoje)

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

    /** Mostra o total no mês do [dia], como o aviso do menor saldo. */
    fun abrirNoDia(dia: LocalDate) {
        mes.value = YearMonth.from(dia)
        contaEscolhida.value = null
    }

    /**
     * Valida e grava [lancamento], com a descrição sem espaço nas pontas. Do importado, grava só a
     * categoria.
     *
     * A fatura do cartão é gravada com o id dela, e daí em diante ocupa o lugar da soma das compras. A
     * fatura que ainda é a soma das compras e chega sem mudança não é gravada, e a que chega só com a data trocada
     * pede o valor do banco.
     *
     * @param valorDoBanco se a soma das compras já é o valor do banco. A fatura é gravada com ela, mesmo sem mudança.
     * @param eraPrevisto se ele estava previsto quando o casal começou a mudá-lo. O já pago fica como está, e o que
     * continua previsto espera o servidor.
     * @param aoTerminar como em [EdicaoDeLancamentos.salvar].
     * @return o erro que impediu o pedido, ou `null`. O que falha depois chega em [aviso].
     */
    fun salvar(
        lancamento: Lancamento,
        valorDoBanco: Boolean = false,
        eraPrevisto: Boolean = false,
        aoTerminar: (FalhaNoPrevisto?) -> Boolean = { false },
    ): ErroLancamento? {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return ErroLancamento.INDISPONIVEL
        val limpo = lancamento.copy(descricao = lancamento.descricao.trim())
        val original = if (ehFatura(limpo)) {
            val fatura = pronto.faturas.firstOrNull { it.id == limpo.id } ?: return ErroLancamento.INDISPONIVEL
            if (fatura.gravada == null && !valorDoBanco) {
                if (limpo == fatura.derivada) return null
                // Gravada, ela fica confirmada e deixa de seguir as compras: a data sozinha não basta para isso.
                val soADataMudou = limpo.status == StatusLancamento.PREVISTO && limpo.valorCentavos == fatura.derivada.valorCentavos
                if (soADataMudou) return ErroLancamento.FATURA_SEM_VALOR_DO_BANCO
            }
            fatura.gravada
        } else {
            val gravado = pronto.lancamento(limpo.id)
            // O previsto que saiu do mês com o formulário aberto foi pago noutro dia, mudou ou foi apagado, e a edição diz isso.
            if (gravado == null && limpo.id.isNotEmpty() && !eraPrevisto) return ErroLancamento.INDISPONIVEL
            gravado
        }
        return edicao.salvar(pronto.hid, limpo, pronto.cadastros, original, eraPrevisto, aoTerminar)
    }

    /**
     * Valida e grava [compra], com a descrição sem espaço nas pontas. A fatura do cartão segue sozinha.
     *
     * @param manterEstorno se o estorno não foi mexido, e fica o que está no servidor.
     * @return o erro que impediu a gravação, ou `null` se ela foi feita. A recusa do servidor chega
     * depois, em [aviso].
     */
    fun salvarCompra(compra: Compra, manterEstorno: Boolean = false): ErroCompra? {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return ErroCompra.INDISPONIVEL
        return edicao.salvarCompra(pronto.hid, compra, pronto.cadastros, pronto.compras, manterEstorno)
    }

    /** Dá, troca ou tira o nome do lugar de um lançamento ou de uma compra do push. A recusa do servidor chega em [aviso]. */
    fun darNome(mudanca: MudancaDeNome) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        cadastros.darNome(pronto.hid, mudanca) { edicao.avisar(AvisoLancamentos.FalhaAoSalvar) }
    }

    /**
     * Cadastra a [categoria] que falta no formulário do lançamento, sem sair dele. A recusa do servidor chega depois,
     * em [aviso].
     */
    fun cadastrarCategoria(categoria: Categoria): NovaCategoria {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return NovaCategoria.Recusada(ErroCadastro.INDISPONIVEL)
        return cadastros.cadastrarCategoria(pronto.hid, categoria, pronto.cadastros) { edicao.avisar(AvisoLancamentos.FalhaAoCadastrar) }
    }

    /**
     * Grava em cada um dos [lancamentos] a categoria que o app sugere para ele. O que já tem categoria, ou
     * não tem sugestão, fica como está, e o que já está a caminho do servidor também. A recusa do servidor chega depois, em
     * [aviso].
     */
    fun aceitarSugestoes(lancamentos: List<Lancamento>) {
        val sugestao = (estado.value as? EstadoLancamentos.Pronto)?.sugestao ?: return
        lancamentos.filter { it.id !in aCaminho.value }.forEach { l ->
            sugestao.para(l)?.let { salvar(l.copy(categoria = it), eraPrevisto = l.status == StatusLancamento.PREVISTO) }
        }
    }

    /** Como [aceitarSugestoes], para as [compras] no cartão. */
    fun aceitarSugestoesDasCompras(compras: List<Compra>) {
        val sugestao = (estado.value as? EstadoLancamentos.Pronto)?.sugestao ?: return
        compras.forEach { c -> sugestao.para(c)?.let { salvarCompra(c.copy(categoria = it), manterEstorno = true) } }
    }

    /** Apaga a compra manual ou a do push e avisa com a opção de desfazer. */
    fun apagarCompra(compra: Compra) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        edicao.apagarCompra(pronto.hid, compra)
    }

    /**
     * Apaga a fatura gravada da [fatura], que volta a ser a soma das compras, e avisa com a opção de
     * desfazer. Sem fatura gravada, nada muda.
     */
    fun voltarAsCompras(fatura: Fatura) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        edicao.voltarAsCompras(pronto.hid, fatura.gravada ?: return)
    }

    /**
     * Marca o previsto como realizado, como [realizado] diz. Sem formulário aberto, o erro que impede a
     * gravação chega também em [aviso].
     */
    fun realizar(lancamento: Lancamento): ErroLancamento? {
        val faturas = (estado.value as? EstadoLancamentos.Pronto)?.faturas.orEmpty()
        return salvar(realizado(lancamento, faturas, hoje()))?.also {
            edicao.avisar(AvisoLancamentos.NaoGravado(it))
        }
    }

    /**
     * Confirma o valor do previsto, com a marca e mais nada. Na fatura, a soma das compras fica como o valor do banco. O
     * que não tem o que confirmar ([podeConfirmar]) fica como está. O erro chega também em [aviso], como em [realizar], e
     * a resposta do servidor, que pode achar o previsto já pago, só nele.
     */
    fun confirmar(lancamento: Lancamento): ErroLancamento? {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return null
        val fatura = pronto.faturas.firstOrNull { it.id == lancamento.id }
        if (!podeConfirmar(lancamento, fatura, hoje())) return null
        return edicao.confirmar(pronto.hid, lancamento, pronto.cadastros)?.also {
            edicao.avisar(AvisoLancamentos.NaoGravado(it))
        }
    }

    /**
     * Apaga o lançamento manual ou o do push e avisa com a opção de desfazer. O importado não se apaga
     * pelo app, e a fatura do cartão volta às compras por [voltarAsCompras]. O previsto que saiu do mês com o formulário
     * aberto, como o que um aviso pagou noutro dia, fica como está.
     */
    fun apagar(lancamento: Lancamento) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        if (lancamento.status == StatusLancamento.PREVISTO && pronto.lancamento(lancamento.id) == null) {
            return edicao.avisar(AvisoLancamentos.PrevistoNaoSalvo(FalhaNoPrevisto.MUDOU))
        }
        edicao.apagar(pronto.hid, lancamento)
    }

    /**
     * Dá baixa no previsto que o app aponta para [doBanco], o lançamento do aviso do banco. Sem previsto para ele, nada
     * muda. O resultado chega depois, em [aviso], com a opção de desfazer.
     */
    fun darBaixa(doBanco: Lancamento) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        edicao.darBaixa(pronto.hid, pronto.baixas[doBanco.id] ?: return, doBanco)
    }

    /**
     * Confirma a compra prevista que o app aponta para [doBanco], a compra do aviso do banco. Sem prevista para ela, nada
     * muda. O resultado chega depois, em [aviso], com a opção de desfazer.
     */
    fun confirmarPrevista(doBanco: Compra) {
        val pronto = estado.value as? EstadoLancamentos.Pronto ?: return
        edicao.confirmarPrevista(pronto.hid, pronto.previstas[doBanco.id] ?: return, doBanco)
    }

    /** Devolve o último apagado, com o mesmo id, ou desfaz a última baixa ou prevista confirmada, na casa de onde saiu. */
    fun desfazer() = edicao.desfazer()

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
        // Refeita agora: até a tela aberta conferir que o dia virou, a do estado ainda é a de ontem.
        val lista = novas(conferenciaDoPronto(hoje())) ?: return false
        ancoras.gravar(pronto.hid, lista) { edicao.avisar(AvisoLancamentos.FalhaAoConferir) }
        return true
    }

    fun avisoVisto() = edicao.avisoVisto()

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
        launch { geracao.manter(hid, contasDaCasa) }
        val categoriasDaCasa = cadastros.categorias(hid)
        // O repositório registra a falha. Sem os lançamentos, a sugestão aprende só com as compras.
        val historico = repositorio.comCategoria(hid).catch { emit(emptyList()) }
        val comNomes = combine(categoriasDaCasa, cadastros.nomesDosLugares(hid), ::Pair)
        val semLugares = combine(cadastros.cartoes(hid), compras.todas(hid), repositorio.faturas(hid), historico, comNomes) {
                cartoes, lista, gravadas, comCategoria, (categorias, nomes) ->
            val faturas = ProjecaoDaFatura.projetar(Faturas.de(lista, cartoes, gravadas, hoje()), lista, cartoes, hoje())
            DoCartao(cartoes, lista, faturas, comCategoria, SugestaoDeCategoria.de(comCategoria, lista, categorias, nomes), nomes)
        }
        // O lugar que ainda não tem categoria também completa a descrição, e o aviso do banco do mês vizinho disputa a
        // baixa do previsto. Sem esta leitura, valem os outros.
        val recentes = repositorio.depoisDe(hid, hoje().minusDays(LugaresConhecidos.JANELA_DIAS)).catch { emit(emptyList()) }
        val doCartao = combine(semLugares, recentes, contasDaCasa) { d, doPeriodo, contas ->
            val lancados = (d.comCategoria + doPeriodo).distinctBy { it.id }
            d.copy(lugares = LugaresConhecidos.de(lancados, d.compras, contas, d.cartoes, d.sugestao, d.nomes), recentes = doPeriodo)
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
        // O repositório registra a falha. Sem uma das contagens, o fluxo de caixa continua.
        val naCaixa = combine(caixa.pendentes(hid).map { it.size }.catch { emit(0) }, repositorio.receitas(hid).catch { emit(emptyList()) }, ::Pair)
        val escolha = combine(doCartao, contaEscolhida, naCaixa) { d, escolhida, c -> Triple(d, escolhida, c) }
        combine(contasDaCasa, categoriasDaCasa, doMes, lidas, escolha) {
                contas, categorias, (m, lista), l, (d, escolhida, naCaixa) ->
            val (avisos, receitas) = naCaixa
            uidDoPronto = uid
            conferenciaDoPronto = { dia -> Conferencia.de(l.ancoras, l.posteriores, contas, dia) }
            val ativas = contas.filter { it.fluxoDeCaixa && !it.arquivada }.map { it.id }
            // A fatura ainda não gravada entra no fluxo como prevista. A gravada já está nas listas.
            val derivadas = d.faturas.filter { it.gravada == null }.map { it.noFluxo }
            // O mês primeiro: a versão dele de um lançamento é a que a lista mostra.
            val todos = (lista + l.posteriores + l.previstos + derivadas).distinctBy { it.id }
            EstadoLancamentos.Pronto(
                hid = hid,
                mes = m,
                lancamentos = lista,
                cadastros = Cadastros(contas = contas, cartoes = d.cartoes, categorias = categorias, nomes = d.nomes),
                conferencia = conferenciaDoPronto(hoje()),
                fluxo = FluxoDoMes.de(l.ancoras, todos, contas, m, escolhida?.takeIf { it in ativas }),
                noFim = buildMap {
                    for (conta in ativas + null) FluxoDoMes.saldoNoFim(l.ancoras, todos, contas, m, conta)?.let { put(conta, it) }
                },
                compras = d.compras,
                faturas = d.faturas,
                pendentes = avisos,
                semCategoria = receitasSemCategoria(receitas, contas).size,
                sugestao = d.sugestao,
                menorSaldo = MenorSaldo.de(l.ancoras, todos, contas, hoje()),
                lugares = d.lugares,
                baixas = baixas((lista + l.previstos + d.recentes).distinctBy { it.id }),
                previstas = previstasDosAvisos(d.compras),
            )
        }.collect { send(it) }
    }.catch { emit(EstadoLancamentos.Erro) }

    /**
     * Os cartões da casa, as compras neles, as faturas que nascem delas, os lançamentos com categoria, a
     * sugestão, que aprende com as compras e com eles, os nomes dados aos lugares, os lugares já usados e os lançamentos
     * recentes, de qualquer mês.
     */
    private data class DoCartao(
        val cartoes: List<Cartao>,
        val compras: List<Compra>,
        val faturas: List<Fatura>,
        val comCategoria: List<Lancamento>,
        val sugestao: SugestaoDeCategoria,
        val nomes: NomesDosLugares,
        val lugares: LugaresConhecidos = LugaresConhecidos(),
        val recentes: List<Lancamento> = emptyList(),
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
    }
}
