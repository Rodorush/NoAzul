package br.com.rodorush.noazul.sugestao

import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.text.Normalizer
import java.time.LocalDate

/**
 * A categoria que o app sugere para cada lugar, aprendida do que o casal já escolheu nele. Ela é só
 * sugerida: nada é gravado sem o toque do casal, e por isso o app aprende só com o que ele confirmou.
 *
 * O lugar é a descrição, sem o que os bancos acrescentam ([lugarDe]). O dinheiro que entra e o que sai
 * aprendem separados. A compra no cartão e a despesa na conta aprendem juntas, porque o mesmo lugar
 * aparece nas duas. O texto do banco e o nome que o casal deu são o mesmo lugar, e dois lugares com o
 * mesmo nome também.
 *
 * @property porLugar o id da categoria sugerida, pela [chave] do lugar.
 */
data class SugestaoDeCategoria(private val porLugar: Map<String, String> = emptyMap()) {

    /** A categoria sugerida para o lançamento [l], ou `null` se ele já tem uma ou se não há o que sugerir. */
    fun para(l: Lancamento): String? =
        if (l.categoria != null) null else paraLancamento(l.descricao, l.natureza, previstoDaRecorrencia(l.recorrencia, l.status))

    /** A categoria sugerida para a compra [c], ou `null` se ela já tem uma ou se não há o que sugerir. */
    fun para(c: Compra): String? = if (c.categoria != null) null else paraCompra(c.descricao)

    /**
     * A categoria sugerida para um lançamento com esta [descricao], ou `null`. A transferência e a fatura
     * não são gasto nem ganho e ficam sem sugestão.
     *
     * @param previstoDaRecorrencia se ele é o previsto que uma recorrência gerou. Ele fica sem sugestão,
     * porque o previsto que alguém editou deixa de acompanhar a recorrência: a categoria dele se muda nela.
     */
    fun paraLancamento(descricao: String, natureza: Natureza, previstoDaRecorrencia: Boolean = false): String? =
        if (previstoDaRecorrencia || natureza !in COM_SUGESTAO) null else porLugar[chave(lugarDe(descricao), natureza == Natureza.RECEITA)]

    /** A categoria sugerida para uma compra no cartão com esta [descricao], ou `null`. */
    fun paraCompra(descricao: String): String? = porLugar[chave(lugarDe(descricao), entrada = false)]

    companion object {

        /**
         * Quantos usos de um lugar contam, do mais recente para trás. Com o histórico inteiro, a
         * subcategoria criada depois nunca seria sugerida num lugar com uso antigo.
         */
        const val ULTIMOS = 5

        private val COM_SUGESTAO = setOf(Natureza.RECEITA, Natureza.DESPESA)

        /**
         * O que o histórico da casa sustenta em cada lugar, no nível mais fundo:
         * - com os [ULTIMOS] usos na mesma categoria ou subcategoria, ela;
         * - com eles em níveis ou subcategorias diferentes da mesma categoria, só a categoria;
         * - com eles em categorias diferentes, nada.
         *
         * A subcategoria arquivada dá lugar à categoria dela, e a categoria arquivada não é sugerida.
         *
         * @param lancamentos os lançamentos da casa, de qualquer data. O sem categoria não ensina nada.
         * @param compras as compras no cartão, de qualquer data, com a mesma regra.
         * @param categorias as categorias da casa, arquivadas incluídas.
         * @param nomes os nomes que o casal deu aos lugares.
         */
        fun de(
            lancamentos: List<Lancamento>,
            compras: List<Compra>,
            categorias: List<Categoria>,
            nomes: NomesDosLugares,
        ): SugestaoDeCategoria {
            val porId = categorias.associateBy { it.id }
            val usos = lancamentos.filter { it.natureza in COM_SUGESTAO }.mapNotNull { l ->
                porId[l.categoria]?.let { Uso(chave(nomes.lugarNomeado(l.descricao), l.natureza == Natureza.RECEITA), l.data, l.id, it) }
            } + compras.mapNotNull { c ->
                porId[c.categoria]?.let { Uso(chave(nomes.lugarNomeado(c.descricao), entrada = false), c.data, c.id, it) }
            }
            // O id desempata os do mesmo dia, para a sugestão não mudar de uma leitura para a outra.
            val recentesPrimeiro = usos.sortedWith(compareByDescending<Uso> { it.data }.thenBy { it.id })
            val porLugar = buildMap {
                recentesPrimeiro.groupBy { it.chave }.forEach { (chave, doLugar) ->
                    nivelComum(doLugar.take(ULTIMOS).map { it.categoria }, porId)?.let { put(chave, it.id) }
                }
            }
            // Quem pergunta tem só o texto do banco: a chave dele responde pelo nome.
            val comOBanco = porLugar.toMutableMap()
            for ((lugar, nome) in nomes.nomes) {
                for (entrada in listOf(true, false)) {
                    val doNome = porLugar[chave(lugarDe(nome), entrada)]
                    if (doNome == null) comOBanco.remove(chave(lugar, entrada)) else comOBanco[chave(lugar, entrada)] = doNome
                }
            }
            return SugestaoDeCategoria(comOBanco)
        }

        /** Se o lançamento desta [recorrencia] ainda é o previsto que ela gerou. */
        fun previstoDaRecorrencia(recorrencia: String?, status: StatusLancamento): Boolean =
            recorrencia != null && status == StatusLancamento.PREVISTO

        /** A categoria ativa mais funda em que cabem todas as [usadas], ou `null` se elas não têm uma em comum. */
        private fun nivelComum(usadas: List<Categoria>, porId: Map<String, Categoria>): Categoria? {
            val comum = usadas.distinct().singleOrNull()
                ?: usadas.map { it.mae ?: it.id }.distinct().singleOrNull()?.let(porId::get)
                ?: return null
            return if (comum.arquivada) comum.mae?.let(porId::get)?.takeUnless { it.arquivada } else comum
        }

        private fun chave(lugar: String, entrada: Boolean) = (if (entrada) "+" else "-") + lugar
    }

