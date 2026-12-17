package br.com.rodorush.noazul.fluxo

import br.com.rodorush.customlogs.Log
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Query
import java.time.LocalDate
import java.time.format.DateTimeParseException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

/**
 * [AncoraRepository] em `households/{hid}/anchors`, com os campos que `firestore.rules` aceita. O id
 * é `caixa-AAAA-MM-DD`, o da data: uma âncora por dia.
 */
class FirestoreAncoraRepository(private val db: FirebaseFirestore) : AncoraRepository {

    override fun ultima(hid: String): Flow<Ancora?> = callbackFlow {
        val registro = colecao(hid)
            .orderBy(DATA, Query.Direction.DESCENDING)
            .limit(1)
            .addSnapshotListener { snapshot, erro ->
                if (erro != null) {
                    Log.w(TAG, "ultima: falhou (${codigo(erro)})")
                    close(erro)
                    return@addSnapshotListener
                }
                if (snapshot != null) trySend(snapshot.documents.firstOrNull()?.let(::ler))
            }
        awaitClose { registro.remove() }
    }

    override fun gravar(hid: String, ancora: Ancora, aoFalhar: () -> Unit) {
        require(ancora.conta == null) { "só a âncora do caixa todo é gravada" }
        val data = ancora.data.toString()
        colecao(hid).document("$PREFIXO$data")
            .set(mapOf(DATA to data, VALOR to ancora.valorCentavos))
            .addOnFailureListener { e ->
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
        return Ancora(conta = null, data = data, valorCentavos = d.getLong(VALOR) ?: return null)
    }

    private fun colecao(hid: String): CollectionReference =
        db.collection("households").document(hid).collection(ANCORAS)

    private fun codigo(e: Exception) = (e as? FirebaseFirestoreException)?.code?.name ?: "-"

    private companion object {
        const val TAG = "FirestoreAncoraRepo"
        const val ANCORAS = "anchors"
        const val PREFIXO = "caixa-"
        const val DATA = "data"
        const val VALOR = "valorCentavos"
    }
}
