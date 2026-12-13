package br.com.rodorush.noazul.casa

import br.com.rodorush.customlogs.Log
import com.google.firebase.firestore.FirebaseFirestore
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.tasks.await

/**
 * [CasaRepository] em `households`, pela consulta `memberIds array-contains uid`, a única que
 * `firestore.rules` libera. A casa achada fica em memória pelo resto do processo; a ausência não,
 * para a casa criada depois aparecer sem reiniciar o app.
 */
class FirestoreCasaRepository(private val db: FirebaseFirestore) : CasaRepository {

    private val conhecidas = ConcurrentHashMap<String, String>()

    override suspend fun casaDe(uid: String): String? {
        conhecidas[uid]?.let { return it }
        val hid = try {
            db.collection("households")
                .whereArrayContains("memberIds", uid)
                .limit(1)
                .get()
                .await()
                .documents
                .firstOrNull()
                ?.id
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "casaDe: falhou (${e::class.java.simpleName})")
            null
        }
        hid?.let { conhecidas[uid] = it }
        return hid
    }

    private companion object {
        const val TAG = "FirestoreCasaRepo"
    }
}
