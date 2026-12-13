package br.com.rodorush.noazul.casa

/** A casa do casal, onde ficam os dados compartilhados. */
interface CasaRepository {

    /** Id da casa de que [uid] é membro, ou `null` se ele ainda não está em nenhuma. */
    suspend fun casaDe(uid: String): String?
}
