package br.com.rodorush.noazul.recorrencia

import br.com.rodorush.customlogs.Log
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.VALOR_CONFIRMADO
import br.com.rodorush.noazul.lancamento.camposDoLancamento
import br.com.rodorush.noazul.lancamento.colecaoDeLancamentos
import br.com.rodorush.noazul.lancamento.lancamentoDe
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeParseException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

/**
 * [RecorrenciaRepository] em `households/{hid}/recurrences`, com os campos que `firestore.rules`
 * aceita. O último mês gerado vai como "AAAA-MM". O previsto gerado vai para `transactions`, com o id
 * fixo de [Recorrencias.ocorrencias].
 */
class FirestoreRecorrenciaRepository(private val db: FirebaseFirestore) : RecorrenciaRepository {

    override fun todas(hid: String): Flow<List<Recorrencia>> = callbackFlow {
        // A coleção inteira: são poucas, uma por conta fixa da casa.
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

    override fun salvar(hid: String, recorrencia: Recorrencia, hoje: LocalDate, aoFalhar: (FalhaAoSalvar) -> Unit) {
        val recorrencias = colecao(hid)
        val lancamentos = colecaoDeLancamentos(db, hid)
        val ref = if (recorrencia.id.isEmpty()) recorrencias.document() else recorrencias.document(recorrencia.id)
        db.runTransaction<Unit> { t ->
            // Na transação, toda leitura vem antes da primeira escrita.
            val antiga = if (recorrencia.id.isEmpty()) null else ler(t.get(ref))
            val gerados = antiga?.let { a ->
                Recorrencias.mesesGerados(a, hoje)
                    .flatMap { mes -> Recorrencias.ocorrencias(a, mes) }
                    .mapNotNull { lancamentoDe(t.get(lancamentos.document(it.id))) }
            }.orEmpty()
            val s = Recorrencias.aoSalvar(antiga, recorrencia.copy(id = ref.id), gerados, hoje)
            // Sem merge: o documento inteiro é trocado, e tirar a conta ou a categoria funciona.
            t.set(ref, camposDaRecorrencia(s.recorrencia))
            s.trocar.forEach { t.set(lancamentos.document(it.id), camposDoLancamento(it)) }
            s.apagar.forEach { t.delete(lancamentos.document(it)) }
        }.addOnFailureListener { e ->
            // Só o tipo e o código: a recorrência carrega valores e descrições da família.
            Log.w(TAG, "salvar: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            val semConexao = (e as? FirebaseFirestoreException)?.code == FirebaseFirestoreException.Code.UNAVAILABLE
            aoFalhar(if (semConexao) FalhaAoSalvar.SEM_CONEXAO else FalhaAoSalvar.RECUSADA)
        }
    }

    override fun gerar(hid: String, id: String, contas: List<Conta>, hoje: LocalDate, aoTerminar: () -> Unit) {
        val ref = colecao(hid).document(id)
        val lancamentos = colecaoDeLancamentos(db, hid)
        db.runTransaction<Unit> { t ->
            val recorrencia = ler(t.get(ref)) ?: return@runTransaction
            val geracao = Recorrencias.aGerar(recorrencia, contas, hoje) ?: return@runTransaction
            // Na transação, toda leitura vem antes da primeira escrita.
            val novos = geracao.lancamentos.filterNot { t.get(lancamentos.document(it.id)).exists() }
            novos.forEach { t.set(lancamentos.document(it.id), camposDoLancamento(it)) }
            t.update(ref, GERADO_ATE, geracao.geradoAte.toString())
        }.addOnCompleteListener { tarefa ->
            tarefa.exception?.let { e -> Log.w(TAG, "gerar: falhou (${e::class.java.simpleName}, ${codigo(e)})") }
            aoTerminar()
        }
    }

    /** A recorrência do documento, ou `null` se algum campo obrigatório falta ou não é reconhecido. */
    private fun ler(d: DocumentSnapshot): Recorrencia? {
        if (!d.exists()) return null
        val regra = RegraDoDia.de(d.getString(REGRA)) ?: return null
        val dia = d.getLong(DIA)?.toInt() ?: return null
        val inicio: LocalDate?
        val geradoAte: YearMonth?
        try {
            inicio = d.getString(INICIO)?.let(LocalDate::parse)
            geradoAte = d.getString(GERADO_ATE)?.let(YearMonth::parse)
        } catch (_: DateTimeParseException) {
            return null
        }
        // Sem o começo ou o intervalo, a de semanas não tem dia nenhum.
        if (regra == RegraDoDia.SEMANAS && (inicio == null || dia < 1)) return null
        return Recorrencia(
            id = d.id,
            descricao = d.getString(DESCRICAO) ?: return null,
            valorCentavos = d.getLong(VALOR) ?: return null,
            natureza = Natureza.de(d.getString(NATUREZA)) ?: return null,
            regra = regra,
            dia = dia,
            inicio = inicio,
            conta = d.getString(CONTA),
            categoria = d.getString(CATEGORIA),
            geradoAte = geradoAte,
            arquivada = d.getBoolean(ARQUIVADA) ?: false,
            valorConfirmado = d.getBoolean(VALOR_CONFIRMADO) ?: false,
            contraConta = d.getString(CONTRA_CONTA),
        )
    }

    private fun colecao(hid: String): CollectionReference =
        db.collection("households").document(hid).collection(RECORRENCIAS)

    private fun codigo(e: Exception) = (e as? FirebaseFirestoreException)?.code?.name ?: "-"

    private companion object {
        const val TAG = "FirestoreRecorrenciaRepo"
        const val RECORRENCIAS = "recurrences"
    }
}

/**
 * Os campos da recorrência, como `firestore.rules` aceita. Sem o id, que é o do documento, e sem os campos
 * `null`: gravado sem merge, o documento perde a conta ou a categoria tirada.
 */
internal fun camposDaRecorrencia(r: Recorrencia): Map<String, Any> = buildMap {
    put(DESCRICAO, r.descricao)
    put(VALOR, r.valorCentavos)
    put(NATUREZA, r.natureza.valor)
    put(REGRA, r.regra.valor)
    put(DIA, r.dia.toLong())
    r.inicio?.let { put(INICIO, it.toString()) }
    put(ARQUIVADA, r.arquivada)
    r.conta?.let { put(CONTA, it) }
    r.contraConta?.let { put(CONTRA_CONTA, it) }
    r.categoria?.let { put(CATEGORIA, it) }
    r.geradoAte?.let { put(GERADO_ATE, it.toString()) }
    if (r.valorConfirmado) put(VALOR_CONFIRMADO, true)
}

private const val DESCRICAO = "descricao"
private const val VALOR = "valorCentavos"
private const val NATUREZA = "natureza"
private const val REGRA = "regra"
private const val DIA = "dia"
private const val INICIO = "inicio"
private const val ARQUIVADA = "arquivada"
private const val CONTA = "conta"
private const val CONTRA_CONTA = "contraConta"
private const val CATEGORIA = "categoria"
private const val GERADO_ATE = "geradoAte"
