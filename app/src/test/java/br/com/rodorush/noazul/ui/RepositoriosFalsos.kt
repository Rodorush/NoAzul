package br.com.rodorush.noazul.ui

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.cadastro.Cadastro
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.Pessoa
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.CompraRepository
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.recorrencia.FalhaAoSalvar
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.RecorrenciaRepository
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map

/* Os repositórios em memória dos testes do fluxo de caixa, dos relatórios e da caixa de entrada. */

internal class AuthRepositoryFalso(inicial: Usuario?) : AuthRepository {
    override val usuario = MutableStateFlow(inicial)
    override suspend fun entrarComGoogle(idToken: String) = Unit
    override suspend fun sair() = Unit
}

internal class CasaRepositoryFalso(val casas: MutableMap<String, String>) : CasaRepository {
    override suspend fun casaDe(uid: String): String? = casas[uid]
}

internal class CadastroRepositoryFalso : CadastroRepository {
    val contas = MutableStateFlow<List<Conta>>(emptyList())
    val categorias = MutableStateFlow<List<Categoria>>(emptyList())
    val cartoes = MutableStateFlow<List<Cartao>>(emptyList())
    val nomes = MutableStateFlow(NomesDosLugares())

    /** O nome dado a cada lugar, na ordem, em cada casa. */
    val nomesDados = mutableListOf<Pair<String, MudancaDeNome>>()

    /** O que foi gravado em cada casa. O id é o da posição na lista, como `novo-1`. */
    val salvos = mutableListOf<Pair<String, Cadastro>>()
    var recusar = false

    override fun pessoas(hid: String): Flow<List<Pessoa>> = emptyFlow()
    override fun contas(hid: String): Flow<List<Conta>> = contas
    override fun cartoes(hid: String): Flow<List<Cartao>> = cartoes
    override fun categorias(hid: String): Flow<List<Categoria>> = categorias
    override fun nomesDosLugares(hid: String): Flow<NomesDosLugares> = nomes
    override fun darNome(hid: String, mudanca: MudancaDeNome, aoFalhar: () -> Unit) {
        nomesDados += hid to mudanca
        if (recusar) aoFalhar()
    }
    override fun salvar(hid: String, cadastro: Cadastro, aoFalhar: () -> Unit): String {
        salvos += hid to cadastro
        if (recusar) aoFalhar()
        return cadastro.id.ifEmpty { "novo-${salvos.size}" }
    }
}

/** Os lançamentos de todas as casas numa lista só, filtrados pelo mês na consulta. */
internal class LancamentoRepositoryFalso : LancamentoRepository {
    val lancamentos = MutableStateFlow<List<Lancamento>>(emptyList())
    val consultas = mutableListOf<Pair<String, YearMonth>>()
    val cortes = mutableListOf<Pair<String, LocalDate>>()
    val salvos = mutableListOf<Pair<String, Lancamento>>()

    /** Os previstos editados, e as respostas, que ficam a caminho até o teste chamá-las. */
    val editados = mutableListOf<Pair<String, Lancamento>>()
    val respostasDaEdicao = mutableListOf<(FalhaNoPrevisto?) -> Unit>()

    /** O que se pediu para confirmar, e as respostas, que ficam a caminho até o teste chamá-las. */
    val confirmados = mutableListOf<Pair<String, Lancamento>>()
    val respostasDoConfirmar = mutableListOf<(FalhaNoPrevisto?) -> Unit>()
    val apagados = mutableListOf<Pair<String, String>>()

    /** As baixas pedidas e as desfeitas: a casa, o previsto e o lançamento do aviso. */
    val baixas = mutableListOf<Triple<String, Lancamento, Lancamento>>()
    val baixasDesfeitas = mutableListOf<Triple<String, Lancamento, Lancamento>>()

    /** Responde às baixas pedidas, na ordem delas. A baixa fica a caminho até o teste chamá-la. */
    val respostasDasBaixas = mutableListOf<(FalhaNoPrevisto?) -> Unit>()
    var falharLeitura = false
    var falharHistorico = false
    var falharReceitas = false

    /** O corte de [depoisDe] que falha, ou `null`. */
    var falharDesde: LocalDate? = null
    var recusar = false

    override fun doMes(hid: String, mes: YearMonth): Flow<List<Lancamento>> = flow {
        consultas += hid to mes
        if (falharLeitura) throw IllegalStateException("leitura falhou")
        lancamentos.map { lista -> lista.filter { YearMonth.from(it.data) == mes } }.collect { emit(it) }
    }

    override fun depoisDe(hid: String, data: LocalDate): Flow<List<Lancamento>> = flow {
        cortes += hid to data
        if (data == falharDesde) throw IllegalStateException("leitura falhou")
        lancamentos.map { lista -> lista.filter { it.data.isAfter(data) } }.collect { emit(it) }
    }

    override fun previstos(hid: String): Flow<List<Lancamento>> =
        lancamentos.map { lista -> lista.filter { it.status == StatusLancamento.PREVISTO }.sortedBy { it.data } }

    override fun todos(hid: String): Flow<List<Lancamento>> = flow {
        if (falharLeitura) throw IllegalStateException("leitura falhou")
        lancamentos.map { lista -> lista.sortedBy { it.data } }.collect { emit(it) }
    }

    override fun faturas(hid: String): Flow<List<Lancamento>> =
        lancamentos.map { lista -> lista.filter { it.natureza == Natureza.FATURA && it.cartao != null } }

