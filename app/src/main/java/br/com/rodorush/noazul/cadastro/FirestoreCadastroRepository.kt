package br.com.rodorush.noazul.cadastro

import br.com.rodorush.customlogs.Log
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomeDeLugar
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map

/**
 * [CadastroRepository] em `households/{hid}/people`, `accounts`, `cards`, `categories` e `places`, com os
 * campos que `firestore.rules` aceita. As listas vêm do snapshot listener, com o cache offline.
 */
class FirestoreCadastroRepository(private val db: FirebaseFirestore) : CadastroRepository {

    override fun pessoas(hid: String): Flow<List<Pessoa>> = observar(hid, PESSOAS) { d ->
        Pessoa(
            id = d.id,
            nome = d.getString("nome") ?: return@observar null,
            uid = d.getString("uid"),
            arquivada = d.arquivada(),
            nomeCompleto = d.getString("nomeCompleto"),
        )
    }

    override fun contas(hid: String): Flow<List<Conta>> = observar(hid, CONTAS) { d ->
        val tipo = TipoConta.de(d.getString("tipo")) ?: return@observar null
        Conta(
            id = d.id,
            nome = d.getString("nome") ?: return@observar null,
            tipo = tipo,
            titular = d.getString("titular") ?: return@observar null,
            arquivada = d.arquivada(),
            // A conta gravada antes da marca segue o tipo, como a conta nova.
            fluxoDeCaixa = d.getBoolean("fluxoDeCaixa") ?: (tipo == TipoConta.CAIXA),
            banco = Banco.de(d.getString("banco")),
            mae = d.getString("mae"),
            recebeCashback = d.getBoolean("recebeCashback") == true,
            chequeEspecialCentavos = d.getLong("chequeEspecialCentavos"),
        )
    }.map(::subcontasDepoisDaMae)

    override fun cartoes(hid: String): Flow<List<Cartao>> = observar(hid, CARTOES) { d ->
        Cartao(
            id = d.id,
            nome = d.getString("nome") ?: return@observar null,
            titular = d.getString("titular") ?: return@observar null,
            contaDebito = d.getString("contaDebito") ?: return@observar null,
            diaFechamento = d.getLong("diaFechamento")?.toInt() ?: return@observar null,
            diaVencimento = d.getLong("diaVencimento")?.toInt() ?: return@observar null,
            arquivada = d.arquivada(),
            banco = Banco.de(d.getString("banco")),
            finais = d.getString("finais")?.split(',')?.filter(String::isNotEmpty).orEmpty(),
            limiteCentavos = d.getLong("limiteCentavos"),
        )
    }

    override fun categorias(hid: String): Flow<List<Categoria>> = observar(hid, CATEGORIAS) { d ->
        Categoria(d.id, d.getString("nome") ?: return@observar null, d.getString("mae"), d.arquivada())
    }

    override fun nomesDosLugares(hid: String): Flow<NomesDosLugares> = observar(hid, LUGARES) { d ->
        NomeDeLugar(d.getString("lugar") ?: return@observar null, d.getString("nome") ?: return@observar null)
    }.map(::NomesDosLugares).catch { emit(NomesDosLugares()) }

    override fun salvar(hid: String, cadastro: Cadastro, aoFalhar: () -> Unit): String {
        val (colecao, dados) = when (cadastro) {
            // Sem o uid: só o admin o grava, e o merge mantém o que já está lá.
            // O opcional vazio sai do documento, e não fica como texto vazio, que a regra recusa.
            is Pessoa -> PESSOAS to mapOf(
                "nome" to cadastro.nome,
                "arquivada" to cadastro.arquivada,
                "nomeCompleto" to (cadastro.nomeCompleto ?: FieldValue.delete()),
            )
            is Conta -> CONTAS to mapOf(
                "nome" to cadastro.nome,
                "tipo" to cadastro.tipo.valor,
                "titular" to cadastro.titular,
                "arquivada" to cadastro.arquivada,
                "fluxoDeCaixa" to cadastro.fluxoDeCaixa,
                "banco" to (cadastro.banco?.valor ?: FieldValue.delete()),
                "mae" to (cadastro.mae ?: FieldValue.delete()),
                "recebeCashback" to if (cadastro.recebeCashback) true else FieldValue.delete(),
                "chequeEspecialCentavos" to (cadastro.chequeEspecialCentavos ?: FieldValue.delete()),
            )
            is Cartao -> CARTOES to mapOf(
                "nome" to cadastro.nome,
                "titular" to cadastro.titular,
                "contaDebito" to cadastro.contaDebito,
                "diaFechamento" to cadastro.diaFechamento.toLong(),
                "diaVencimento" to cadastro.diaVencimento.toLong(),
                "arquivada" to cadastro.arquivada,
                "banco" to (cadastro.banco?.valor ?: FieldValue.delete()),
                "finais" to (cadastro.finais.takeIf { it.isNotEmpty() }?.joinToString(",") ?: FieldValue.delete()),
                "limiteCentavos" to (cadastro.limiteCentavos ?: FieldValue.delete()),
            )
            is Categoria -> CATEGORIAS to mapOf(
                "nome" to cadastro.nome,
                "mae" to (cadastro.mae ?: FieldValue.delete()),
                "arquivada" to cadastro.arquivada,
            )
        }
        val documentos = colecao(hid, colecao)
        val ref = if (cadastro.id.isEmpty()) documentos.document() else documentos.document(cadastro.id)
        ref.set(dados, SetOptions.merge()).addOnFailureListener { e ->
            // Só o tipo e o código: o cadastro carrega nomes da família.
            Log.w(TAG, "salvar $colecao: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
        return ref.id
    }

    override fun darNome(hid: String, mudanca: MudancaDeNome, aoFalhar: () -> Unit) {
        val ref = colecao(hid, LUGARES).document(mudanca.id)
        val gravacao = mudanca.nome?.let { ref.set(mapOf("lugar" to mudanca.lugar, "nome" to it)) } ?: ref.delete()
        gravacao.addOnFailureListener { e ->
            // Só o tipo e o código: o lugar é onde a família gasta.
            Log.w(TAG, "darNome: falhou (${e::class.java.simpleName}, ${codigo(e)})")
            aoFalhar()
        }
    }

    private fun colecao(hid: String, nome: String): CollectionReference =
        db.collection("households").document(hid).collection(nome)

    /** Lista viva de [nome], sem os documentos que [ler] não reconhece. Fecha com o erro da leitura. */
    private fun <T> observar(hid: String, nome: String, ler: (DocumentSnapshot) -> T?): Flow<List<T>> =
        callbackFlow {
            val registro = colecao(hid, nome).addSnapshotListener { snapshot, erro ->
                if (erro != null) {
                    Log.w(TAG, "observar $nome: falhou (${codigo(erro)})")
                    close(erro)
                    return@addSnapshotListener
                }
                if (snapshot != null) trySend(snapshot.documents.mapNotNull(ler))
            }
            awaitClose { registro.remove() }
        }

    private fun DocumentSnapshot.arquivada() = getBoolean("arquivada") ?: false

    private fun codigo(e: Exception) = (e as? FirebaseFirestoreException)?.code?.name ?: "-"

    private companion object {
        const val TAG = "FirestoreCadastroRepo"
        const val PESSOAS = "people"
        const val CONTAS = "accounts"
        const val CARTOES = "cards"
        const val CATEGORIAS = "categories"
        const val LUGARES = "places"
    }
}
