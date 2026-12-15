package br.com.rodorush.noazul.auth

import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import br.com.rodorush.noazul.R
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

/**
 * [CredencialGoogle] pelo Credential Manager, com o botão "Fazer login com o Google".
 *
 * @param activityContext contexto de uma Activity: o seletor é aberto sobre ela.
 */
class CredencialGoogleAndroid(private val activityContext: Context) : CredencialGoogle {

    override suspend fun obterIdToken(): String {
        // default_web_client_id é gerado pelo plugin google-services a partir do google-services.json.
        val opcao = GetSignInWithGoogleOption.Builder(
            activityContext.getString(R.string.default_web_client_id)
        ).build()
        val pedido = GetCredentialRequest.Builder().addCredentialOption(opcao).build()

        val resposta = try {
            CredentialManager.create(activityContext).getCredential(activityContext, pedido)
        } catch (e: GetCredentialCancellationException) {
            throw LoginCanceladoException(e)
        } catch (e: NoCredentialException) {
            throw SemContaGoogleException(e)
        }

        val credencial = resposta.credential
        check(
            credencial is CustomCredential &&
                credencial.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
        ) { "Tipo de credencial inesperado: ${credencial.type}" }
        return GoogleIdTokenCredential.createFrom(credencial.data).idToken
    }
}
