package br.com.rodorush.noazul.fatura

import br.com.rodorush.customlogs.Log
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.camposDoPush
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.SetOptions
import java.time.LocalDate
import java.time.format.DateTimeParseException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

/**
 * [CompraRepository] em `households/{hid}/purchases`, com os campos que `firestore.rules` aceita. A
 * data vai como "AAAA-MM-DD".
 */
class FirestoreCompraRepository(private val db: FirebaseFirestore) : CompraRepository {

    override fun todas(hid: String): Flow<List<Compra>> = callbackFlow {
        // A coleção inteira: a parcela de uma compra antiga ainda cai na fatura de hoje.
        val registro = colecao(hid).addSnapshotListener { snapshot, erro ->
            if (erro != null) {
                Log.w(TAG, "todas: falhou (${codigo(erro)})")
                close(erro)
                return@addSnapshotListener
            }
            if (snapshot != null) trySend(snapshot.documents.mapNotNull(::compraDe))
        }
        awaitClose { registro.remove() }
    }

    override fun salvar(hid: String, compra: Compra, aoFalhar: () -> Unit) {
        val compras = colecao(hid)
        val ref = if (compra.id.isEmpty()) compras.document() else compras.document(compra.id)
        val tarefa = if (compra.origem == Origem.CAPTURA) {
            // A do push muda só a categoria. Com merge, a mesma gravação troca a categoria da que existe
            // e recria a apagada, no desfazer.
            ref.set(camposDoPush(camposDaCompra(compra)), SetOptions.merge())
        } else {
            // Sem merge: o documento inteiro é trocado, e tirar a categoria funciona.
            ref.set(camposDaCompra(compra))
        }
        tarefa.addOnFailureListener { e ->
            // Só o tipo e o código: a compra carrega valores e descrições da família.
            Log.w(TAG, "salvar: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
    }

    override fun apagar(hid: String, id: String, aoFalhar: () -> Unit) {
        colecao(hid).document(id).delete().addOnFailureListener { e ->
            Log.w(TAG, "apagar: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
    }

    private fun colecao(hid: String): CollectionReference = colecaoDeCompras(db, hid)

    private fun codigo(e: Exception) = (e as? FirebaseFirestoreException)?.code?.name ?: "-"

    private companion object {
        const val TAG = "FirestoreCompraRepo"
    }
}

/** A compra do documento, ou `null` se ele não existe ou se algum campo obrigatório falta ou não é reconhecido. */
internal fun compraDe(d: DocumentSnapshot): Compra? {
    if (!d.exists()) return null
    val data = try {
        LocalDate.parse(d.getString("data") ?: return null)
    } catch (_: DateTimeParseException) {
        return null
    }
    return Compra(
        id = d.id,
        cartao = d.getString("cartao") ?: return null,
        data = data,
        descricao = d.getString("descricao") ?: return null,
        valorCentavos = d.getLong("valorCentavos") ?: return null,
        parcelas = d.getLong("parcelas")?.toInt() ?: return null,
        categoria = d.getString("categoria"),
        origem = Origem.de(d.getString("origem")) ?: return null,
        captura = d.getString("captura"),
    )
}

/**
 * Os campos da compra, como `firestore.rules` aceita. Sem o id, que é o do documento, e sem a categoria
 * `null`: gravado sem merge, o documento perde a categoria tirada.
 */
internal fun camposDaCompra(c: Compra): Map<String, Any> = buildMap {
    put("cartao", c.cartao)
    put("data", c.data.toString())
    put("descricao", c.descricao)
    put("valorCentavos", c.valorCentavos)
    put("parcelas", c.parcelas.toLong())
    put("origem", c.origem.valor)
    c.categoria?.let { put("categoria", it) }
    c.captura?.let { put("captura", it) }
}

/** `households/{hid}/purchases`, onde ficam as compras no cartão da casa [hid]. */
internal fun colecaoDeCompras(db: FirebaseFirestore, hid: String): CollectionReference =
    db.collection("households").document(hid).collection("purchases")
