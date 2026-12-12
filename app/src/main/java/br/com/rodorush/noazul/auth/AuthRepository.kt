package br.com.rodorush.noazul.auth

import kotlinx.coroutines.flow.StateFlow

/** Quem está logado no app. O e-mail fica de fora de propósito, para não vazar em log nem em tela. */
data class Usuario(val uid: String, val nome: String?)

/** Sessão do usuário no Firebase Auth. */
interface AuthRepository {

    /** Usuário logado, ou `null` sem sessão. Muda sozinho ao entrar e ao sair. */
    val usuario: StateFlow<Usuario?>

    /** Abre a sessão a partir do ID token devolvido pelo seletor de contas do Google. */
    suspend fun entrarComGoogle(idToken: String)

    /** Encerra a sessão e esquece a conta escolhida, para o próximo login perguntar de novo. */
    suspend fun sair()
}
