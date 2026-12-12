package br.com.rodorush.noazul.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.Usuario
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** Sessão aberta, para a MainActivity escolher entre o login e o app. */
class SessaoViewModel(private val auth: AuthRepository) : ViewModel() {

    val usuario: StateFlow<Usuario?> = auth.usuario

    fun sair() {
        viewModelScope.launch { auth.sair() }
    }
}
