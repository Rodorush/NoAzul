package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.io.File
import java.time.LocalDate
import java.time.YearMonth
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

/**
 * Teste de aceitação com a planilha real, que o git ignora. Lê o resultado do leitor, gerado por
 * `node scripts/planilha.mjs dados-reais/planilha.xlsx --json dados-reais/planilha.json`, e é
 * pulado sem ele. Nenhum valor real fica no código: o gabarito é o S.Acumulado da própria
 * planilha.
 */
class SaldoProjetadoPlanilhaTest {

    private val contas = listOf(
        Conta(INVESTIMENTO, "Investimento", TipoConta.INVESTIMENTO, "p"),
        Conta(CAIXA, "Caixa", TipoConta.CAIXA, "p"),
    )

    @Test
    fun `o saldo final, a ultima linha do fluxo e o menor saldo de cada aba sao os da planilha`() {
        val arquivo = File("../dados-reais/planilha.json")
        assumeTrue("sem dados-reais/planilha.json", arquivo.exists())
        val abas = JSONObject(arquivo.readText()).getJSONArray("abas")
        assertTrue("nenhuma aba mensal", abas.length() > 0)

        for (i in 0 until abas.length()) {
            val aba = abas.getJSONObject(i)
            val nome = aba.getString("aba")
            assertEquals("erros na aba $nome: corrija e rode o planilha.mjs de novo", 0, aba.getJSONArray("erros").length())
            val mes = YearMonth.parse(aba.getString("mes"))
            val ancora = aba.getJSONObject("ancora")
            val linhas = aba.getJSONArray("lancamentos")

            val ancoras = listOf(Ancora(null, LocalDate.parse(ancora.getString("conferidaEm")), ancora.getLong("valorCentavos")))
            val lancamentos = (0 until linhas.length()).map { lancamento(linhas.getJSONObject(it)) }
            val projecao = SaldoProjetado.projetar(ancoras, lancamentos, contas, mes.atDay(1), mes.atEndOfMonth())!!
            val fluxo = FluxoDoMes.de(ancoras, lancamentos, contas, mes)

            val gabarito = aba.getJSONObject("saldoPlanilha")
            val menor = gabarito.getJSONObject("menor")
            assertEquals("saldo final da aba $nome", gabarito.getLong("finalCentavos"), projecao.final.saldoCentavos)
            assertEquals("última linha do fluxo da aba $nome", gabarito.getLong("finalCentavos"), fluxo.saldoFinal)
            assertEquals(
                "menor saldo da aba $nome",
                SaldoDoDia(LocalDate.parse(menor.getString("data")), menor.getLong("valorCentavos")),
                projecao.menor,
            )
        }
    }

    /** O lançamento com o status que a planilha mostra, sem a troca do mês fechado. */
    private fun lancamento(json: JSONObject): Lancamento {
        val natureza = requireNotNull(Natureza.de(json.getString("natureza")))
        val contraConta = json.optJSONObject("destino")?.let { if (it.getString("tipo") == "investimento") INVESTIMENTO else CAIXA }
        return Lancamento(
            id = "",
            data = LocalDate.parse(json.getString("data")),
            descricao = json.getString("descricao"),
            valorCentavos = json.getLong("valorCentavos"),
            status = requireNotNull(StatusLancamento.de(json.getString("statusPlanilha"))),
            natureza = natureza,
            contraConta = contraConta.takeIf { natureza == Natureza.TRANSFERENCIA },
        )
    }

    private companion object {
        const val INVESTIMENTO = "investimento"
        const val CAIXA = "outra-caixa"
    }
}
