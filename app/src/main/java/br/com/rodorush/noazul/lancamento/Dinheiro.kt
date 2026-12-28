package br.com.rodorush.noazul.lancamento

import java.math.BigDecimal
import java.text.NumberFormat
import java.util.Locale

/** Valor em centavos digitado e mostrado em reais, sem passar por `Double`. */
object Dinheiro {

    private val BRASIL: Locale = Locale.forLanguageTag("pt-BR")

    /** Dígitos de reais aceitos, folgados para qualquer valor da casa e longe do limite do `Long`. */
    private const val REAIS_MAX = 13

    private val REAIS = Regex("[0-9]{1,$REAIS_MAX}")
    private val CENTAVOS = Regex("[0-9]{0,2}")
    private val MILHAR = Regex("[0-9]{1,3}(\\.[0-9]{3})+")

    /**
     * Centavos do valor digitado, sem sinal: "1.234,56", "1234,56", "1234.56" e "12" valem. O ponto
     * é separador de milhar, menos quando é o único e tem um ou dois dígitos depois, como em
     * "12.5". O sinal vem da natureza do lançamento, não do texto.
     *
     * @return os centavos, ou `null` se o texto não é um valor.
     */
    fun centavosDe(texto: String): Long? {
        val limpo = texto.replace("R$", "").filterNot { it.isWhitespace() }
        if (limpo.isEmpty()) return null
        val (reais, centavos) = when {
            ',' in limpo -> limpo.substringBeforeLast(',') to limpo.substringAfterLast(',')
            limpo.count { it == '.' } == 1 && limpo.substringAfter('.').length in 1..2 ->
                limpo.substringBefore('.') to limpo.substringAfter('.')
            else -> limpo to ""
        }
        val inteiro = when {
            reais.isEmpty() -> "0"
            MILHAR.matches(reais) -> reais.replace(".", "")
            else -> reais
        }
        if (!REAIS.matches(inteiro) || !CENTAVOS.matches(centavos)) return null
        return inteiro.toLong() * 100 + centavos.padEnd(2, '0').toLong()
    }

    /**
     * Centavos de um saldo digitado, que pode ser negativo: o "-" vem no começo, antes ou depois do
     * "R$". O resto segue [centavosDe].
     *
     * @return os centavos com o sinal, ou `null` se o texto não é um valor.
     */
    fun centavosComSinalDe(texto: String): Long? {
        val limpo = texto.replace("R$", "").filterNot { it.isWhitespace() }
        val negativo = limpo.startsWith('-')
        val centavos = centavosDe(limpo.removePrefix("-")) ?: return null
        return if (negativo) -centavos else centavos
    }

    /**
     * O saldo digitado com o sinal trocado, para o teclado que não tem a tecla "-". O campo vazio fica
     * com o "-" à espera do valor. Vale para o que [centavosComSinalDe] lê, com o "-" antes ou depois do "R$".
     */
    fun trocarSinal(texto: String): String {
        val negativo = texto.replace("R$", "").trimStart().startsWith('-')
        return if (negativo) texto.replaceFirst("-", "") else "-" + texto.trimStart()
    }

    /** O valor em reais, com o sinal: "-R$ 1.234,56". */
    fun formatar(centavos: Long): String =
        NumberFormat.getCurrencyInstance(BRASIL).format(BigDecimal.valueOf(centavos, 2))

    /** O valor sem sinal e sem milhar, para editar: "1234,56". */
    fun paraEditar(centavos: Long): String = BigDecimal.valueOf(centavos, 2).abs().toPlainString().replace('.', ',')

    /** O saldo com o sinal e sem milhar, para editar: "-1234,56". [centavosComSinalDe] o lê de volta. */
    fun paraEditarSaldo(centavos: Long): String = (if (centavos < 0) "-" else "") + paraEditar(centavos)
}
