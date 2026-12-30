package br.com.rodorush.noazul.sugestao

import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import java.util.Base64

/** O nome que o casal deu a um lugar. O [lugar] é a chave que se compara ([lugarDe]), e não o texto do banco. */
data class NomeDeLugar(val lugar: String, val nome: String)

/**
 * O que se grava no lugar [lugar], no documento [id].
 *
 * @property nome `null` tira o nome que havia, e volta o texto do banco.
 */
data class MudancaDeNome(val id: String, val lugar: String, val nome: String?)

/**
 * Os nomes que o casal deu aos lugares. O nome é do lugar, e não da compra: ele vale para tudo o que já veio do push
 * dele e para o que ainda vier. O texto do banco continua gravado como chegou.
 *
 * Só o que veio do push tem um nome dado, porque nele o texto é do banco. A transferência é entre contas da casa, e a
 * fatura é do cartão.
 */
data class NomesDosLugares(val nomes: List<NomeDeLugar> = emptyList()) {

    private val porLugar = nomes.associate { it.lugar to it.nome }

    /** O nome dado ao lugar do lançamento [l], ou `null` quando vale a descrição dele. */
    fun dado(l: Lancamento): String? = if (aceitaNome(l)) dado(l.descricao) else null

    /** O nome dado ao lugar da compra [c], ou `null` quando vale a descrição dela. */
    fun dado(c: Compra): String? = if (aceitaNome(c)) dado(c.descricao) else null

    /** O nome dado ao lugar desta [descricao], venha ela de onde vier, ou `null`. */
    fun dado(descricao: String): String? = porLugar[lugarDe(descricao)]

    /** O [lugarDe] da [descricao], já pelo nome dado a ele: o texto do banco e o nome dão o mesmo. */
    internal fun lugarNomeado(descricao: String): String = lugarDe(dado(descricao) ?: descricao)

    /**
     * O que gravar com o nome [digitado] no formulário do que veio do push com esta [descricao], ou `null` quando nada
     * muda. O vazio e o texto do banco tiram o nome.
     */
    fun mudanca(descricao: String, digitado: String): MudancaDeNome? {
        val nome = nomeNovo(descricao, digitado)
        if (nome == dado(descricao)) return null
        val lugar = lugarDe(descricao)
        return MudancaDeNome(idDoLugar(lugar), lugar, nome)
    }

    companion object {

        /** O tamanho máximo do nome, que a regra do Firestore também confere. */
        const val NOME_MAX = 60

        fun aceitaNome(l: Lancamento): Boolean = l.origem == Origem.CAPTURA && l.natureza in COM_LUGAR

        fun aceitaNome(c: Compra): Boolean = c.origem == Origem.CAPTURA

        /** Se o nome [digitado] passa de [NOME_MAX]. O texto do banco, que pode ser maior, não é um nome. */
        fun longo(descricao: String, digitado: String): Boolean = (nomeNovo(descricao, digitado)?.length ?: 0) > NOME_MAX

        private fun nomeNovo(descricao: String, digitado: String): String? =
            digitado.trim().takeUnless { it.isEmpty() || it == descricao.trim() }

        /**
         * O id do documento do [lugar]: a chave em base64 de URL, porque ela pode ter uma "/", que o Firestore não
         * aceita. O mesmo lugar tem sempre o mesmo id, e por isso um nome só.
         */
        private fun idDoLugar(lugar: String): String =
            Base64.getUrlEncoder().withoutPadding().encodeToString(lugar.toByteArray())

        private val COM_LUGAR = setOf(Natureza.RECEITA, Natureza.DESPESA)
    }
}
