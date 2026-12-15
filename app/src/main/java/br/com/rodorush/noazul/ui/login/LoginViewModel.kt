package br.com.rodorush.noazul.ui.login

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.customlogs.Log
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.auth.CredencialGoogle
import br.com.rodorush.noazul.auth.LoginCanceladoException
import br.com.rodorush.noazul.auth.SemContaGoogleException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface EstadoLogin {
    data object Ocioso : EstadoLogin
    data object Entrando : EstadoLogin
    data class Falhou(val motivo: MotivoFalha) : EstadoLogin
}

enum class MotivoFalha { SEM_CONTA_GOOGLE, ERRO }

/**
 * Login com Google. Ao dar certo, o estado volta a [EstadoLogin.Ocioso] e quem troca de tela
 * é o [AuthRepository.usuario], observado pela MainActivity.
 */
class LoginViewModel(private val auth: AuthRepository) : ViewModel() {

    private val _estado = MutableStateFlow<EstadoLogin>(EstadoLogin.Ocioso)
    val estado: StateFlow<EstadoLogin> = _estado.asStateFlow()

    /** Abre o seletor de contas e entra com a conta escolhida. Ignorado enquanto já está entrando. */
    fun entrar(credencial: CredencialGoogle) {
        if (_estado.value == EstadoLogin.Entrando) return
        _estado.value = EstadoLogin.Entrando
        viewModelScope.launch {
            _estado.value = try {
                auth.entrarComGoogle(credencial.obterIdToken())
                EstadoLogin.Ocioso
            } catch (e: CancellationException) {
                throw e
            } catch (_: LoginCanceladoException) {
                EstadoLogin.Ocioso
            } catch (_: SemContaGoogleException) {
                EstadoLogin.Falhou(MotivoFalha.SEM_CONTA_GOOGLE)
            } catch (e: Exception) {
                // Só o tipo: a mensagem de exceção de login pode trazer dado da conta.
                Log.w(TAG, "entrar: falhou (${e::class.java.simpleName})")
                EstadoLogin.Falhou(MotivoFalha.ERRO)
            }
        }
    }

    private companion object {
        const val TAG = "LoginViewModel"
    }
}
