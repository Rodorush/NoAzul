package br.com.rodorush.noazul.casos

import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fatura.ProjecaoDaFatura
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import br.com.rodorush.noazul.fluxo.MenorSaldo
import br.com.rodorush.noazul.fluxo.MenoresSaldos
import br.com.rodorush.noazul.fluxo.SaldoDoDia
import br.com.rodorush.noazul.fluxo.SaldoProjetado
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.recorrencia.DiasUteis
import java.io.File
import java.time.LocalDate
import java.time.YearMonth
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

/**
 * Os casos de `casos/`, na raiz do repositório: casas inventadas com o resultado esperado. A página web lê os
 * mesmos arquivos (`hosting/src/regras/casos.test.ts`), e é por eles que as regras escritas nos dois lados
 * não se afastam. O formato está no README, em Testes.
 */
@RunWith(Parameterized::class)
class CasosTest(@Suppress("unused") private val nome: String, private val caso: JSONObject) {

    @Test
    fun `o app da o resultado do caso`() {
        soComOsCampos(caso, CAMPOS_DO_CASO)
        val esperado = caso.getJSONObject("esperado")
        require(campos(esperado).isNotEmpty()) { "o caso não espera nada" }

        val obtido = JSONObject()
        for (parte in campos(esperado)) obtido.put(parte, resultado(parte, esperado.get(parte)))
        assertEquals(texto(esperado), texto(obtido))
    }

    /** O que o app dá na [parte] do esperado. As perguntas, como o mês do fluxo, vêm do próprio [esperado]. */
    private fun resultado(parte: String, esperado: Any): Any = when (parte) {
        "feriados" -> JSONObject().apply {
            for (ano in campos(esperado as JSONObject)) put(ano, JSONArray(DiasUteis.feriados(ano.toInt()).sorted().map { "$it" }))
        }
        "proximoUtil" -> JSONObject().apply {
            for (dia in campos(esperado as JSONObject)) put(dia, "${DiasUteis.proximoUtil(LocalDate.parse(dia))}")
        }
        "faturas" -> JSONArray(Faturas.de(compras, cartoes, lancamentos).map(::fatura))
        "projecao" -> JSONArray(projetadas(requireNotNull(hoje) { "falta o hoje" }).map(::projetada))
        "saldo" -> JSONArray(objetos(esperado as JSONArray).map(::saldo))
        "fluxo" -> JSONArray(objetos(esperado as JSONArray).map(::fluxo))
        "menores" -> menores(requireNotNull(hoje) { "falta o hoje" })
        "conferencia" -> conferencia(requireNotNull(hoje) { "falta o hoje" })
        else -> error("o caso espera \"$parte\", que o teste não conhece")
    }

    private val hoje = caso.dia("hoje")

    private val contas = lista("contas", "id", "tipo", "fluxoDeCaixa", "arquivada") {
        val tipo = requireNotNull(TipoConta.de(it.getString("tipo")))
        Conta(
            id = it.getString("id"),
            nome = it.getString("id"),
            tipo = tipo,
            titular = "p1",
            arquivada = it.optBoolean("arquivada"),
            fluxoDeCaixa = it.optBoolean("fluxoDeCaixa", tipo == TipoConta.CAIXA),
        )
    }

    private val cartoes = lista("cartoes", "id", "nome", "contaDebito", "diaFechamento", "diaVencimento", "arquivada") {
        Cartao(
            id = it.getString("id"),
            nome = it.getString("nome"),
            titular = "p1",
            contaDebito = it.getString("contaDebito"),
            diaFechamento = it.getInt("diaFechamento"),
            diaVencimento = it.getInt("diaVencimento"),
            arquivada = it.optBoolean("arquivada"),
        )
    }

    private val ancoras = lista("ancoras", "conta", "data", "valorCentavos") {
        Ancora(it.textoOuNull("conta"), LocalDate.parse(it.getString("data")), it.getLong("valorCentavos"))
    }

    private val compras = lista("compras", "id", "cartao", "data", "valorCentavos", "parcelas", "origem", "estornadaEm") {
        Compra(
            id = it.getString("id"),
            cartao = it.getString("cartao"),
            data = LocalDate.parse(it.getString("data")),
            descricao = it.getString("id"),
            valorCentavos = it.getLong("valorCentavos"),
            parcelas = it.optInt("parcelas", 1),
            origem = requireNotNull(Origem.de(it.optString("origem", "manual"))),
            estornadaEm = it.dia("estornadaEm"),
        )
    }

