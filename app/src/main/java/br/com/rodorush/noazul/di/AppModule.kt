package br.com.rodorush.noazul.di

import androidx.credentials.CredentialManager
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.FirebaseAuthRepository
import br.com.rodorush.noazul.ui.SessaoViewModel
import br.com.rodorush.noazul.ui.login.LoginViewModel
import com.google.firebase.auth.FirebaseAuth
import org.koin.android.ext.koin.androidContext
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

val appModule = module {
    single { FirebaseAuth.getInstance() }
    single { CredentialManager.create(androidContext()) }
    single<AuthRepository> { FirebaseAuthRepository(get(), get()) }

    viewModelOf(::SessaoViewModel)
    viewModelOf(::LoginViewModel)
}
