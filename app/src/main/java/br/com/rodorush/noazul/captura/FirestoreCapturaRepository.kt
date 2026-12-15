package br.com.rodorush.noazul.captura

import br.com.rodorush.customlogs.Log
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import java.util.Date

/** [CapturaRepository] em `households/{hid}/captures`, com os campos que `firestore.rules` aceita. */
class FirestoreCapturaRepository(private val db: FirebaseFirestore) : CapturaRepository {

    override fun gravar(hid: String, captura: Captura) {
        val dados = buildMap {
            put("pacote", captura.pacote)
            captura.titulo?.let { put("titulo", it) }
            put("texto", captura.texto)
            captura.canal?.let { put("canal", it) }
            put("postedAt", Timestamp(Date(captura.postedAtMillis)))
            put("userId", captura.userId)
            put("status", captura.status)
        }
        db.collection("households").document(hid).collection("captures").add(dados)
            .addOnFailureListener { e ->
                // Só o tipo e o código: a captura carrega texto de notificação.
                val codigo = (e as? FirebaseFirestoreException)?.code?.name ?: "-"
                Log.w(TAG, "gravar: falhou (${e::class.java.simpleName}, $codigo)")
            }
    }

    private companion object {
        const val TAG = "FirestoreCapturaRepo"
    }
}
