package br.com.rodorush.noazul.lancamento

import br.com.rodorush.customlogs.Log
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Query
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeParseException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.map

/**
 * [LancamentoRepository] em `households/{hid}/transactions`, com os campos que `firestore.rules`
 * aceita. A data vai como "AAAA-MM-DD", e a consulta do mês é um intervalo nesse campo.
 */
class FirestoreLancamentoRepository(private val db: FirebaseFirestore) : LancamentoRepository {

    override fun doMes(hid: String, mes: YearMonth): Flow<List<Lancamento>> = ouvir(
        "doMes",
        colecao(hid)
            .whereGreaterThanOrEqualTo(DATA, mes.atDay(1).toString())
            .whereLessThanOrEqualTo(DATA, mes.atEndOfMonth().toString())
            .orderBy(DATA),
    )

    override fun depoisDe(hid: String, data: LocalDate): Flow<List<Lancamento>> =
        ouvir("depoisDe", colecao(hid).whereGreaterThan(DATA, data.toString()).orderBy(DATA))

    // Sem orderBy: a igualdade num campo com a ordem em outro pediria um índice composto.
    override fun previstos(hid: String): Flow<List<Lancamento>> =
        ouvir("previstos", colecao(hid).whereEqualTo(STATUS, StatusLancamento.PREVISTO.valor)).map { lista ->
            lista.sortedBy { it.data }
        }

    /** Os lançamentos de [consulta], de novo a cada mudança. A falha fecha o fluxo, com [nome] no log. */
    private fun ouvir(nome: String, consulta: Query): Flow<List<Lancamento>> = callbackFlow {
        val registro = consulta.addSnapshotListener { snapshot, erro ->
            if (erro != null) {
                Log.w(TAG, "$nome: falhou (${codigo(erro)})")
                close(erro)
                return@addSnapshotListener
            }
            if (snapshot != null) trySend(snapshot.documents.mapNotNull(::ler))
        }
        awaitClose { registro.remove() }
    }

    override fun salvar(hid: String, lancamento: Lancamento, aoFalhar: () -> Unit) {
        val documentos = colecao(hid)
        val tarefa = if (lancamento.origem == Origem.IMPORT) {
            // O importado espelha a planilha: o cliente muda nele só a categoria.
            documentos.document(lancamento.id).update(CATEGORIA, lancamento.categoria ?: FieldValue.delete())
        } else {
            val ref = if (lancamento.id.isEmpty()) documentos.document() else documentos.document(lancamento.id)
            // Sem merge: o documento inteiro é trocado, e tirar a conta ou a categoria funciona.
            ref.set(dados(lancamento))
        }
        tarefa.addOnFailureListener { e ->
            // Só o tipo e o código: o lançamento carrega valores e descrições da família.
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

    private fun dados(l: Lancamento): Map<String, Any> = buildMap {
        put(DATA, l.data.toString())
        put("descricao", l.descricao)
        put("valorCentavos", l.valorCentavos)
        put(STATUS, l.status.valor)
        put("natureza", l.natureza.valor)
        put("origem", l.origem.valor)
        l.conta?.let { put("conta", it) }
        l.categoria?.let { put(CATEGORIA, it) }
        l.contraConta?.let { put("contraConta", it) }
    }

    /** O lançamento do documento, ou `null` se algum campo obrigatório falta ou não é reconhecido. */
    private fun ler(d: DocumentSnapshot): Lancamento? {
        val data = try {
            LocalDate.parse(d.getString(DATA) ?: return null)
        } catch (_: DateTimeParseException) {
            return null
        }
        return Lancamento(
            id = d.id,
            data = data,
            descricao = d.getString("descricao") ?: return null,
            valorCentavos = d.getLong("valorCentavos") ?: return null,
            status = StatusLancamento.de(d.getString(STATUS)) ?: return null,
            natureza = Natureza.de(d.getString("natureza")) ?: return null,
            origem = Origem.de(d.getString("origem")) ?: return null,
            conta = d.getString("conta"),
            categoria = d.getString(CATEGORIA),
            contraConta = d.getString("contraConta"),
        )
    }

    private fun colecao(hid: String): CollectionReference =
        db.collection("households").document(hid).collection(LANCAMENTOS)

    private fun codigo(e: Exception) = (e as? FirebaseFirestoreException)?.code?.name ?: "-"

    private companion object {
        const val TAG = "FirestoreLancamentoRepo"
        const val LANCAMENTOS = "transactions"
        const val DATA = "data"
        const val STATUS = "status"
        const val CATEGORIA = "categoria"
    }
}
