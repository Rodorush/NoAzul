package br.com.rodorush.noazul.captura

import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.casa.CasaRepository
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * Notificação como o sistema entregou, só com o que o coletor usa.
 *
 * @param chave a `StatusBarNotification.key`, igual em cada atualização da mesma notificação. Um
 *   app que reaproveita o id da notificação repete a chave também num aviso novo.
 * @param canal o id do canal da notificação no app de origem, ou `null` se ela não trouxer um.
 * @param quandoMillis o `Notification.when`, a hora que o app de origem pôs na notificação.
 *   **[SUPOSIÇÃO]** A entrega repetida da mesma notificação pelo Android a mantém, e o aviso novo,
 *   montado de novo pelo app, traz outra. Um app que reaproveita a notificação montada repete a
 *   hora. Para conferir, procurar `REPETIDA` no logcat do debug depois de duas compras iguais.
 * @param resumoDeGrupo `true` para o resumo que o Android mostra sobre as notificações agrupadas.
 */
data class NotificacaoBruta(
    val chave: String,
    val pacote: String,
    val titulo: String?,
    val texto: String?,
    val canal: String?,
    val postedAtMillis: Long,
    val quandoMillis: Long,
    val resumoDeGrupo: Boolean,
)

/**
 * Captura como vai para `households/{hid}/captures`: o texto bruto, sem interpretação.
 *
 * @param canal o canal da notificação no app de origem. Os bancos separam a propaganda num canal
 *   próprio, e é por ele que a Cloud Function descarta a propaganda sem ler o texto.
 */
data class Captura(
    val pacote: String,
    val titulo: String?,
    val texto: String,
    val canal: String?,
    val postedAtMillis: Long,
    val userId: String,
    val status: String = STATUS_NOVA,
) {
    companion object {
        /**
         * Status com que toda captura nasce. Quem o muda é a Cloud Function, e o casal, na caixa de
         * entrada.
         */
        const val STATUS_NOVA = "nova"
    }
}

/** O que o [Coletor] fez com uma notificação. */
enum class ResultadoColeta {
    GRAVADA,
    FORA_DA_ALLOWLIST,
    RESUMO_DE_GRUPO,
    REPETIDA,
    VAZIA,
    SEM_USUARIO,
    SEM_CASA,
}

/**
 * Decide se uma notificação vira captura e a grava. Não interpreta o texto: isso é da Cloud
 * Function, para um banco que muda o aviso ser corrigido sem reinstalar o app.
 *
 * Além da [allowlist], descarta o resumo de grupo, a notificação sem título nem texto e a repetição
 * da mesma notificação. O Android entrega de novo cada atualização de uma notificação, e sem esse
 * filtro a mesma compra viraria duas capturas. A repetição é a mesma chave com o mesmo título, texto
 * e [NotificacaoBruta.quandoMillis]: duas compras iguais no mesmo lugar, de um app que reaproveita a
 * chave, chegam com horas diferentes e viram duas capturas. Em troca, o app que reenvia o mesmo
 * aviso com hora nova gera uma captura duplicada, e a captura não grava a chave nem a hora que a
 * separariam de duas compras iguais: entre a duplicata e a perda, fica a duplicata. A memória das
 * repetições vive no processo: deve ser um `single`.
 */
class Coletor(
    private val allowlist: Set<String>,
    private val auth: AuthRepository,
    private val casas: CasaRepository,
    private val capturas: CapturaRepository,
) {

    private val trava = Mutex()

    /** Última assinatura de título, texto e hora gravada por chave de notificação, das mais recentes. */
    private val gravadas = object : LinkedHashMap<String, Int>(LEMBRADAS, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Int>) = size > LEMBRADAS
    }

    /** Uma notificação por vez, para duas entregas da mesma não passarem juntas pela checagem. */
    suspend fun receber(notificacao: NotificacaoBruta): ResultadoColeta {
        return trava.withLock { processar(notificacao) }
    }

    private suspend fun processar(notificacao: NotificacaoBruta): ResultadoColeta {
        if (notificacao.pacote !in allowlist) return ResultadoColeta.FORA_DA_ALLOWLIST
        if (notificacao.resumoDeGrupo) return ResultadoColeta.RESUMO_DE_GRUPO

        val titulo = notificacao.titulo?.takeIf { it.isNotBlank() }?.take(LIMITE_TITULO)
        val texto = notificacao.texto?.takeIf { it.isNotBlank() }.orEmpty().take(LIMITE_TEXTO)
        if (titulo == null && texto.isEmpty()) return ResultadoColeta.VAZIA

        val assinatura = Triple(titulo, texto, notificacao.quandoMillis).hashCode()
        if (gravadas[notificacao.chave] == assinatura) return ResultadoColeta.REPETIDA

        val uid = auth.usuario.value?.uid ?: return ResultadoColeta.SEM_USUARIO
        val hid = casas.casaDe(uid) ?: return ResultadoColeta.SEM_CASA

        capturas.gravar(
            hid,
            Captura(
                pacote = notificacao.pacote,
                titulo = titulo,
                texto = texto,
                canal = notificacao.canal?.takeIf { it.isNotBlank() }?.take(LIMITE_CANAL),
                postedAtMillis = notificacao.postedAtMillis,
                userId = uid,
            ),
        )
        gravadas[notificacao.chave] = assinatura
        return ResultadoColeta.GRAVADA
    }

    companion object {
        /** Limites de `firestore.rules`: acima deles a regra recusa a captura. */
        const val LIMITE_TITULO = 500
        const val LIMITE_TEXTO = 4000
        const val LIMITE_CANAL = 200

        private const val LEMBRADAS = 100
    }
}