    /** Um uso de um lugar, com a categoria que o casal deu a ele. */
    private data class Uso(val chave: String, val data: LocalDate, val id: String, val categoria: Categoria)
}

/**
 * O lugar da [descricao], para comparar uma com a outra: em maiúsculas, sem acento, com um espaço só
 * entre as palavras e sem o que os bancos põem em volta do nome. Como nos parsers da Cloud Function, só
 * entram os formatos vistos em capturas reais:
 * - o intermediário no começo, "DL*" ou "MP*";
 * - o "* PENDING" no fim;
 * - o código da cobrança no fim, uma palavra de 5 ou 6 caracteres que mistura letra e número;
 * - a palavra repetida em seguida.
 *
 * O número da filial fica, porque é só de algarismos: duas filiais são lugares diferentes.
 */
internal fun lugarDe(descricao: String): String = semEnfeite(comparavel(descricao))

/** O nome do lugar para mostrar: a [descricao] sem o que os bancos põem em volta, como em [lugarDe], com os acentos e as maiúsculas dela. */
internal fun nomeDoLugar(descricao: String): String = semEnfeite(descricao.trim().replace(ESPACOS, " "))

/** O [texto] para comparar com outro: em maiúsculas, sem acento e com um espaço só entre as palavras. */
internal fun comparavel(texto: String): String = Normalizer.normalize(texto, Normalizer.Form.NFD)
    .replace(ACENTOS, "")
    .uppercase()
    .trim()
    .replace(ESPACOS, " ")

private fun semEnfeite(texto: String): String {
    val nome = listOf(INTERMEDIARIO, PENDENTE, CODIGO).fold(texto) { nome, enfeite ->
        // O nome que é só o enfeite fica como veio.
        nome.replace(enfeite, "").ifEmpty { nome }
    }
    val palavras = nome.split(" ")
    return palavras.filterIndexed { i, palavra -> i == 0 || comparavel(palavra) != comparavel(palavras[i - 1]) }.joinToString(" ")
}

private val ACENTOS = Regex("\\p{M}+")
private val ESPACOS = Regex("\\s+")
private val INTERMEDIARIO = Regex("^(DL|MP) ?\\* ?", RegexOption.IGNORE_CASE)
private val PENDENTE = Regex(" ?\\* ?PENDING$", RegexOption.IGNORE_CASE)
private val CODIGO = Regex(" (?=[A-Z]*[0-9])(?=[0-9]*[A-Z])[A-Z0-9]{5,6}$", RegexOption.IGNORE_CASE)
