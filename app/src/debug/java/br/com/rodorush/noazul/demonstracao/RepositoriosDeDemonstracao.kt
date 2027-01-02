package br.com.rodorush.noazul.demonstracao

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.cadastro.Cadastro
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.caixadeentrada.CaixaDeEntradaRepository
import br.com.rodorush.noazul.caixadeentrada.Pendente
import br.com.rodorush.noazul.captura.PermissoesColetor
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.CompraRepository
import br.com.rodorush.noazul.fatura.comPrevista
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.comBaixa
import br.com.rodorush.noazul.lancamento.confirmado
import br.com.rodorush.noazul.recorrencia.FalhaAoSalvar
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.RecorrenciaRepository
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomeDeLugar
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import org.koin.core.module.Module
import org.koin.dsl.module

/**
 * Os repositórios do app trocados pelos da [casa] inventada, para entrar depois do `appModule`, que
 * eles substituem. Os lançamentos, as compras, as âncoras, as categorias e os nomes dos lugares mudam só na memória, até a
 * demonstração fechar, para o app se testar no aparelho sem tocar na casa do casal. O resto é só de leitura: salvar, apagar e
 * sair não mudam nada. Nada chega ao Firebase.
 */
internal fun moduloDeDemonstracao(casa: CasaDeDemonstracao): Module = module {
    single<AuthRepository> { AuthDeDemonstracao() }
    single<CasaRepository> { CasaUnica() }
    single<PermissoesColetor> { TudoLiberado() }
    single<CadastroRepository> { CadastrosDeDemonstracao(casa) }
    single<LancamentoRepository> { LancamentosDeDemonstracao(casa) }
    single<AncoraRepository> { AncorasDeDemonstracao(casa) }
    single<RecorrenciaRepository> { RecorrenciasDeDemonstracao(casa) }
    single<CompraRepository> { ComprasDeDemonstracao(casa) }
    single<CaixaDeEntradaRepository> { CaixaDeEntradaDeDemonstracao(casa) }
}

private class AuthDeDemonstracao : AuthRepository {
    override val usuario = MutableStateFlow<Usuario?>(Usuario(uid = CasaDeDemonstracao.ANA, nome = "Ana"))
    override suspend fun entrarComGoogle(idToken: String) = Unit
    override suspend fun sair() = Unit
}

private class CasaUnica : CasaRepository {
    override suspend fun casaDe(uid: String) = "demonstracao"
}

private class TudoLiberado : PermissoesColetor {
    override fun acessoNotificacoes() = true
    override fun bateriaSemRestricao() = true
}

private class CadastrosDeDemonstracao(private val casa: CasaDeDemonstracao) : CadastroRepository {
    private val categorias = MutableStateFlow(casa.cadastros.categorias)
    private val nomes = MutableStateFlow(casa.cadastros.nomes)
    private var novas = 0

    override fun pessoas(hid: String) = flowOf(casa.cadastros.pessoas)
    override fun contas(hid: String) = flowOf(casa.cadastros.contas)
    override fun cartoes(hid: String) = flowOf(casa.cadastros.cartoes)
    override fun categorias(hid: String): Flow<List<Categoria>> = categorias

    override fun salvar(hid: String, cadastro: Cadastro, aoFalhar: () -> Unit): String {
        if (cadastro !is Categoria) return cadastro.id
        val gravada = if (cadastro.id.isEmpty()) cadastro.copy(id = "categoria-${++novas}") else cadastro
        categorias.update { lista -> lista.filter { it.id != gravada.id } + gravada }
        return gravada.id
    }

    override fun nomesDosLugares(hid: String): Flow<NomesDosLugares> = nomes

    override fun darNome(hid: String, mudanca: MudancaDeNome, aoFalhar: () -> Unit) = nomes.update { dados ->
        val outros = dados.nomes.filter { it.lugar != mudanca.lugar }
        NomesDosLugares(outros + listOfNotNull(mudanca.nome?.let { NomeDeLugar(mudanca.lugar, it) }))
    }
}

private class LancamentosDeDemonstracao(casa: CasaDeDemonstracao) : LancamentoRepository {
    private val lancamentos = MutableStateFlow(casa.lancamentos)
    private var novos = 0

    override fun doMes(hid: String, mes: YearMonth) = filtrados { YearMonth.from(it.data) == mes }
    override fun depoisDe(hid: String, data: LocalDate) = filtrados { it.data.isAfter(data) }
    override fun previstos(hid: String) = filtrados { it.status == StatusLancamento.PREVISTO }
    override fun todos(hid: String) = filtrados { true }
    override fun faturas(hid: String) = filtrados { it.natureza == Natureza.FATURA && it.cartao != null }
    override fun comCategoria(hid: String) = filtrados { it.categoria != null }
    override fun receitas(hid: String) = filtrados { it.natureza == Natureza.RECEITA }

    override fun salvar(hid: String, lancamento: Lancamento, aoFalhar: () -> Unit) {
        gravar(if (lancamento.id.isEmpty()) lancamento.copy(id = "novo-${++novos}") else lancamento)
    }

