package br.com.rodorush.noazul.fluxo

import br.com.rodorush.customlogs.Log
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import java.time.LocalDate
import java.time.format.DateTimeParseException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

/**
 * [AncoraRepository] em `households/{hid}/anchors`, com os campos que `firestore.rules` aceita. O id
 * junta a conta e a data, `conta-{id}-AAAA-MM-DD`, ou `caixa-AAAA-MM-DD` no caixa todo: uma âncora
 * por conta por dia.
 */
class FirestoreAncoraRepository(private val db: FirebaseFirestore) : AncoraRepository {

    override fun todas(hid: String): Flow<List<Ancora>> = callbackFlow {
        // A coleção inteira: são poucas, uma por conta a cada conferência.
        val registro = colecao(hid).addSnapshotListener { snapshot, erro ->
            if (erro != null) {
                Log.w(TAG, "todas: falhou (${codigo(erro)})")
                close(erro)
                return@addSnapshotListener
            }
            if (snapshot != null) trySend(snapshot.documents.mapNotNull(::ler))
        }
        awaitClose { registro.remove() }
    }

    override fun gravar(hid: String, ancoras: List<Ancora>, aoFalhar: () -> Unit) {
        val lote = db.batch()
        for (ancora in ancoras) {
            val data = ancora.data.toString()
            val conta = ancora.conta
            val campos = buildMap<String, Any> {
                put(DATA, data)
                put(VALOR, ancora.valorCentavos)
                if (conta != null) put(CONTA, conta)
            }
            val id = if (conta == null) "$PREFIXO_CAIXA$data" else "$PREFIXO_CONTA$conta-$data"
            lote.set(colecao(hid).document(id), campos)
        }
        lote.commit().addOnFailureListener { e ->
            // Só o tipo e o código: a âncora é o saldo da família.
            Log.w(TAG, "gravar: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
    }

    /** A âncora do documento, ou `null` se a data ou o valor faltam ou não são reconhecidos. */
    private fun ler(d: DocumentSnapshot): Ancora? {
        val data = try {
            LocalDate.parse(d.getString(DATA) ?: return null)
        } catch (_: DateTimeParseException) {
            return null
        }
        return Ancora(conta = d.getString(CONTA), data = data, valorCentavos = d.getLong(VALOR) ?: return null)
    }

    private fun colecao(hid: String): CollectionReference =
        db.collection("households").document(hid).collection(ANCORAS)

    private fun codigo(e: Exception) = (e as? FirebaseFirestoreException)?.code?.name ?: "-"

    private companion object {
        const val TAG = "FirestoreAncoraRepo"
        const val ANCORAS = "anchors"
        const val PREFIXO_CAIXA = "caixa-"
        const val PREFIXO_CONTA = "conta-"
        const val DATA = "data"
        const val VALOR = "valorCentavos"
        const val CONTA = "conta"
    }
}
