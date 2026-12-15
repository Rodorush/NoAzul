package br.com.rodorush.noazul.casa

import br.com.rodorush.customlogs.Log
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Source
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.tasks.await

/** A consulta da casa de um uid, separada do [FirestoreCasaRepository] para o teste dispensar o Firestore. */
internal interface ConsultaCasa {

    /** Id da casa de [uid], ou `null` se ele não está em nenhuma. Com [soCache], lê só o cache local. */
    suspend fun casaDe(uid: String, soCache: Boolean): String?
}

/** [ConsultaCasa] pela consulta `memberIds array-contains uid`, a única que `firestore.rules` libera. */
private class ConsultaCasaFirestore(private val db: FirebaseFirestore) : ConsultaCasa {

    override suspend fun casaDe(uid: String, soCache: Boolean): String? =
        db.collection("households")
            .whereArrayContains("memberIds", uid)
            .limit(1)
            .get(if (soCache) Source.CACHE else Source.DEFAULT)
            .await()
            .documents
            .firstOrNull()
            ?.id
}

/**
 * [CasaRepository] em `households`. Se a consulta falha, como com o processo recém-aberto e a rede
 * ruim, ela se repete só no cache local do Firestore, que guarda a casa desde o primeiro acesso: sem
 * a casa, o coletor perderia a notificação, que não volta a ser entregue. A resposta "sem casa" não
 * vai ao cache. A casa achada fica em memória pelo resto do processo; a ausência não, para a casa
 * criada depois aparecer sem reiniciar o app.
 */
class FirestoreCasaRepository internal constructor(private val consulta: ConsultaCasa) : CasaRepository {

    constructor(db: FirebaseFirestore) : this(ConsultaCasaFirestore(db))

    private val conhecidas = ConcurrentHashMap<String, String>()

    override suspend fun casaDe(uid: String): String? {
        conhecidas[uid]?.let { return it }
        val hid = consultar(uid, soCache = false).getOrElse { consultar(uid, soCache = true).getOrNull() }
        hid?.let { conhecidas[uid] = it }
        return hid
    }

    private suspend fun consultar(uid: String, soCache: Boolean): Result<String?> = try {
        Result.success(consulta.casaDe(uid, soCache))
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w(TAG, "casaDe: falhou ${if (soCache) "no cache" else "no servidor"} (${e::class.java.simpleName})")
        Result.failure(e)
    }

    private companion object {
        const val TAG = "FirestoreCasaRepo"
    }
}