    override fun comCategoria(hid: String): Flow<List<Lancamento>> = flow {
        if (falharHistorico) throw IllegalStateException("leitura falhou")
        lancamentos.map { lista -> lista.filter { it.categoria != null } }.collect { emit(it) }
    }

    override fun receitas(hid: String): Flow<List<Lancamento>> = flow {
        if (falharReceitas) throw IllegalStateException("leitura falhou")
        lancamentos.map { lista -> lista.filter { it.natureza == Natureza.RECEITA } }.collect { emit(it) }
    }

    override fun salvar(hid: String, lancamento: Lancamento, aoFalhar: () -> Unit) {
        if (recusar) aoFalhar() else salvos += hid to lancamento
    }

    override fun editarPrevisto(hid: String, previsto: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        editados += hid to previsto
        respostasDaEdicao += aoTerminar
    }

    override fun confirmar(hid: String, previsto: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        confirmados += hid to previsto
        respostasDoConfirmar += aoTerminar
    }

    override fun apagar(hid: String, id: String, aoFalhar: () -> Unit) {
        if (recusar) aoFalhar() else apagados += hid to id
    }

    override fun darBaixa(hid: String, previsto: Lancamento, doBanco: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        baixas += Triple(hid, previsto, doBanco)
        respostasDasBaixas += aoTerminar
    }

    override fun desfazerBaixa(hid: String, previsto: Lancamento, doBanco: Lancamento, aoFalhar: () -> Unit) {
        if (recusar) aoFalhar() else baixasDesfeitas += Triple(hid, previsto, doBanco)
    }
}

/** As compras, as mesmas para todas as casas. */
internal class CompraRepositoryFalso : CompraRepository {
    val lista = MutableStateFlow<List<Compra>>(emptyList())
    val salvas = mutableListOf<Pair<String, Compra>>()
    val apagadas = mutableListOf<Pair<String, String>>()
    /** A casa, a prevista e a compra do aviso. */
    val confirmadas = mutableListOf<Triple<String, Compra, Compra>>()
    val confirmadasDesfeitas = mutableListOf<Triple<String, Compra, Compra>>()
    /** O que cada confirmação espera do servidor, na ordem delas. */
    val respostasDasConfirmadas = mutableListOf<(FalhaNoPrevisto?) -> Unit>()
    /** Os ids das salvas só se ainda estão no servidor. */
    val existentes = mutableListOf<String>()
    /** Os ids das salvas sem mexer no estorno do servidor. */
    val comOEstornoDoServidor = mutableListOf<String>()
    var recusar = false
    var falharLeitura = false

    override fun todas(hid: String): Flow<List<Compra>> = flow {
        if (falharLeitura) throw IllegalStateException("leitura falhou")
        lista.collect { emit(it) }
    }

    override fun salvar(hid: String, compra: Compra, existente: Boolean, manterEstorno: Boolean, aoFalhar: () -> Unit) {
        if (recusar) return aoFalhar()
        salvas += hid to compra
        if (existente) existentes += compra.id
        if (manterEstorno) comOEstornoDoServidor += compra.id
    }

    override fun apagar(hid: String, id: String, aoFalhar: () -> Unit) {
        if (recusar) aoFalhar() else apagadas += hid to id
    }

    override fun confirmarPrevista(hid: String, prevista: Compra, doBanco: Compra, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        confirmadas += Triple(hid, prevista, doBanco)
        respostasDasConfirmadas += aoTerminar
    }

    override fun desfazerPrevista(hid: String, prevista: Compra, doBanco: Compra, aoFalhar: () -> Unit) {
        if (recusar) aoFalhar() else confirmadasDesfeitas += Triple(hid, prevista, doBanco)
    }
}

/** As âncoras, as mesmas para todas as casas. */
internal class AncoraRepositoryFalso : AncoraRepository {
    val lista = MutableStateFlow<List<Ancora>>(emptyList())
    val gravadas = mutableListOf<Pair<String, List<Ancora>>>()
    var recusar = false

    override fun todas(hid: String): Flow<List<Ancora>> = lista

    override fun gravar(hid: String, ancoras: List<Ancora>, aoFalhar: () -> Unit) {
        if (recusar) aoFalhar() else gravadas += hid to ancoras
    }
}

/** As recorrências, as mesmas para todas as casas. A geração fica pendente até o teste terminá-la. */
internal class RecorrenciaRepositoryFalso : RecorrenciaRepository {
    data class Geracao(val hid: String, val id: String, val contas: List<Conta>, val hoje: LocalDate, val aoTerminar: () -> Unit)

    val lista = MutableStateFlow<List<Recorrencia>>(emptyList())
    val geracoes = mutableListOf<Geracao>()
    var falharLeitura = false

    override fun todas(hid: String): Flow<List<Recorrencia>> = flow {
        if (falharLeitura) throw IllegalStateException("leitura falhou")
        lista.collect { emit(it) }
    }

    override fun salvar(hid: String, recorrencia: Recorrencia, hoje: LocalDate, aoFalhar: (FalhaAoSalvar) -> Unit) = Unit

    override fun gerar(hid: String, id: String, contas: List<Conta>, hoje: LocalDate, aoTerminar: () -> Unit) {
        geracoes += Geracao(hid, id, contas, hoje, aoTerminar)
    }
}