    private val lancamentos = lista(
        "lancamentos", "id", "data", "descricao", "valorCentavos", "status", "natureza", "origem", "conta", "contraConta", "cartao",
    ) {
        val valor = it.getLong("valorCentavos")
        Lancamento(
            id = it.getString("id"),
            data = LocalDate.parse(it.getString("data")),
            descricao = it.optString("descricao", it.getString("id")),
            valorCentavos = valor,
            status = requireNotNull(StatusLancamento.de(it.getString("status"))),
            natureza = requireNotNull(Natureza.de(it.optString("natureza", if (valor > 0) "receita" else "despesa"))),
            origem = requireNotNull(Origem.de(it.optString("origem", "manual"))),
            conta = it.textoOuNull("conta"),
            contraConta = it.textoOuNull("contraConta"),
            cartao = it.textoOuNull("cartao"),
        )
    }

    private fun projetadas(hoje: LocalDate) =
        ProjecaoDaFatura.projetar(Faturas.de(compras, cartoes, lancamentos), compras, cartoes, hoje)

    /** Os lançamentos com as faturas que ainda não foram gravadas, como a tela junta os dois. */
    private val comFaturas: List<Lancamento>
        get() = lancamentos + (hoje?.let(::projetadas) ?: Faturas.de(compras, cartoes, lancamentos)).filter { it.gravada == null }.map { it.noFluxo }

    private fun fatura(f: Fatura) = JSONObject()
        .put("id", f.id)
        .put("fecha", "${f.fechamento}")
        .put("vence", "${f.vencimento}")
        .put("itens", JSONArray(f.itens.map { JSONArray(listOf(it.compra.id, it.parcela, it.valorCentavos, nomeDe(it.situacao), "${it.data}")) }))
        .put("soma", f.somaCentavos)
        .put("gravada", if (f.gravada == null) null else true)
        .put(
            "lancamento",
            f.lancamento.let { l ->
                JSONArray(
                    listOf("${l.data}", l.descricao, l.valorCentavos, l.status.valor, l.natureza.valor, l.origem.valor, l.conta, l.cartao),
                )
            },
        )

    private fun projetada(f: Fatura) = JSONObject()
        .put("id", f.id)
        .put("soma", f.somaCentavos)
        .put("noFluxo", f.noFluxo.valorCentavos)
        .put("aberta", f.aberta(hoje!!))
        .put("porDia", f.projecao?.porDiaCentavos)
        .put("dias", f.projecao?.dias)
        .put("cicloInteiro", f.projecao?.cicloInteiro?.takeIf { it })

    private fun saldo(pergunta: JSONObject): JSONObject {
        val inicio = LocalDate.parse(pergunta.getString("inicio"))
        val fim = LocalDate.parse(pergunta.getString("fim"))
        val conta = pergunta.textoOuNull("conta")
        val r = JSONObject().put("inicio", "$inicio").put("fim", "$fim").put("conta", conta)
        val projecao = try {
            SaldoProjetado.projetar(ancoras, comFaturas, contas, inicio, fim, conta) ?: return r.put("semSaldo", true)
        } catch (_: IllegalArgumentException) {
            return r.put("recusado", true)
        }
        val muda = JSONObject()
        projecao.dias.forEachIndexed { i, dia ->
            if (i == 0 || dia.saldoCentavos != projecao.dias[i - 1].saldoCentavos) muda.put("${dia.data}", dia.saldoCentavos)
        }
        return r.put("dias", projecao.dias.size).put("muda", muda).put("menor", dia(projecao.menor)).put("final", projecao.final.saldoCentavos)
    }

    private fun fluxo(pergunta: JSONObject): JSONObject {
        val mes = YearMonth.parse(pergunta.getString("mes"))
        val f = FluxoDoMes.de(ancoras, comFaturas, contas, mes, pergunta.textoOuNull("conta"))
        return JSONObject()
            .put("mes", "${f.mes}")
            .put("conta", f.conta)
            .put("desde", FluxoDoMes.desde(ancoras, contas, mes)?.toString())
            .put("anterior", f.saldoAnterior)
            .put("linhas", JSONArray(f.linhas.map { JSONArray(listOf(it.lancamento.id, it.valor, it.saldo, nomeDe(it.coluna))) }))
            .put("final", f.saldoFinal)
    }