    override fun editarPrevisto(hid: String, previsto: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        gravar(previsto)
        aoTerminar(null)
    }

    override fun confirmar(hid: String, previsto: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        gravar(confirmado(previsto))
        aoTerminar(null)
    }

    override fun apagar(hid: String, id: String, aoFalhar: () -> Unit) =
        lancamentos.update { lista -> lista.filter { it.id != id } }

    override fun darBaixa(hid: String, previsto: Lancamento, doBanco: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        trocar(listOf(previsto.id, doBanco.id), listOf(comBaixa(previsto, doBanco)))
        aoTerminar(null)
    }

    override fun desfazerBaixa(hid: String, previsto: Lancamento, doBanco: Lancamento, aoFalhar: () -> Unit) =
        trocar(listOf(previsto.id), listOf(previsto, doBanco))

    /** Como no Firestore, o que já existe não sai do lugar entre os do mesmo dia. */
    private fun gravar(lancamento: Lancamento) = lancamentos.update { lista ->
        if (lista.none { it.id == lancamento.id }) lista + lancamento else lista.map { if (it.id == lancamento.id) lancamento else it }
    }

    private fun trocar(saem: List<String>, entram: List<Lancamento>) =
        lancamentos.update { lista -> lista.filter { it.id !in saem } + entram }

    private fun filtrados(quais: (Lancamento) -> Boolean) = lancamentos.map { lista -> lista.filter(quais).sortedBy { it.data } }
}

private class AncorasDeDemonstracao(casa: CasaDeDemonstracao) : AncoraRepository {
    private val gravadas = MutableStateFlow(casa.ancoras)

    override fun todas(hid: String): Flow<List<Ancora>> = gravadas

    /** Como no Firestore, a âncora da mesma conta no mesmo dia é trocada. */
    override fun gravar(hid: String, ancoras: List<Ancora>, aoFalhar: () -> Unit) {
        val novas = ancoras.map { it.conta to it.data }.toSet()
        gravadas.update { lista -> lista.filter { (it.conta to it.data) !in novas } + ancoras }
    }
}

private class RecorrenciasDeDemonstracao(private val casa: CasaDeDemonstracao) : RecorrenciaRepository {
    override fun todas(hid: String) = flowOf(casa.recorrencias)
    override fun salvar(hid: String, recorrencia: Recorrencia, hoje: LocalDate, aoFalhar: (FalhaAoSalvar) -> Unit) = Unit
    override fun gerar(hid: String, id: String, contas: List<Conta>, hoje: LocalDate, aoTerminar: () -> Unit) = aoTerminar()
}

private class ComprasDeDemonstracao(casa: CasaDeDemonstracao) : CompraRepository {
    private val compras = MutableStateFlow(casa.compras)
    private var novas = 0

    override fun todas(hid: String): Flow<List<Compra>> = compras

    override fun salvar(hid: String, compra: Compra, existente: Boolean, manterEstorno: Boolean, aoFalhar: () -> Unit) {
        val gravada = if (compra.id.isEmpty()) compra.copy(id = "nova-${++novas}") else compra
        compras.update { lista -> lista.filter { it.id != gravada.id } + gravada }
    }

    override fun apagar(hid: String, id: String, aoFalhar: () -> Unit) =
        compras.update { lista -> lista.filter { it.id != id } }

    override fun confirmarPrevista(hid: String, prevista: Compra, doBanco: Compra, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        trocar(tiradas = setOf(prevista.id, doBanco.id), postas = listOf(comPrevista(doBanco, prevista)))
        aoTerminar(null)
    }

    override fun desfazerPrevista(hid: String, prevista: Compra, doBanco: Compra, aoFalhar: () -> Unit) =
        trocar(tiradas = setOf(doBanco.id), postas = listOf(prevista, doBanco))

    private fun trocar(tiradas: Set<String>, postas: List<Compra>) =
        compras.update { lista -> lista.filter { it.id !in tiradas } + postas }
}

private class CaixaDeEntradaDeDemonstracao(casa: CasaDeDemonstracao) : CaixaDeEntradaRepository {
    private val naCaixa = MutableStateFlow(casa.pendentes)

    override fun pendentes(hid: String): Flow<List<Pendente>> = naCaixa
    override fun lancar(hid: String, captura: Pendente, lancamento: Lancamento, aoFalhar: () -> Unit) = Unit
    override fun lancarCompra(hid: String, captura: Pendente, compra: Compra, aoFalhar: () -> Unit) = Unit

    override fun descartar(hid: String, captura: Pendente, aoFalhar: () -> Unit) =
        naCaixa.update { lista -> lista.filter { it.id != captura.id } }

    override fun devolver(hid: String, captura: Pendente, aoFalhar: () -> Unit) =
        naCaixa.update { lista -> (lista + captura).sortedByDescending { it.postedAt } }

    override fun lerDeNovo(hid: String, id: String, aoFalhar: () -> Unit) = Unit
}
