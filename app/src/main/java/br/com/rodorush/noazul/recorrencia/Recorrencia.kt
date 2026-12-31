package br.com.rodorush.noazul.recorrencia

import br.com.rodorush.noazul.lancamento.Natureza
import java.time.LocalDate
import java.time.YearMonth

/** Como a recorrência acha os dias dela, com o valor gravado no Firestore e o maior [Recorrencia.dia] que aceita. */
enum class RegraDoDia(val valor: String, val diaMax: Int) {
    /** Num dia fixo do mês, de 1 a 31. No mês mais curto, vale o último dia: o 31 cai em 30/04. */
    DIA_FIXO("fixo", 31),

    /** No N-ésimo dia útil, de 1 a 23, como o salário do 5º dia útil. No mês com menos, vale o último. */
    DIA_UTIL("util", 23),

    /** A cada tantas semanas, de 1 a 4, a partir de um dia: cai sempre no mesmo dia da semana. */
    SEMANAS("semanas", 4),
    ;

    companion object {
        fun de(valor: String?): RegraDoDia? = entries.firstOrNull { it.valor == valor }
    }
}

/**
 * Lançamento que se repete todo mês ou a cada tantas semanas, de onde o previsto nasce sozinho. Receita, despesa e
 * transferência se repetem, com valor fixo. Ninguém apaga uma recorrência: ela é [arquivada], e o
 * previsto que ela gerou continua apontando para ela.
 *
 * @property id id do documento no Firestore. Vazio numa recorrência nova, que ganha o id ao ser salva.
 * @property valorCentavos valor com o sinal do lado do caixa, como no lançamento: a receita é positiva,
 * e a despesa, negativa.
 * @property dia o dia do mês, o N do N-ésimo dia útil ou o número de semanas, conforme a [regra].
 * @property inicio o primeiro dia da de semanas, de onde se contam os outros. Só ela o tem.
 * @property conta id da conta do fluxo de caixa, ou `null` para o caixa como um todo.
 * @property contraConta id da outra conta própria, só na transferência, como no lançamento.
 * @property categoria id da categoria ou da subcategoria, ou `null` para "sem categoria".
 * @property geradoAte o último mês cujo previsto já nasceu, ou `null` antes da primeira geração. A
 * geração segue nos meses depois dele, e o previsto apagado de um mês já gerado não renasce.
 * @property valorConfirmado se o previsto dela nasce com o valor confirmado, como o do aluguel.
 */
data class Recorrencia(
    val id: String,
    val descricao: String,
    val valorCentavos: Long,
    val natureza: Natureza,
    val regra: RegraDoDia,
    val dia: Int,
    val conta: String? = null,
    val categoria: String? = null,
    val geradoAte: YearMonth? = null,
    val arquivada: Boolean = false,
    val valorConfirmado: Boolean = false,
    val contraConta: String? = null,
    val inicio: LocalDate? = null,
)