    private fun menores(hoje: LocalDate): JSONObject {
        val noBanco = caso.optJSONObject("noBanco") ?: JSONObject()
        fun menor(m: MenorSaldo) = JSONObject()
            .put("conta", m.conta?.id)
            .put("menor", dia(m.menor))
            .put("negativoEm", m.primeiroNegativo?.toString())

        val m = MenoresSaldos.de(ancoras, comFaturas, contas, hoje)
        return JSONObject()
            .put("ate", "${m.ate}")
            .put("contas", JSONArray(m.contas.map(::menor)))
            .put("total", m.total?.let(::menor))
            .put(
                "noVermelho",
                JSONArray(
                    m.noVermelho.map {
                        val conta = it.conta?.id
                        JSONArray(listOf(conta, nomeDe(it.aviso(hoje, if (conta != null && noBanco.has(conta)) noBanco.getLong(conta) else null))))
                    },
                ),
            )
    }

    private fun conferencia(hoje: LocalDate): JSONObject {
        val c = Conferencia.de(ancoras, comFaturas, contas, hoje)
        return JSONObject()
            .put("contas", JSONArray(c.contas.map { JSONArray(listOf(it.conta.id, it.esperadoNoBanco, it.conferidaEm?.toString())) }))
            .put("total", c.total)
            .put("conferidaEm", c.conferidaEm?.toString())
            .put("emDiasDiferentes", c.emDiasDiferentes.takeIf { it })
            .put("semConferencia", c.contasSemConferencia.takeIf { it > 0 })
    }

    private fun dia(s: SaldoDoDia) = JSONArray(listOf("${s.data}", s.saldoCentavos))

    /** Os itens da lista [campo] do caso, vazia se ele não a traz, lidos por [ler]. */
    private fun <T> lista(campo: String, vararg campos: String, ler: (JSONObject) -> T): List<T> =
        objetos(caso.optJSONArray(campo) ?: JSONArray()).map {
            soComOsCampos(it, campos.toSet())
            ler(it)
        }

    companion object {
        private val DA_CASA = setOf("hoje", "contas", "cartoes", "ancoras", "compras", "lancamentos", "noBanco")
        private val CAMPOS_DO_CASO = DA_CASA + setOf("nome", "esperado")

        /** Cada caso com o arquivo dele no nome. O que o caso não traz vem da `casa` do arquivo. */
        @JvmStatic
        @Parameterized.Parameters(name = "{0}")
        fun casos(): List<Array<Any>> {
            val arquivos = File("../casos").listFiles { f -> f.extension == "json" }.orEmpty().sorted()
            require(arquivos.isNotEmpty()) { "nenhum arquivo em casos/" }
            return arquivos.flatMap { arquivo ->
                val raiz = JSONObject(arquivo.readText())
                soComOsCampos(raiz, setOf("sobre", "casa", "casos"))
                val casa = raiz.optJSONObject("casa") ?: JSONObject()
                soComOsCampos(casa, DA_CASA)
                val casos = objetos(raiz.getJSONArray("casos"))
                require(casos.isNotEmpty()) { "nenhum caso em ${arquivo.name}" }
                casos.map { caso ->
                    for (campo in campos(casa)) if (!caso.has(campo)) caso.put(campo, casa.get(campo))
                    arrayOf<Any>("${arquivo.nameWithoutExtension}: ${caso.getString("nome")}", caso)
                }
            }
        }

        /** O campo escrito errado reprova, em vez de sumir da conta. */
        private fun soComOsCampos(json: JSONObject, campos: Set<String>) {
            val estranhos = campos(json) - campos
            require(estranhos.isEmpty()) { "campo desconhecido: $estranhos" }
        }

        private fun campos(json: JSONObject): Set<String> = json.keys().asSequence().toSet()

        private fun objetos(lista: JSONArray): List<JSONObject> = (0 until lista.length()).map(lista::getJSONObject)

        private fun JSONObject.textoOuNull(campo: String): String? = if (has(campo)) getString(campo) else null

        private fun JSONObject.dia(campo: String): LocalDate? = textoOuNull(campo)?.let(LocalDate::parse)

        /** `JA_ESTA_E_PIORA` vira `jaEstaEPiora`, como no TypeScript. */
        private fun nomeDe(valor: Enum<*>): String =
            valor.name.lowercase().split("_").joinToString("") { it.replaceFirstChar(Char::uppercase) }.replaceFirstChar(Char::lowercase)

        /** O [valor] do JSON com os campos em ordem, um por linha, para a diferença aparecer no relatório. */
        private fun texto(valor: Any?, recuo: String = ""): String = when (valor) {
            is JSONObject -> campos(valor).sorted().joinToString("") { "\n$recuo$it: ${texto(valor.get(it), "$recuo  ")}" }
            is JSONArray -> (0 until valor.length()).joinToString(", ", "[", "]") { texto(valor.get(it), "$recuo  ") }
            else -> "$valor"
        }
    }
}
