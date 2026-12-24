package br.com.rodorush.noazul.demonstracao

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.Usuario
import br.com.rodorush.noazul.cadastro.Cadastro
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.caixadeentrada.CaixaDeEntradaRepository
import br.com.rodorush.noazul.caixadeentrada.Pendente
import br.com.rodorush.noazul.captura.PermissoesColetor
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.CompraRepository
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.recorrencia.FalhaAoSalvar
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.RecorrenciaRepository
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flowOf
import org.koin.core.module.Module
import org.koin.dsl.module

/**
 * Os repositórios do app trocados pelos da [casa] inventada, para entrar depois do `appModule`, que
 * eles substituem. São só de leitura: salvar, apagar e sair não mudam nada, e nada chega ao Firebase.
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
    override fun pessoas(hid: String) = flowOf(casa.cadastros.pessoas)
    override fun contas(hid: String) = flowOf(casa.cadastros.contas)
    override fun cartoes(hid: String) = flowOf(casa.cadastros.cartoes)
    override fun categorias(hid: String) = flowOf(casa.cadastros.categorias)
    override fun salvar(hid: String, cadastro: Cadastro, aoFalhar: () -> Unit) = Unit
}

private class LancamentosDeDemonstracao(casa: CasaDeDemonstracao) : LancamentoRepository {
    private val lancamentos = casa.lancamentos.sortedBy { it.data }

    override fun doMes(hid: String, mes: YearMonth) = flowOf(lancamentos.filter { YearMonth.from(it.data) == mes })
    override fun depoisDe(hid: String, data: LocalDate) = flowOf(lancamentos.filter { it.data.isAfter(data) })
    override fun previstos(hid: String) = flowOf(lancamentos.filter { it.status == StatusLancamento.PREVISTO })
    override fun faturas(hid: String) = flowOf(lancamentos.filter { it.natureza == Natureza.FATURA && it.cartao != null })
    override fun salvar(hid: String, lancamento: Lancamento, aoFalhar: () -> Unit) = Unit
    override fun apagar(hid: String, id: String, aoFalhar: () -> Unit) = Unit
}

private class AncorasDeDemonstracao(private val casa: CasaDeDemonstracao) : AncoraRepository {
    override fun todas(hid: String) = flowOf(casa.ancoras)
    override fun gravar(hid: String, ancoras: List<Ancora>, aoFalhar: () -> Unit) = Unit
}

private class RecorrenciasDeDemonstracao(private val casa: CasaDeDemonstracao) : RecorrenciaRepository {
    override fun todas(hid: String) = flowOf(casa.recorrencias)
    override fun salvar(hid: String, recorrencia: Recorrencia, hoje: LocalDate, aoFalhar: (FalhaAoSalvar) -> Unit) = Unit
    override fun gerar(hid: String, id: String, contas: List<Conta>, hoje: LocalDate, aoTerminar: () -> Unit) = aoTerminar()
}

private class ComprasDeDemonstracao(private val casa: CasaDeDemonstracao) : CompraRepository {
    override fun todas(hid: String) = flowOf(casa.compras)
    override fun salvar(hid: String, compra: Compra, aoFalhar: () -> Unit) = Unit
    override fun apagar(hid: String, id: String, aoFalhar: () -> Unit) = Unit
}

private class CaixaDeEntradaDeDemonstracao(private val casa: CasaDeDemonstracao) : CaixaDeEntradaRepository {
    override fun pendentes(hid: String) = flowOf(casa.pendentes)
    override fun lancar(hid: String, captura: Pendente, lancamento: Lancamento, aoFalhar: () -> Unit) = Unit
    override fun lancarCompra(hid: String, captura: Pendente, compra: Compra, aoFalhar: () -> Unit) = Unit
    override fun descartar(hid: String, captura: Pendente, aoFalhar: () -> Unit) = Unit
    override fun lerDeNovo(hid: String, id: String, aoFalhar: () -> Unit) = Unit
}
