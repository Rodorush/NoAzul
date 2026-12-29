package br.com.rodorush.noazul.cadastro

/** As [contas] na ordem em que vêm, com cada subconta logo depois da mãe. A que não acha a mãe fica onde estava. */
fun subcontasDepoisDaMae(contas: List<Conta>): List<Conta> {
    val ids = contas.map { it.id }.toSet()
    val (subcontas, outras) = contas.partition { it.mae != null && it.mae in ids }
    val porMae = subcontas.groupBy { it.mae }
    return outras.flatMap { conta -> listOf(conta) + porMae[conta.id].orEmpty() }
}

/** O nome de cada conta por id, como as telas o mostram. A subconta vem com a mãe: "Nubank › Reserva". */
fun nomesDasContas(contas: List<Conta>): Map<String, String> {
    val porId = contas.associate { it.id to it.nome }
    return contas.associate { c -> c.id to (porId[c.mae]?.let { "$it › ${c.nome}" } ?: c.nome) }
}
