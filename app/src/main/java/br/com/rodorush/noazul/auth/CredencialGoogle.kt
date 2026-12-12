package br.com.rodorush.noazul.auth

/**
 * Seletor de contas do Google. Fica separado do [AuthRepository] porque precisa de uma
 * Activity aberta, e assim o [br.com.rodorush.noazul.ui.login.LoginViewModel] é testado sem Android.
 */
interface CredencialGoogle {

    /**
     * Mostra o seletor e devolve o ID token da conta escolhida.
     *
     * @throws LoginCanceladoException se o usuário fechou o seletor.
     * @throws SemContaGoogleException se o aparelho não tem conta Google.
     */
    suspend fun obterIdToken(): String
}

/** O usuário fechou o seletor de contas. Não é erro: a tela volta ao estado inicial. */
class LoginCanceladoException(cause: Throwable? = null) : Exception(cause)

/** O aparelho não tem nenhuma conta Google para oferecer no seletor. */
class SemContaGoogleException(cause: Throwable? = null) : Exception(cause)
