package br.com.rodorush.noazul.caixadeentrada

import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** Por que a captura espera na caixa de entrada. Os valores são os do `status` que a Cloud Function grava. */
enum class StatusPendente(val valor: String) {
    /** O parser do banco não reconheceu o aviso. */
    NAO_ENTENDIDA("naoEntendida"),

    /** O aviso foi reconhecido, mas não achou a conta ou o cartão onde cair, ou a compra que o estorno desfaz. */
    SEM_CADASTRO("semCadastro"),
    ;

    companion object {
        fun de(valor: String?): StatusPendente? = entries.firstOrNull { it.valor == valor }
    }
}

/**
 * O que faltou para o aviso reconhecido virar lançamento ou compra. Os valores têm de bater com o tipo
 * `SemCadastro` de `functions/src/lancar.ts`.
 */
enum class MotivoSemCadastro(val valor: String) {
    /** Nenhum cartão ativo do banco tem o final do aviso, ou o banco não tem cartão ativo. */
    SEM_CARTAO("semCartao"),

    /** Mais de um cartão ativo do banco serve para o aviso. */
    CARTAO_AMBIGUO("cartaoAmbiguo"),

    /** O banco não tem conta corrente ativa. */
    SEM_CONTA("semConta"),

    /** O banco tem mais de uma conta corrente ativa no fluxo de caixa. */
    CONTA_AMBIGUA("contaAmbigua"),

    /** A conta corrente do banco está fora do fluxo de caixa, e a conta fora dele não paga despesa. */
    CONTA_FORA_DO_FLUXO("contaForaDoFluxo"),

    /** É um Pix de uma pessoa da casa que tem mais de uma conta corrente, e o outro banco não avisou. */
    CONTRA_CONTA_AMBIGUA("contraContaAmbigua"),

    /** É um saque, e a casa não tem a conta Dinheiro, a conta corrente sem banco, ou tem mais de uma. */
    SEM_CONTA_DINHEIRO("semContaDinheiro"),

    /** É um estorno, e nenhuma compra do cartão tem a loja e o valor dele. */
    SEM_COMPRA("semCompra"),

    /** A Cloud Function falhou por mais de 1 hora e não chegou a ler o aviso. */
    FALHA_NA_LEITURA("falhaNaLeitura"),
    ;

    companion object {
        fun de(valor: String?): MotivoSemCadastro? = entries.firstOrNull { it.valor == valor }
    }
}

/**
 * Captura que a Cloud Function não conseguiu lançar e que espera o casal na caixa de entrada, com o
 * texto do aviso como chegou.
 *
 * @property postedAt o instante do aviso.
 * @property motivo o que faltou, só na [StatusPendente.SEM_CADASTRO], ou `null` quando o motivo gravado
 * não é conhecido.
 */
data class Pendente(
    val id: String,
    val pacote: String,
    val titulo: String?,
    val texto: String,
    val postedAt: Instant,
    val status: StatusPendente,
    val motivo: MotivoSemCadastro? = null,
) {
    /** O dia do aviso no fuso de Brasília, como a Cloud Function data o que lança. */
    val dia: LocalDate get() = postedAt.atZone(FUSO).toLocalDate()

    /**
     * O dia de hoje para o que se lança deste aviso: [hoje], do aparelho, ou o do aviso, no fuso em que ele ainda não
     * chegou. O banco já cobrou, e o lançamento com a data dele é realizado.
     */
    fun hojeNoFormulario(hoje: LocalDate): LocalDate = maxOf(dia, hoje)

    /** O prazo do TTL da captura descartada: 30 dias depois do aviso, como o da ignorada pela Cloud Function. */
    val expiraEm: Instant get() = postedAt.plus(VIDA_DA_DESCARTADA)

    /** O id do lançamento ou da compra que a captura vira, o mesmo `cap-{id}` da Cloud Function. */
    val idDoLancamento: String get() = "cap-$id"

    /**
     * A descrição com que o formulário abre: o título do aviso, ou o texto quando não há título, num
     * espaço só entre as palavras e no tamanho que a descrição aceita.
     */
    val descricaoSugerida: String
        get() = (titulo?.takeIf { it.isNotBlank() } ?: texto).trim().replace(ESPACOS, " ").take(ValidacaoLancamento.DESCRICAO_MAX)

    companion object {
        /** O fuso das datas do fluxo de caixa, o mesmo da Cloud Function. */
        val FUSO: ZoneId = ZoneId.of("America/Sao_Paulo")

        /** Quanto a captura descartada vive antes de o TTL do Firestore apagá-la. */
        val VIDA_DA_DESCARTADA: Duration = Duration.ofDays(30)

        private val ESPACOS = Regex("\\s+")
    }
}
