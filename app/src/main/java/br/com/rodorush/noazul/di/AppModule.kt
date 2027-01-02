package br.com.rodorush.noazul.di

import androidx.credentials.CredentialManager
import br.com.rodorush.noazul.BuildConfig
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.FirebaseAuthRepository
import br.com.rodorush.noazul.cadastro.CadastroRepository
import br.com.rodorush.noazul.cadastro.FirestoreCadastroRepository
import br.com.rodorush.noazul.caixadeentrada.CaixaDeEntradaRepository
import br.com.rodorush.noazul.caixadeentrada.FirestoreCaixaDeEntradaRepository
import br.com.rodorush.noazul.captura.Allowlist
import br.com.rodorush.noazul.captura.CapturaRepository
import br.com.rodorush.noazul.captura.Coletor
import br.com.rodorush.noazul.captura.FirestoreCapturaRepository
import br.com.rodorush.noazul.captura.PermissoesColetor
import br.com.rodorush.noazul.captura.PermissoesColetorAndroid
import br.com.rodorush.noazul.casa.CasaRepository
import br.com.rodorush.noazul.casa.FirestoreCasaRepository
import br.com.rodorush.noazul.fatura.CompraRepository
import br.com.rodorush.noazul.fatura.FirestoreCompraRepository
import br.com.rodorush.noazul.fluxo.AncoraRepository
import br.com.rodorush.noazul.fluxo.FirestoreAncoraRepository
import br.com.rodorush.noazul.lancamento.FirestoreLancamentoRepository
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.recorrencia.FirestoreRecorrenciaRepository
import br.com.rodorush.noazul.recorrencia.RecorrenciaRepository
import br.com.rodorush.noazul.ui.SessaoViewModel
import br.com.rodorush.noazul.ui.cadastros.CadastrosViewModel
import br.com.rodorush.noazul.ui.caixadeentrada.CaixaDeEntradaViewModel
import br.com.rodorush.noazul.ui.coletor.ColetorViewModel
import br.com.rodorush.noazul.ui.lancamentos.LancamentosViewModel
import br.com.rodorush.noazul.ui.login.LoginViewModel
import br.com.rodorush.noazul.ui.patrimonio.PatrimonioViewModel
import br.com.rodorush.noazul.ui.recorrencias.RecorrenciasViewModel
import br.com.rodorush.noazul.ui.relatorios.RelatoriosViewModel
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import org.koin.android.ext.koin.androidContext
import org.koin.core.module.dsl.viewModel
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

val appModule = module {
    single { FirebaseAuth.getInstance() }
    single { CredentialManager.create(androidContext()) }
    single<AuthRepository> { FirebaseAuthRepository(get(), get()) }

    single { FirebaseFirestore.getInstance() }
    single<CasaRepository> { FirestoreCasaRepository(get<FirebaseFirestore>()) }
    single<CapturaRepository> { FirestoreCapturaRepository(get()) }
    single<CadastroRepository> { FirestoreCadastroRepository(get()) }
    single<LancamentoRepository> { FirestoreLancamentoRepository(get()) }
    single<AncoraRepository> { FirestoreAncoraRepository(get()) }
    single<RecorrenciaRepository> { FirestoreRecorrenciaRepository(get()) }
    single<CompraRepository> { FirestoreCompraRepository(get()) }
    single<CaixaDeEntradaRepository> { FirestoreCaixaDeEntradaRepository(get()) }
    single<PermissoesColetor> { PermissoesColetorAndroid(androidContext()) }
    // single: a memória das notificações repetidas vive enquanto o processo vive.
    single { Coletor(Allowlist.doBuild(BuildConfig.DEBUG), get(), get(), get()) }

    viewModelOf(::SessaoViewModel)
    viewModelOf(::LoginViewModel)
    viewModelOf(::ColetorViewModel)
    viewModel { CadastrosViewModel(get(), get(), get(), get(), get()) }
    viewModel { PatrimonioViewModel(get(), get(), get(), get(), get()) }
    // Sem o viewModelOf: o dia de hoje fica no valor padrão do construtor.
    viewModel { LancamentosViewModel(get(), get(), get(), get(), get(), get(), get(), get()) }
    viewModel { RelatoriosViewModel(get(), get(), get(), get(), get(), get(), get()) }
    viewModel { RecorrenciasViewModel(get(), get(), get(), get()) }
    viewModel { CaixaDeEntradaViewModel(get(), get(), get(), get(), get(), get()) }
}
