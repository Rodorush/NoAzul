package br.com.rodorush.noazul.cadastro

import java.text.Collator
import java.util.Locale

/** A ordem alfabética dos nomes nas telas, com "Água" antes de "Banco" e sem separar maiúscula. */
internal val ORDEM_DOS_NOMES: Collator = Collator.getInstance(Locale.forLanguageTag("pt-BR")).apply {
    strength = Collator.SECONDARY
}

/**
 * As [categorias] em ordem alfabética, cada uma seguida das subcategorias dela, também em ordem. A subcategoria que
 * não acha a categoria fica no fim.
 */
internal fun categoriasNaOrdem(categorias: List<Categoria>): List<Categoria> {
    val porNome = categorias.sortedWith(compareBy(ORDEM_DOS_NOMES) { it.nome })
    val ids = categorias.mapTo(mutableSetOf()) { it.id }
    val (maes, filhas) = porNome.partition { it.mae == null }
    val porMae = filhas.groupBy { it.mae }
    return maes.flatMap { mae -> listOf(mae) + porMae[mae.id].orEmpty() } + filhas.filter { it.mae !in ids }
}
