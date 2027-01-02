package br.com.rodorush.noazul.lancamento

import br.com.rodorush.customlogs.Log
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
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

    override fun todos(hid: String): Flow<List<Lancamento>> = ouvir("todos", colecao(hid).orderBy(DATA))

    // Só a igualdade num campo, como em previstos: basta o índice automático.
    override fun faturas(hid: String): Flow<List<Lancamento>> =
        ouvir("faturas", colecao(hid).whereEqualTo(NATUREZA, Natureza.FATURA.valor)).map { lista ->
            lista.filter { it.cartao != null }
        }

    // O documento sem o campo fica fora de toda comparação, e o índice automático do campo basta.
    override fun comCategoria(hid: String): Flow<List<Lancamento>> =
        ouvir("comCategoria", colecao(hid).whereGreaterThan(CATEGORIA, ""))

    // Não há consulta pelo campo que falta: vêm todas, e quem lê separa as sem categoria.
    override fun receitas(hid: String): Flow<List<Lancamento>> =
        ouvir("receitas", colecao(hid).whereEqualTo(NATUREZA, Natureza.RECEITA.valor))

    /** Os lançamentos de [consulta], de novo a cada mudança. A falha fecha o fluxo, com [nome] no log. */
    private fun ouvir(nome: String, consulta: Query): Flow<List<Lancamento>> = callbackFlow {
        val registro = consulta.addSnapshotListener { snapshot, erro ->
            if (erro != null) {
                Log.w(TAG, "$nome: falhou (${codigo(erro)})")
                close(erro)
                return@addSnapshotListener
            }
            if (snapshot != null) trySend(snapshot.documents.mapNotNull(::lancamentoDe))
        }
        awaitClose { registro.remove() }
    }

    override fun salvar(hid: String, lancamento: Lancamento, aoFalhar: () -> Unit) {
        val documentos = colecao(hid)
        val tarefa = if (lancamento.origem == Origem.IMPORT) {
            // O importado espelha a planilha: o cliente muda nele só a categoria.
            documentos.document(lancamento.id).update(CATEGORIA, lancamento.categoria ?: FieldValue.delete())
        } else if (lancamento.origem == Origem.CAPTURA) {
            // O do push muda só a categoria. Com merge, a mesma gravação troca a categoria do que existe
            // e recria o apagado, no desfazer.
            documentos.document(lancamento.id).set(camposDoPush(camposDoLancamento(lancamento)), SetOptions.merge())
        } else {
            val ref = if (lancamento.id.isEmpty()) documentos.document() else documentos.document(lancamento.id)
            // Sem merge: o documento inteiro é trocado, e tirar a conta ou a categoria funciona.
            ref.set(camposDoLancamento(lancamento))
        }
        tarefa.addOnFailureListener { e ->
            // Só o tipo e o código: o lançamento carrega valores e descrições da família.
            Log.w(TAG, "salvar: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
    }

    override fun editarPrevisto(hid: String, previsto: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        val ref = colecao(hid).document(previsto.id)
        db.runTransaction<Boolean> { t ->
            aindaPrevisto(lancamentoDe(t.get(ref))).also { if (it) t.set(ref, camposDoLancamento(previsto)) }
        }.addOnSuccessListener { gravou ->
            aoTerminar(if (gravou) null else FalhaNoPrevisto.MUDOU)
        }.addOnFailureListener { e ->
            Log.w(TAG, "editarPrevisto: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoTerminar(falhaDaTransacao(e))
        }
    }

    override fun confirmar(hid: String, previsto: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        val ref = colecao(hid).document(previsto.id)
        db.runTransaction<PassoDoConfirmar> { t ->
            val gravado = t.get(ref)
            val passo = passoDoConfirmar(gravado.exists(), lancamentoDe(gravado), previsto)
            if (passo == PassoDoConfirmar.GRAVAR) {
                if (gravado.exists()) t.update(ref, VALOR_CONFIRMADO, true) else t.set(ref, camposDoLancamento(confirmado(previsto)))
            }
            passo
        }.addOnSuccessListener { passo ->
            aoTerminar(if (passo == PassoDoConfirmar.MUDOU) FalhaNoPrevisto.MUDOU else null)
        }.addOnFailureListener { e ->
            Log.w(TAG, "confirmar: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoTerminar(falhaDaTransacao(e))
        }
    }

    override fun apagar(hid: String, id: String, aoFalhar: () -> Unit) {
        colecao(hid).document(id).delete().addOnFailureListener { e ->
            Log.w(TAG, "apagar: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
    }

    override fun darBaixa(hid: String, previsto: Lancamento, doBanco: Lancamento, aoTerminar: (FalhaNoPrevisto?) -> Unit) {
        val refDoPrevisto = colecao(hid).document(previsto.id)
        val refDoAviso = colecao(hid).document(doBanco.id)
        val pago = comBaixa(previsto, doBanco)
        db.runTransaction<PassoDaBaixa> { t ->
            // Na transação, toda leitura vem antes da primeira escrita.
            val passo = passoDaBaixa(lancamentoDe(t.get(refDoPrevisto)), t.get(refDoAviso).exists(), pago)
            if (passo == PassoDaBaixa.GRAVAR) {
                t.set(refDoPrevisto, camposDoLancamento(pago))
                t.delete(refDoAviso)
            }
            passo
        }.addOnSuccessListener { passo ->
            aoTerminar(if (passo == PassoDaBaixa.MUDOU) FalhaNoPrevisto.MUDOU else null)
        }.addOnFailureListener { e ->
            Log.w(TAG, "darBaixa: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoTerminar(falhaDaTransacao(e))
        }
    }

    override fun desfazerBaixa(hid: String, previsto: Lancamento, doBanco: Lancamento, aoFalhar: () -> Unit) {
        val lote = db.batch()
        listOf(previsto, doBanco).forEach { lote.set(colecao(hid).document(it.id), camposDoLancamento(it)) }
        lote.commit().addOnFailureListener { e ->
            Log.w(TAG, "desfazerBaixa: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
    }

    private fun colecao(hid: String): CollectionReference = colecaoDeLancamentos(db, hid)

    private fun codigo(e: Exception) = (e as? FirebaseFirestoreException)?.code?.name ?: "-"

    private companion object {
        const val TAG = "FirestoreLancamentoRepo"
    }
}

/** A falha de uma transação, que o servidor recusou ou que não chegou a ele. */
internal fun falhaDaTransacao(e: Exception): FalhaNoPrevisto {
    val semConexao = (e as? FirebaseFirestoreException)?.code == FirebaseFirestoreException.Code.UNAVAILABLE
    return if (semConexao) FalhaNoPrevisto.SEM_CONEXAO else FalhaNoPrevisto.RECUSADA
}

private const val DATA = "data"
private const val STATUS = "status"
private const val CATEGORIA = "categoria"
private const val RECORRENCIA = "recorrencia"
private const val NATUREZA = "natureza"
private const val CARTAO = "cartao"
private const val CAPTURA = "captura"

/** Só no previsto e na recorrência de valor certo. Sem o campo, o valor pode mudar. */
internal const val VALOR_CONFIRMADO = "valorConfirmado"

/** O lançamento do documento, ou `null` se ele não existe ou se algum campo obrigatório falta ou não é reconhecido. */
internal fun lancamentoDe(d: DocumentSnapshot): Lancamento? {
    if (!d.exists()) return null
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
        natureza = Natureza.de(d.getString(NATUREZA)) ?: return null,
        origem = Origem.de(d.getString("origem")) ?: return null,
        conta = d.getString("conta"),
        categoria = d.getString(CATEGORIA),
        contraConta = d.getString("contraConta"),
        recorrencia = d.getString(RECORRENCIA),
        cartao = d.getString(CARTAO),
        captura = d.getString(CAPTURA),
        valorConfirmado = d.getBoolean(VALOR_CONFIRMADO) ?: false,
    )
}

/** `households/{hid}/transactions`, onde ficam os lançamentos da casa [hid]. */
internal fun colecaoDeLancamentos(db: FirebaseFirestore, hid: String): CollectionReference =
    db.collection("households").document(hid).collection("transactions")

/**
 * Os campos do lançamento, como `firestore.rules` aceita. Sem o id, que é o do documento, e sem os
 * campos `null`: gravado sem merge, o documento perde a conta ou a categoria tirada.
 */
internal fun camposDoLancamento(l: Lancamento): Map<String, Any> = buildMap {
    put(DATA, l.data.toString())
    put("descricao", l.descricao)
    put("valorCentavos", l.valorCentavos)
    put(STATUS, l.status.valor)
    put(NATUREZA, l.natureza.valor)
    put("origem", l.origem.valor)
    l.conta?.let { put("conta", it) }
    l.categoria?.let { put(CATEGORIA, it) }
    l.contraConta?.let { put("contraConta", it) }
    l.recorrencia?.let { put(RECORRENCIA, it) }
    l.cartao?.let { put(CARTAO, it) }
    l.captura?.let { put(CAPTURA, it) }
    if (l.valorConfirmado) put(VALOR_CONFIRMADO, true)
}

/**
 * Os [campos] do que veio do push para gravar com merge: o opcional que não está neles sai do documento, e
 * o resto fica igual ao que está lá.
 *
 * @param opcionais os campos que o casal põe e tira no que veio do push.
 */
internal fun camposDoPush(campos: Map<String, Any>, opcionais: Set<String> = setOf(CATEGORIA)): Map<String, Any> =
    campos + (opcionais - campos.keys).associateWith { FieldValue.delete() }
