package br.com.rodorush.noazul.fatura

import br.com.rodorush.customlogs.Log
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.camposDoPush
import br.com.rodorush.noazul.lancamento.falhaDaTransacao
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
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

    override fun salvar(hid: String, compra: Compra, existente: Boolean, manterEstorno: Boolean, aoFalhar: () -> Unit) {
        val compras = colecao(hid)
        val ref = if (compra.id.isEmpty()) compras.document() else compras.document(compra.id)
        val tarefa = when {
            // O servidor recusa a da compra que saiu, também a que esperou a rede: a prevista confirmada não volta.
            existente -> ref.update(camposParaJuntar(compra, manterEstorno))
            // O desfazer da que se apagou. Com merge, se ela já voltou, só mudam os campos que a regra deixa.
            compra.origem == Origem.CAPTURA -> ref.set(camposParaJuntar(compra, manterEstorno = false), SetOptions.merge())
            else -> ref.set(camposDaCompra(compra))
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

    override fun confirmarPrevista(hid: String, prevista: Compra, doBanco: Compra, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        val refDaPrevista = colecao(hid).document(prevista.id)
        val refDoAviso = colecao(hid).document(doBanco.id)
        db.runTransaction<PassoDaPrevista> { t ->
            // Na transação, toda leitura vem antes da primeira escrita.
            val passo = passoDaPrevista(compraDe(t.get(refDaPrevista)), compraDe(t.get(refDoAviso)), prevista, doBanco)
            if (passo == PassoDaPrevista.GRAVAR) {
                t.update(refDoAviso, camposDaPrevista(comPrevista(doBanco, prevista)))
                t.delete(refDaPrevista)
            }
            passo
        }.addOnSuccessListener { passo ->
            aoTerminar(if (passo == PassoDaPrevista.MUDOU) FalhaNoPrevisto.MUDOU else null)
        }.addOnFailureListener { e ->
            Log.w(TAG, "confirmarPrevista: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoTerminar(falhaDaTransacao(e))
        }
    }

    override fun desfazerPrevista(hid: String, prevista: Compra, doBanco: Compra, aoFalhar: () -> Unit) {
        val refDaPrevista = colecao(hid).document(prevista.id)
        val refDoAviso = colecao(hid).document(doBanco.id)
        db.runTransaction<Unit> { t ->
            val voltou = t.get(refDaPrevista).exists()
            val temAviso = t.get(refDoAviso).exists()
            if (!voltou) {
                t.set(refDaPrevista, camposDaCompra(prevista))
                if (temAviso) t.update(refDoAviso, camposDaPrevista(doBanco))
            }
        }.addOnFailureListener { e ->
            Log.w(TAG, "desfazerPrevista: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
    }

    /** O que a confirmação da prevista muda na compra do aviso: o que [c] tem de categoria e de marca da média. */
    private fun camposDaPrevista(c: Compra): Map<String, Any> = mapOf(
        "categoria" to (c.categoria ?: FieldValue.delete()),
        FORA_DA_MEDIA to if (c.foraDaMedia) true else FieldValue.delete(),
    )

    private fun colecao(hid: String): CollectionReference = colecaoDeCompras(db, hid)

    private fun codigo(e: Exception) = (e as? FirebaseFirestoreException)?.code?.name ?: "-"

    private companion object {
        const val TAG = "FirestoreCompraRepo"
    }
}

private const val ESTORNADA_EM = "estornadaEm"
private const val FORA_DA_MEDIA = "foraDaMedia"
private const val FINAL = "final"
private const val PREVISTA = "prevista"

/** A compra do documento, ou `null` se ele não existe ou se algum campo obrigatório falta ou não é reconhecido. */
internal fun compraDe(d: DocumentSnapshot): Compra? {
    if (!d.exists()) return null
    val data = diaDe(d.getString("data")) ?: return null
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
        estornadaEm = diaDe(d.getString(ESTORNADA_EM)),
        foraDaMedia = d.getBoolean(FORA_DA_MEDIA) ?: false,
        final = d.getString(FINAL),
        prevista = d.getBoolean(PREVISTA) ?: false,
    )
}

/** O dia "AAAA-MM-DD", ou `null` se o [texto] falta ou não é um dia. */
private fun diaDe(texto: String?): LocalDate? = try {
    texto?.let(LocalDate::parse)
} catch (_: DateTimeParseException) {
    null
}

/**
 * Os campos da compra, como `firestore.rules` aceita. Sem o id, que é o do documento, sem a categoria, o final e
 * o estorno `null` e sem a marca da média nem a de prevista `false`: gravado sem merge, o documento perde o que foi
 * tirado.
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
    c.estornadaEm?.let { put(ESTORNADA_EM, it.toString()) }
    if (c.foraDaMedia) put(FORA_DA_MEDIA, true)
    c.final?.let { put(FINAL, it) }
    if (c.prevista) put(PREVISTA, true)
}

/**
 * Os campos da compra para gravar na que já existe: a categoria, o estorno e a marca da média que ela não tem saem do
 * documento. O final e a marca de prevista que ela não tem também, só na lançada à mão: na do push eles são do aviso, e a
 * regra recusa a gravação que mexe neles.
 *
 * @param manterEstorno se o estorno fica de fora, e o do servidor continua como está. Não vale na prevista, que não tem um.
 */
internal fun camposParaJuntar(compra: Compra, manterEstorno: Boolean): Map<String, Any> {
    val campos = camposDaCompra(compra)
    val daManual = if (compra.origem == Origem.MANUAL) setOf(FINAL, PREVISTA) else emptySet()
    val opcionais = setOf("categoria", FORA_DA_MEDIA) + daManual
    return if (manterEstorno && !compra.prevista) camposDoPush(campos - ESTORNADA_EM, opcionais) else camposDoPush(campos, opcionais + ESTORNADA_EM)
}

/** `households/{hid}/purchases`, onde ficam as compras no cartão da casa [hid]. */
internal fun colecaoDeCompras(db: FirebaseFirestore, hid: String): CollectionReference =
    db.collection("households").document(hid).collection("purchases")
