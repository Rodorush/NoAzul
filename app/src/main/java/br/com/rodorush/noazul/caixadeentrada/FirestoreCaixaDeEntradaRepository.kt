package br.com.rodorush.noazul.caixadeentrada

import br.com.rodorush.customlogs.Log
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.camposDaCompra
import br.com.rodorush.noazul.fatura.colecaoDeCompras
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.camposDoLancamento
import br.com.rodorush.noazul.lancamento.colecaoDeLancamentos
import com.google.android.gms.tasks.Task
import com.google.firebase.Timestamp
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

/**
 * [CaixaDeEntradaRepository] em `households/{hid}/captures`, com as mudanças de status que
 * `firestore.rules` aceita do cliente (`resolveCaptura`).
 */
class FirestoreCaixaDeEntradaRepository(private val db: FirebaseFirestore) : CaixaDeEntradaRepository {

    // Sem orderBy: o filtro num campo com a ordem em outro pediria um índice composto.
    override fun pendentes(hid: String): Flow<List<Pendente>> = callbackFlow {
        val consulta = capturas(hid).whereIn(STATUS, StatusPendente.entries.map { it.valor })
        val registro = consulta.addSnapshotListener { snapshot, erro ->
            if (erro != null) {
                Log.w(TAG, "pendentes: falhou (${codigo(erro)})")
                close(erro)
                return@addSnapshotListener
            }
            if (snapshot != null) {
                trySend(snapshot.documents.mapNotNull(::pendenteDe).sortedByDescending { it.postedAt })
            }
        }
        awaitClose { registro.remove() }
    }

    override fun lancar(hid: String, captura: Pendente, lancamento: Lancamento, aoFalhar: () -> Unit) {
        val campos = camposDoLancamento(lancamento.copy(id = captura.idDoLancamento, origem = Origem.MANUAL))
        lancarEm(hid, captura, colecaoDeLancamentos(db, hid), campos, aoFalhar)
    }

    override fun lancarCompra(hid: String, captura: Pendente, compra: Compra, aoFalhar: () -> Unit) {
        val campos = camposDaCompra(compra.copy(id = captura.idDoLancamento, origem = Origem.MANUAL))
        lancarEm(hid, captura, colecaoDeCompras(db, hid), campos, aoFalhar)
    }

    override fun descartar(hid: String, captura: Pendente, aoFalhar: () -> Unit) {
        val mudanca = mapOf(STATUS to IGNORADA, MOTIVO to DESCARTADA, EXPIRA_EM to Timestamp(captura.expiraEm))
        avisarFalha("descartar", capturas(hid).document(captura.id).update(mudanca), aoFalhar)
    }

    override fun devolver(hid: String, captura: Pendente, aoFalhar: () -> Unit) {
        val mudanca = mapOf(
            STATUS to captura.status.valor,
            MOTIVO to (captura.motivo?.valor ?: FieldValue.delete()),
            EXPIRA_EM to FieldValue.delete(),
        )
        avisarFalha("devolver", capturas(hid).document(captura.id).update(mudanca), aoFalhar)
    }

    override fun lerDeNovo(hid: String, id: String, aoFalhar: () -> Unit) {
        val mudanca = mapOf(STATUS to NOVA, MOTIVO to FieldValue.delete())
        avisarFalha("lerDeNovo", capturas(hid).document(id).update(mudanca), aoFalhar)
    }

    /** Grava [campos] no documento `cap-{captura}` de [colecao] e marca a captura como lançada, num lote só. */
    private fun lancarEm(hid: String, captura: Pendente, colecao: CollectionReference, campos: Map<String, Any>, aoFalhar: () -> Unit) {
        val destino = colecao.document(captura.idDoLancamento)
        val lote = db.batch()
            .set(destino, campos)
            .update(
                capturas(hid).document(captura.id),
                mapOf(STATUS to LANCADA, LANCAMENTO to "${colecao.id}/${destino.id}", MOTIVO to FieldValue.delete()),
            )
        avisarFalha("lancar", lote.commit(), aoFalhar)
    }

    private fun avisarFalha(nome: String, tarefa: Task<Void>, aoFalhar: () -> Unit) {
        tarefa.addOnFailureListener { e ->
            // Só o tipo e o código: a captura carrega texto de notificação.
            Log.w(TAG, "$nome: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
    }

    private fun capturas(hid: String): CollectionReference =
        db.collection("households").document(hid).collection("captures")

    private fun codigo(e: Exception) = (e as? FirebaseFirestoreException)?.code?.name ?: "-"

    private companion object {
        const val TAG = "FirestoreCaixaRepo"
        const val STATUS = "status"
        const val MOTIVO = "motivo"
        const val LANCAMENTO = "lancamento"
        const val EXPIRA_EM = "expiraEm"
        const val NOVA = "nova"
        const val LANCADA = "lancada"
        const val IGNORADA = "ignorada"
        const val DESCARTADA = "descartada"
    }
}

/** A captura pendente do documento, ou `null` se ela não está pendente ou se falta algum campo obrigatório. */
internal fun pendenteDe(d: DocumentSnapshot): Pendente? {
    if (!d.exists()) return null
    val status = StatusPendente.de(d.getString("status")) ?: return null
    return Pendente(
        id = d.id,
        pacote = d.getString("pacote") ?: return null,
        titulo = d.getString("titulo"),
        texto = d.getString("texto") ?: return null,
        postedAt = d.getTimestamp("postedAt")?.toInstant() ?: return null,
        status = status,
        motivo = if (status == StatusPendente.SEM_CADASTRO) MotivoSemCadastro.de(d.getString("motivo")) else null,
    )
}
