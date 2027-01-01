package br.com.rodorush.noazul.recorrencia

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.MonthDay
import java.time.YearMonth

/**
 * Os dias úteis do calendário bancário: de segunda a sexta, fora os feriados nacionais e os dias sem
 * expediente bancário (Carnaval, Sexta-feira Santa e Corpus Christi), como no calendário da ANBIMA.
 * Feriado municipal não entra: o app não sabe a cidade, e o previsto se corrige à mão.
 */
object DiasUteis {

    /** Os feriados nacionais de data fixa, das Leis 662/1949 e 6.802/1980. */
    private val FIXOS = listOf(
        MonthDay.of(1, 1),
        MonthDay.of(4, 21),
        MonthDay.of(5, 1),
        MonthDay.of(9, 7),
        MonthDay.of(10, 12),
        MonthDay.of(11, 2),
        MonthDay.of(11, 15),
        MonthDay.of(12, 25),
    )

    /** O Dia Nacional de Zumbi e da Consciência Negra, feriado nacional desde 2024 (Lei 14.759/2023). */
    private val CONSCIENCIA_NEGRA = MonthDay.of(11, 20)
    private const val CONSCIENCIA_NEGRA_DESDE = 2024

    /** O domingo de Páscoa do [ano], pelo algoritmo de Meeus/Jones/Butcher, do calendário gregoriano. */
    fun pascoa(ano: Int): LocalDate {
        val a = ano % 19
        val b = ano / 100
        val c = ano % 100
        val d = b / 4
        val e = b % 4
        val f = (b + 8) / 25
        val g = (b - f + 1) / 3
        val h = (19 * a + b - d - g + 15) % 30
        val i = c / 4
        val k = c % 4
        val l = (32 + 2 * e + 2 * i - h - k) % 7
        val m = (a + 11 * h + 22 * l) / 451
        val mes = (h + l - 7 * m + 114) / 31
        val dia = (h + l - 7 * m + 114) % 31 + 1
        return LocalDate.of(ano, mes, dia)
    }

    /**
     * Os dias sem expediente bancário do [ano]: os feriados nacionais, a segunda e a terça de Carnaval,
     * a Sexta-feira Santa e Corpus Christi.
     */
    fun feriados(ano: Int): Set<LocalDate> {
        val pascoa = pascoa(ano)
        val fixos = FIXOS + listOfNotNull(CONSCIENCIA_NEGRA.takeIf { ano >= CONSCIENCIA_NEGRA_DESDE })
        return buildSet {
            fixos.forEach { add(it.atYear(ano)) }
            add(pascoa.minusDays(48))
            add(pascoa.minusDays(47))
            add(pascoa.minusDays(2))
            add(pascoa.plusDays(60))
        }
    }

    fun ehDiaUtil(dia: LocalDate): Boolean = diaUtil(dia, feriados(dia.year))

    /** O [dia], se ele é dia útil, ou o primeiro dia útil depois dele. */
    fun proximoUtil(dia: LocalDate): LocalDate = generateSequence(dia) { it.plusDays(1) }.first(::ehDiaUtil)

    /** O [dia], se ele é dia útil, ou o dia útil mais perto dele, antes ou depois. Na mesma distância, o de antes. */
    fun utilMaisProximo(dia: LocalDate): LocalDate = generateSequence(0L) { it + 1 }.firstNotNullOf { n ->
        listOf(dia.minusDays(n), dia.plusDays(n)).firstOrNull(::ehDiaUtil)
    }

    /**
     * O [n]-ésimo dia útil do [mes], a partir de 1. Se o mês tem menos de [n] dias úteis, vale o
     * último dele.
     */
    fun enesimo(mes: YearMonth, n: Int): LocalDate {
        require(n >= 1) { "o dia útil começa em 1" }
        val feriados = feriados(mes.year)
        val uteis = (1..mes.lengthOfMonth()).map(mes::atDay).filter { diaUtil(it, feriados) }
        return uteis.getOrElse(n - 1) { uteis.last() }
    }

    private fun diaUtil(dia: LocalDate, feriados: Set<LocalDate>): Boolean =
        dia.dayOfWeek != DayOfWeek.SATURDAY && dia.dayOfWeek != DayOfWeek.SUNDAY && dia !in feriados
}
