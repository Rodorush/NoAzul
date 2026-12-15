package br.com.rodorush.noazul.auth

import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import br.com.rodorush.customlogs.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.tasks.await

/**
 * [AuthRepository] sobre o Firebase Auth.
 *
 * @param credentialManager criado com o contexto da aplicação: serve só para limpar a conta
 * escolhida ao sair. O seletor de contas precisa de uma Activity e fica em [CredencialGoogleAndroid].
 */
class FirebaseAuthRepository(
    private val auth: FirebaseAuth,
    private val credentialManager: CredentialManager,
) : AuthRepository {

    private val _usuario = MutableStateFlow(auth.currentUser?.paraUsuario())
    override val usuario: StateFlow<Usuario?> = _usuario.asStateFlow()

    init {
        // Vive o tempo do app (single no Koin), então o listener nunca é removido.
        auth.addAuthStateListener { _usuario.value = it.currentUser?.paraUsuario() }
    }

    override suspend fun entrarComGoogle(idToken: String) {
        auth.signInWithCredential(GoogleAuthProvider.getCredential(idToken, null)).await()
    }

    override suspend fun sair() {
        auth.signOut()
        try {
            credentialManager.clearCredentialState(ClearCredentialStateRequest())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // A sessão já foi encerrada; o pior caso é o próximo login sugerir a mesma conta.
            Log.w(TAG, "sair: falha ao limpar a credencial (${e::class.java.simpleName})")
        }
    }

    private fun FirebaseUser.paraUsuario() = Usuario(uid = uid, nome = displayName)

    private companion object {
        const val TAG = "FirebaseAuthRepository"
    }
}
