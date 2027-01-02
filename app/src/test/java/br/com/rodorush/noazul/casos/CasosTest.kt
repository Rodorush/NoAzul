package br.com.rodorush.noazul.casos

import br.com.rodorush.noazul.cadastro.Banco
import br.com.rodorush.noazul.cadastro.Cadastro
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.Pessoa
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.cadastro.ValidacaoCadastro
import br.com.rodorush.noazul.cadastro.categoriasNaOrdem
import br.com.rodorush.noazul.cadastro.nomesDasContas
import br.com.rodorush.noazul.cadastro.subcontasDepoisDaMae
import br.com.rodorush.noazul.caixadeentrada.MotivoSemCadastro
import br.com.rodorush.noazul.caixadeentrada.Pendente
import br.com.rodorush.noazul.caixadeentrada.StatusPendente
import br.com.rodorush.noazul.caixadeentrada.receitasSemCategoria
import br.com.rodorush.noazul.captura.Allowlist
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.Fatura
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fatura.FinalDoCartao
import br.com.rodorush.noazul.fatura.ProjecaoDaFatura
import br.com.rodorush.noazul.fatura.SituacaoDoItem
import br.com.rodorush.noazul.fatura.ValidacaoCompra
import br.com.rodorush.noazul.fatura.camposDaCompra
import br.com.rodorush.noazul.fatura.comPrevista
import br.com.rodorush.noazul.fatura.previstasDosAvisos
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.ColunaDoFechamento
import br.com.rodorush.noazul.fluxo.Conferencia
import br.com.rodorush.noazul.fluxo.ContaNaConferencia
import br.com.rodorush.noazul.fluxo.Fechamento
import br.com.rodorush.noazul.fluxo.FechamentoDoMes
import br.com.rodorush.noazul.fluxo.FluxoDoMes
import br.com.rodorush.noazul.fluxo.LinhaDoFluxo
import br.com.rodorush.noazul.fluxo.MenorSaldo
import br.com.rodorush.noazul.fluxo.Patrimonio
import br.com.rodorush.noazul.fluxo.SaldoDoDia
import br.com.rodorush.noazul.fluxo.SaldoNoFim
import br.com.rodorush.noazul.fluxo.SaldoProjetado
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.Transferencia
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.lancamento.baixas
import br.com.rodorush.noazul.lancamento.camposDoLancamento
import br.com.rodorush.noazul.lancamento.comBaixa
import br.com.rodorush.noazul.lancamento.confirmado
import br.com.rodorush.noazul.lancamento.podeConfirmar
import br.com.rodorush.noazul.lancamento.podeMudar
import br.com.rodorush.noazul.lancamento.podeRealizar
import br.com.rodorush.noazul.lancamento.realizado
import br.com.rodorush.noazul.recorrencia.DiasUteis
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.Recorrencias
import br.com.rodorush.noazul.recorrencia.RegraDoDia
import br.com.rodorush.noazul.recorrencia.ValidacaoRecorrencia
import br.com.rodorush.noazul.recorrencia.camposDaRecorrencia
import br.com.rodorush.noazul.relatorio.Bloco
import br.com.rodorush.noazul.relatorio.GrupoDoFechamento
import br.com.rodorush.noazul.relatorio.ItemDoRelatorio
import br.com.rodorush.noazul.relatorio.ItensDoFechamento
import br.com.rodorush.noazul.relatorio.LinhaDoFechamento
import br.com.rodorush.noazul.relatorio.Relatorio
import br.com.rodorush.noazul.relatorio.Saldo
import br.com.rodorush.noazul.relatorio.SaldoDaCategoria
import br.com.rodorush.noazul.relatorio.Soma
import br.com.rodorush.noazul.sugestao.CamposDoLugar
import br.com.rodorush.noazul.sugestao.LugarConhecido
import br.com.rodorush.noazul.sugestao.LugaresConhecidos
import br.com.rodorush.noazul.sugestao.NomeDeLugar
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import br.com.rodorush.noazul.sugestao.SugestaoDeCategoria
import br.com.rodorush.noazul.sugestao.lugarDe
import br.com.rodorush.noazul.sugestao.nomeDoLugar
import br.com.rodorush.noazul.ui.cadastros.resumoDa
import java.io.File
import java.time.Instant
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
        "utilMaisProximo" -> JSONObject().apply {
            for (dia in campos(esperado as JSONObject)) put(dia, "${DiasUteis.utilMaisProximo(LocalDate.parse(dia))}")
        }
        "enesimoUtil" -> JSONObject().apply {
            for (mes in campos(esperado as JSONObject)) put(mes, enesimos(mes, esperado.getJSONObject(mes)))
        }
        "faturas" -> JSONArray(semProjecao.map(::fatura))
        "porFinal" ->
            JSONArray(semProjecao.map { JSONObject().put("id", it.id).put("grupos", gruposDoFinal(it)) })
        "porPagar" -> {
            val dia = requireNotNull(hoje) { "falta o hoje" }
            JSONArray(Faturas.porPagar(projetadas(dia), contas, dia).map { JSONArray(listOf(it.id, "${it.lancamento.data}", it.lancamento.valorCentavos)) })
        }
        "vizinhas" -> {
            val faturas = faturasDaCasa()
            JSONArray(
                faturas.map { f -> Faturas.vizinhas(faturas, f).let { JSONArray(listOf(f.id, it.anterior?.id, it.seguinte?.id)) } },
            )
        }
        "limite" -> {
            val dia = requireNotNull(hoje) { "falta o hoje" }
            JSONArray(
                cartoes.mapNotNull { c ->
                    Faturas.usoDoLimite(c, projetadas(dia), dia)?.let {
                        JSONArray(listOf(c.id, it.limiteCentavos, it.usadoCentavos, it.disponivelCentavos))
                    }
                },
            )
        }
        "projecao" -> JSONArray(projetadas(requireNotNull(hoje) { "falta o hoje" }).map(::projetada))
        "media" -> JSONArray(projetadas(requireNotNull(hoje) { "falta o hoje" }).filter { it.projecao != null }.map(::media))
        "saldo" -> JSONArray(objetos(esperado as JSONArray).map(::saldo))
        "fluxo" -> JSONArray(objetos(esperado as JSONArray).map(::fluxo))
        "ehProjecao" -> JSONArray(objetos(esperado as JSONArray).map(::ehProjecao))
        "topo" -> JSONArray(objetos(esperado as JSONArray).map(::topo))
        "menor" -> menor(requireNotNull(hoje) { "falta o hoje" }) ?: JSONObject.NULL
        "conferencia" -> conferencia(conferenciaDeHoje())
        "chequeEspecial" -> chequeEspecial(conferenciaDeHoje())
        "aConferir" -> aConferir(conferenciaDeHoje())
        "conferir" -> JSONArray(objetos(esperado as JSONArray).map { conferir(conferenciaPara(it.textoOuNull("conta")), it) })
        "patrimonio" -> patrimonio(requireNotNull(hoje) { "falta o hoje" })
        "foraDoFluxo" -> JSONArray(contas.filter { !it.fluxoDeCaixa }.flatMap { saldos(conferenciaPara(it.id)) })
        "valorDigitado" -> JSONObject().apply {
            for (texto in campos(esperado as JSONObject)) put(texto, Dinheiro.centavosDe(texto) ?: JSONObject.NULL)
        }
        "saldoDigitado" -> JSONObject().apply {
            for (texto in campos(esperado as JSONObject)) put(texto, Dinheiro.centavosComSinalDe(texto) ?: JSONObject.NULL)
        }
        "trocarSinal" -> JSONObject().apply {
            for (texto in campos(esperado as JSONObject)) put(texto, Dinheiro.trocarSinal(texto))
        }
        "valorParaEditar" -> JSONObject().apply {
            for (centavos in campos(esperado as JSONObject)) put(centavos, Dinheiro.paraEditar(centavos.toLong()))
        }
        "saldoParaEditar" -> JSONObject().apply {
            for (centavos in campos(esperado as JSONObject)) put(centavos, Dinheiro.paraEditarSaldo(centavos.toLong()))
        }
        "transferencia" -> JSONArray(objetos(esperado as JSONArray).map { transferencia(it, Transferencia::gravacao) })
        "transferenciaDaRecorrencia" ->
            JSONArray(objetos(esperado as JSONArray).map { transferencia(it, Transferencia::gravacaoDaRecorrencia) })
        "deEPara" -> JSONArray(objetos(esperado as JSONArray).map(::deEPara))
        "validarLancamento" -> JSONArray(objetos(esperado as JSONArray).map(::validarLancamento))
        "validarCompra" -> JSONArray(objetos(esperado as JSONArray).map(::validarCompra))
        "finalDaCompra" -> JSONArray(objetos(esperado as JSONArray).map(::finalDaCompra))
        "realizar" -> JSONArray(objetos(esperado as JSONArray).map(::realizar))
        "confirmar" -> JSONArray(objetos(esperado as JSONArray).map(::confirmar))
        "fechamento" -> JSONArray(objetos(esperado as JSONArray).map(::fechamento))
        "itensDoFechamento" -> JSONArray(objetos(esperado as JSONArray).map(::itensDoFechamento))
        "relatorio" -> JSONArray(objetos(esperado as JSONArray).map(::relatorio))
        "podeRealizar" -> JSONObject().apply {
            val dia = requireNotNull(hoje) { "falta o hoje" }
            val faturas = projetadas(dia)
            for (id in campos(esperado as JSONObject)) put(id, podeRealizar(comFaturas.single { it.id == id }, faturas.firstOrNull { it.id == id }, dia))
        }
        "podeMudar" -> JSONObject().apply {
            val faturas = semProjecao
            for (id in campos(esperado as JSONObject)) put(id, podeMudar(comFaturas.single { it.id == id }, faturas.firstOrNull { it.id == id }))
        }
        "baixas" -> JSONObject().apply {
            val achadas = baixas(lancamentos)
            for (id in campos(esperado as JSONObject)) put(id, achadas[id]?.let { baixa(it, lancamentos.single { l -> l.id == id }) } ?: JSONObject.NULL)
        }
        "previstasDosAvisos" -> JSONObject().apply {
            val achadas = previstasDosAvisos(compras)
            assertEquals("nenhuma prevista serve a duas", achadas.size, achadas.values.toSet().size)
            for (id in campos(esperado as JSONObject)) put(id, achadas[id]?.let { confirmacao(it, compras.single { c -> c.id == id }) } ?: JSONObject.NULL)
        }
        "documento" -> JSONArray(objetos(esperado as JSONArray).map(::documento))
        "avisos" -> JSONArray(objetos(esperado as JSONArray).map(::aviso))
        "receitasSemCategoria" -> JSONArray(receitasSemCategoria(lancamentos, contas).map { it.id })
        "statusPendentes" -> JSONArray(StatusPendente.entries.map { it.valor })
        "motivos" -> JSONArray(MotivoSemCadastro.entries.map { it.valor })
        "bancos" -> JSONObject(Allowlist.nomes)
        "nomeDoLugar" -> JSONObject().apply {
            for (texto in campos(esperado as JSONObject)) put(texto, JSONArray(listOf(lugarDe(texto), nomeDoLugar(texto))))
        }
        "nomeDado" -> JSONObject().apply { for (id in campos(esperado as JSONObject)) put(id, nomeDado(id) ?: JSONObject.NULL) }
        "darNome" -> JSONArray(objetos(esperado as JSONArray).map(::darNome))
        "sugeridaPara" -> JSONArray(objetos(esperado as JSONArray).map(::sugeridaPara))
        "sugeridas" -> JSONObject().apply { for (id in campos(esperado as JSONObject)) put(id, sugerida(id) ?: JSONObject.NULL) }
        "lugares" -> JSONObject().apply {
            for (texto in campos(esperado as JSONObject)) put(texto, JSONArray(lugaresConhecidos.para(texto).map(::lugar)))
        }
        "tocar" -> JSONArray(objetos(esperado as JSONArray).map(::tocar))
        "validarPessoa" -> JSONArray(objetos(esperado as JSONArray).map { validarCadastro(it, pessoa(com("pessoa", it.getJSONObject("com")))) })
        "validarConta" -> JSONArray(objetos(esperado as JSONArray).map { validarCadastro(it, conta(com("conta", it.getJSONObject("com")))) })
        "validarCartao" -> JSONArray(objetos(esperado as JSONArray).map { validarCadastro(it, cartao(com("cartao", it.getJSONObject("com")))) })
        "validarCategoria" -> JSONArray(objetos(esperado as JSONArray).map { validarCadastro(it, categoria(com("categoria", it.getJSONObject("com")))) })
        "diasDaRecorrencia" -> JSONArray(objetos(esperado as JSONArray).map(::diasDaRecorrencia))
        "previstosDaRecorrencia" -> JSONArray(objetos(esperado as JSONArray).map(::previstosDaRecorrencia))
        "gerar" -> JSONArray(objetos(esperado as JSONArray).map(::gerar))
        "salvarRecorrencia" -> JSONArray(objetos(esperado as JSONArray).map(::salvarRecorrencia))
        "validarRecorrencia" -> JSONArray(objetos(esperado as JSONArray).map(::validarRecorrencia))
        "finaisDigitados" -> JSONObject().apply {
            for (texto in campos(esperado as JSONObject)) put(texto, ValidacaoCadastro.finais(texto)?.let { JSONArray(it) } ?: JSONObject.NULL)
        }
        "resumos" -> JSONObject().apply { for (id in campos(esperado as JSONObject)) put(id, resumo(id)) }
        "nomesDasContas" -> nomesDasContas(contas).let { nomes ->
            JSONArray(subcontasDepoisDaMae(contas).map { JSONArray(listOf(it.id, nomes.getValue(it.id))) })
        }
        "categoriasNaOrdem" -> JSONArray(categoriasNaOrdem(categorias).map { it.id })
        "bancosDoCadastro" -> JSONArray(Banco.entries.map { JSONArray(listOf(it.valor, it.nome)) })
        "fechamEmDiaUtil" -> JSONArray(Banco.entries.filter { it.fechaEmDiaUtil }.map { it.valor })
        else -> error("o caso espera \"$parte\", que o teste não conhece")
    }

    private val hoje = caso.dia("hoje")

    private val pessoas = objetos(caso.optJSONArray("pessoas") ?: JSONArray()).map(::pessoa)

    private val contas = objetos(caso.optJSONArray("contas") ?: JSONArray()).map(::conta)

    private val cartoes = objetos(caso.optJSONArray("cartoes") ?: JSONArray()).map(::cartao)

    private val ancoras = lista("ancoras", "conta", "data", "valorCentavos") {
        Ancora(it.textoOuNull("conta"), LocalDate.parse(it.getString("data")), it.getLong("valorCentavos"))
    }

    private val categorias = objetos(caso.optJSONArray("categorias") ?: JSONArray()).map(::categoria)

    private val compras = objetos(caso.optJSONArray("compras") ?: JSONArray()).map(::compra)

    private val lancamentos = objetos(caso.optJSONArray("lancamentos") ?: JSONArray()).map(::lancamento)

    private val nomesDosLugares = NomesDosLugares(
        lista("nomesDosLugares", "lugar", "nome") { NomeDeLugar(it.getString("lugar"), it.getString("nome")) },
    )

    private val cadastros = Cadastros(pessoas, contas, cartoes, categorias, nomesDosLugares)

    private fun pessoa(json: JSONObject): Pessoa {
        soComOsCampos(json, setOf("id", "nome", "nomeCompleto", "entrouNoApp", "arquivada"))
        return Pessoa(
            id = json.getString("id"),
            nome = json.getString("nome"),
            uid = if (json.optBoolean("entrouNoApp")) "uid" else null,
            arquivada = json.optBoolean("arquivada"),
            nomeCompleto = json.textoOuNull("nomeCompleto"),
        )
    }

    private fun conta(json: JSONObject): Conta {
        soComOsCampos(json, CAMPOS_DA_CONTA)
        val tipo = requireNotNull(TipoConta.de(json.getString("tipo")))
        return Conta(
            id = json.getString("id"),
            nome = json.optString("nome", json.getString("id")),
            tipo = tipo,
            titular = json.optString("titular", "p1"),
            arquivada = json.optBoolean("arquivada"),
            fluxoDeCaixa = json.optBoolean("fluxoDeCaixa", tipo == TipoConta.CAIXA),
            banco = json.banco(),
            mae = json.textoOuNull("mae"),
            recebeCashback = json.optBoolean("recebeCashback"),
            chequeEspecialCentavos = json.centavosOuNull("chequeEspecialCentavos"),
        )
    }

    private fun cartao(json: JSONObject): Cartao {
        soComOsCampos(
            json,
            setOf("id", "nome", "titular", "contaDebito", "diaFechamento", "diaVencimento", "banco", "finais", "arquivada", "limiteCentavos"),
        )
        val finais = json.optJSONArray("finais") ?: JSONArray()
        return Cartao(
            id = json.getString("id"),
            nome = json.getString("nome"),
            titular = json.optString("titular", "p1"),
            contaDebito = json.getString("contaDebito"),
            diaFechamento = json.getInt("diaFechamento"),
            diaVencimento = json.getInt("diaVencimento"),
            arquivada = json.optBoolean("arquivada"),
            banco = json.banco(),
            finais = (0 until finais.length()).map(finais::getString),
            limiteCentavos = json.centavosOuNull("limiteCentavos"),
        )
    }

    private fun categoria(json: JSONObject): Categoria {
        soComOsCampos(json, setOf("id", "nome", "mae", "arquivada"))
        return Categoria(
            id = json.getString("id"),
            nome = json.optString("nome", json.getString("id")),
            mae = json.textoOuNull("mae"),
            arquivada = json.optBoolean("arquivada"),
        )
    }

    private fun JSONObject.banco(): Banco? = textoOuNull("banco")?.let { requireNotNull(Banco.de(it)) }

    private fun validarCadastro(pergunta: JSONObject, cadastro: Cadastro) =
        copia(pergunta, "com").put("erro", ValidacaoCadastro.validar(cadastro, cadastros)?.let(::nomeDe))

    private fun resumo(id: String): JSONObject {
        val r = resumoDa(pessoas.single { it.id == id }, cadastros)
        return JSONObject().put("contas", r.contas).put("cartoes", r.cartoes).put("entrouNoApp", r.entrouNoApp)
    }

    private fun compra(json: JSONObject): Compra {
        soComOsCampos(json, CAMPOS_DA_COMPRA)
        return Compra(
            id = json.getString("id"),
            cartao = json.getString("cartao"),
            data = LocalDate.parse(json.getString("data")),
            descricao = json.optString("descricao", json.getString("id")),
            valorCentavos = json.getLong("valorCentavos"),
            parcelas = json.optInt("parcelas", 1),
            categoria = json.textoOuNull("categoria"),
            origem = requireNotNull(Origem.de(json.optString("origem", "manual"))),
            captura = json.textoOuNull("captura"),
            estornadaEm = json.dia("estornadaEm"),
            foraDaMedia = json.optBoolean("foraDaMedia"),
            prevista = json.optBoolean("prevista"),
            final = json.textoOuNull("final"),
        )
    }

    private fun lancamento(json: JSONObject): Lancamento {
        soComOsCampos(json, CAMPOS_DO_LANCAMENTO)
        val valor = json.getLong("valorCentavos")
        return Lancamento(
            id = json.getString("id"),
            data = LocalDate.parse(json.getString("data")),
            descricao = json.optString("descricao", json.getString("id")),
            valorCentavos = valor,
            status = requireNotNull(StatusLancamento.de(json.getString("status"))),
            natureza = requireNotNull(Natureza.de(json.optString("natureza", if (valor > 0) "receita" else "despesa"))),
            origem = requireNotNull(Origem.de(json.optString("origem", "manual"))),
            conta = json.textoOuNull("conta"),
            categoria = json.textoOuNull("categoria"),
            contraConta = json.textoOuNull("contraConta"),
            recorrencia = json.textoOuNull("recorrencia"),
            cartao = json.textoOuNull("cartao"),
            captura = json.textoOuNull("captura"),
            valorConfirmado = json.optBoolean("valorConfirmado"),
        )
    }

    /** Sem o dia, nenhuma prevista está atrasada. */
    private val semProjecao get() = Faturas.de(compras, cartoes, lancamentos, hoje ?: LocalDate.of(1, 1, 1))

    /** As faturas como a tela as vê: com o dia, projetadas. */
    private fun faturasDaCasa() = hoje?.let(::projetadas) ?: semProjecao

    private fun projetadas(hoje: LocalDate) =
        ProjecaoDaFatura.projetar(semProjecao, compras, cartoes, hoje)

    /** Os lançamentos com as faturas que ainda não foram gravadas, como a tela junta os dois. */
    private val comFaturas: List<Lancamento>
        get() = lancamentos + (faturasDaCasa()).filter { it.gravada == null }.map { it.noFluxo }

    /** Em todo caso, os grupos têm as compras da fatura, cada uma uma vez, e somam o que ela soma. */
    private fun gruposDoFinal(f: Fatura): JSONArray {
        val grupos = f.porFinal
        assertEquals("os finais somam a fatura", f.somaCentavos, grupos.sumOf { it.somaCentavos })
        val itens = grupos.flatMap { it.itens }
        assertEquals("cada compra num final só", f.itens.size to f.itens.toSet(), itens.size to itens.toSet())
        return JSONArray(
            grupos.map { g ->
                JSONObject()
                    .put("final", g.final ?: JSONObject.NULL)
                    .put("soma", g.somaCentavos)
                    .put("itens", JSONArray(g.itens.map { JSONArray(listOf(it.compra.id, it.parcela)) }))
            },
        )
    }

    private fun fatura(f: Fatura) = JSONObject()
        .also { gruposDoFinal(f) }
        .put("id", f.id)
        .put("fecha", "${f.fechamento}")
        .put("vence", "${f.vencimento}")
        .put("itens", JSONArray(f.itens.map { JSONArray(listOf(it.compra.id, it.parcela, it.valorCentavos, nomeDe(it.situacao), "${it.data}")) }))
        .put("soma", f.somaCentavos)
        .apply {
            if (f.previstas.isEmpty()) return@apply
            put("previstas", JSONArray(f.previstas.map { JSONArray(listOf(it.compra.id, it.parcela, it.valorCentavos)) }))
            put("noFluxo", f.noFluxo.valorCentavos)
        }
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
        .put("previstas", f.previstasCentavos.takeIf { f.previstas.isNotEmpty() })
        .put("noFluxo", f.noFluxo.valorCentavos)
        .put("aberta", f.aberta(hoje!!))
        .put("porDia", f.projecao?.porDiaCentavos)
        .put("dias", f.projecao?.dias)
        .put("cicloInteiro", f.projecao?.cicloInteiro?.takeIf { it })
        .put("noLimite", f.projecao?.noLimite?.takeIf { it })

    private fun media(f: Fatura) = f.projecao!!.media.let { m ->
        JSONObject()
            .put("id", f.id)
            .put("estimativa", requireNotNull(f.projecao).aEntrarCentavos)
            .put("gasto", m.gastoCentavos)
            .put("desde", "${m.desde}")
            .put("dias", m.dias)
            .put("compras", JSONArray(m.compras.map { it.id }))
    }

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
        // Em todo caso, o saldo no fim do mês, que o topo mostra, é o da última linha.
        val noFim = f.saldoFinal?.let { SaldoNoFim(mes.atEndOfMonth(), it, f.linhas.lastOrNull()?.temPrevisto ?: f.anteriorTemPrevisto) }
        assertEquals(noFim, FluxoDoMes.saldoNoFim(ancoras, comFaturas, contas, mes, f.conta))
        return JSONObject()
            .put("mes", "${f.mes}")
            .put("conta", f.conta)
            .put("desde", FluxoDoMes.desde(ancoras, contas, mes)?.toString())
            .put("anterior", f.saldoAnterior)
            .put("calculado", true.takeIf { f.calculado })
            .put("linhas", JSONArray(f.linhas.map { JSONArray(listOf(deQue(it), it.valor, it.saldo, coluna(it))) }))
            .put("final", f.saldoFinal)
            .put("projecaoDesde", if (f.anteriorTemPrevisto) "anterior" else f.linhas.firstOrNull { it.temPrevisto }?.let(::deQue))
    }

    private fun ehProjecao(pergunta: JSONObject): JSONObject {
        val dia = requireNotNull(hoje) { "falta o hoje" }
        val mes = YearMonth.parse(pergunta.getString("mes"))
        val conta = pergunta.textoOuNull("conta")
        return JSONObject()
            .put("mes", "$mes")
            .put("conta", conta)
            .put("anterior", FluxoDoMes.de(ancoras, comFaturas, contas, mes, conta).anterior?.ehProjecao(dia))
            .put("final", FluxoDoMes.saldoNoFim(ancoras, comFaturas, contas, mes, conta)?.ehProjecao(dia))
    }

    private fun topo(pergunta: JSONObject): JSONObject {
        val mes = YearMonth.parse(pergunta.getString("mes"))
        val conferencia = conferenciaDeHoje()
        fun valores(hojeNoBanco: Long?, conta: String?): JSONArray {
            if (hojeNoBanco == null) return JSONArray()
            val final = FluxoDoMes.saldoNoFim(ancoras, comFaturas, contas, mes, conta)?.takeUnless { it.repete(hojeNoBanco) }
            return JSONArray(listOfNotNull(hojeNoBanco, final?.saldoCentavos))
        }
        val porConta = JSONObject()
        for (c in conferencia.contas) porConta.put(c.conta.id, valores(c.esperadoNoBanco, c.conta.id))
        return JSONObject().put("mes", "$mes").put("todas", valores(conferencia.total, null)).put("contas", porConta)
    }

    private fun menor(hoje: LocalDate): JSONObject? = MenorSaldo.de(ancoras, comFaturas, contas, hoje)?.let { m ->
        JSONObject()
            .put("ate", "${m.ate}")
            .put("menor", dia(m.menor))
            .put("negativoEm", m.primeiroNegativo?.toString())
            .put("aviso", m.aviso(hoje, conferenciaDeHoje().total)?.let(::nomeDe))
            .put("foraDoChequeEspecial", conferenciaDeHoje().let { m.foraDoChequeEspecial(hoje, it.total, it.chequeEspecial) })
    }

    private fun chequeEspecial(c: Conferencia) = JSONObject()
        .put(
            "contas",
            JSONArray(c.contas.mapNotNull { k -> k.conta.chequeEspecialCentavos?.let { JSONArray(listOf(k.conta.id, it, k.disponivel)) } }),
        )
        .put("total", c.chequeEspecial)

    private fun conferenciaDeHoje() = Conferencia.de(ancoras, comFaturas, contas, requireNotNull(hoje) { "falta o hoje" })

    /** A conferência que tem a conta do [id]: a dela só, se está fora do fluxo de caixa, ou a de todas. */
    private fun conferenciaPara(id: String?): Conferencia {
        val fora = contas.firstOrNull { it.id == id && !it.fluxoDeCaixa } ?: return conferenciaDeHoje()
        return Conferencia.daConta(fora, ancoras, comFaturas, requireNotNull(hoje) { "falta o hoje" })
    }

    private fun saldos(c: Conferencia) = saldos(c.contas)

    private fun saldos(contas: List<ContaNaConferencia>) =
        contas.map { JSONArray(listOf(it.conta.id, it.esperadoNoBanco, it.conferidaEm?.toString())) }

    /** O patrimônio, com os lançamentos que o app lê para ele. O total é sempre a soma das linhas. */
    private fun patrimonio(dia: LocalDate): JSONObject {
        val desde = Patrimonio.desde(ancoras, contas, dia)
        val p = Patrimonio.de(ancoras, comFaturas.filter { it.data.isAfter(desde) }, contas, dia)
        assertEquals(p.contas.sumOf { it.esperadoNoBanco ?: 0 } + p.semConta, p.total ?: 0L)
        assertEquals(p.contas.filter { it.conta.fluxoDeCaixa }.sumOf { it.esperadoNoBanco ?: 0 } + p.semConta, p.noFluxo ?: 0L)
        val tipos = TipoConta.entries.associateWith { tipo -> p.contas.filter { it.conta.tipo == tipo } }.filterValues { it.isNotEmpty() }
        return JSONObject()
            .put("total", p.total)
            .put("noFluxo", p.noFluxo)
            .put("foraDoFluxo", p.foraDoFluxo)
            .put("semConta", p.semConta.takeIf { it != 0L })
            .put("semConferencia", p.semConferencia.takeIf { it > 0 })
            .apply {
                tipos.forEach { (tipo, doTipo) ->
                    put(tipo.valor, JSONObject().put("soma", Patrimonio.somaDe(doTipo)).put("contas", JSONArray(saldos(doTipo))))
                }
            }
    }

    private fun conferencia(c: Conferencia) = JSONObject()
        .put("contas", JSONArray(saldos(c)))
        .put("total", c.total)
        .put("conferidaEm", c.conferidaEm?.toString())
        .put("emDiasDiferentes", c.emDiasDiferentes.takeIf { it })
        .put("semConferencia", c.contasSemConferencia.takeIf { it > 0 })

    private fun aConferir(c: Conferencia) = JSONObject()
        .put("semConta", c.semConta)
        .put("lancamentos", JSONArray(c.realizadosSemConta.map { it.id }))

    /** Sem a "conta", a conferência é a de todas, que só grava com o saldo de cada uma. */
    private fun conferir(c: Conferencia, pergunta: JSONObject): JSONObject {
        val conta = pergunta.textoOuNull("conta")
        val saldos = pergunta.getJSONObject("saldos").let { s -> campos(s).associateWith { s.getLong(it) } }
        val diferencas = JSONObject().apply {
            for ((id, saldo) in saldos) put(id, c.contas.single { it.conta.id == id }.diferenca(saldo) ?: JSONObject.NULL)
        }
        val novas = when {
            conta != null -> listOf(c.novaAncora(conta, saldos.getValue(conta)))
            c.contas.all { it.conta.id in saldos } -> c.novasAncoras(saldos)
            else -> null
        }
        return copia(pergunta, "conta", "saldos")
            .put("diferencas", diferencas)
            .put("diferencaTotal", if (conta == null) c.diferencaTotal(saldos) else null)
            .put("grava", novas?.let { lista -> JSONArray(lista.map { JSONArray(listOf(it.conta, "${it.data}", it.valorCentavos)) }) })
    }

    private fun transferencia(
        pergunta: JSONObject,
        gravacao: (de: String, para: String, valorCentavos: Long, contas: List<Conta>, contaOriginal: String?) -> Transferencia.Gravacao,
    ): JSONObject {
        val g = gravacao(
            pergunta.getString("de"),
            pergunta.getString("para"),
            pergunta.getLong("valor"),
            contas,
            pergunta.optJSONArray("gravada")?.let(::transferenciaGravada)?.conta,
        )
        return copia(pergunta, "de", "para", "valor", "gravada").put("grava", JSONArray(listOf(g.conta, g.contraConta, g.valorCentavos)))
    }

    private fun deEPara(pergunta: JSONObject): JSONObject {
        val (de, para) = Transferencia.deEPara(transferenciaGravada(pergunta.getJSONArray("gravada")))
        return copia(pergunta, "gravada").put("de", de ?: JSONObject.NULL).put("para", para ?: JSONObject.NULL)
    }

    /** A transferência com a conta, a contraConta e o valor de [partes]. O resto não importa para ela. */
    private fun transferenciaGravada(partes: JSONArray) = Lancamento(
        id = "t1",
        data = LocalDate.of(2026, 12, 20),
        descricao = "Transferência",
        valorCentavos = partes.getLong(2),
        status = StatusLancamento.PREVISTO,
        natureza = Natureza.TRANSFERENCIA,
        conta = if (partes.isNull(0)) null else partes.getString(0),
        contraConta = partes.getString(1),
    )

    private fun validarLancamento(pergunta: JSONObject): JSONObject {
        val erro = ValidacaoLancamento.validar(
            lancamento = lancamento(com("lancamento", pergunta.getJSONObject("com"))),
            base = cadastros,
            original = pergunta.optJSONObject("gravado")?.let { lancamento(com("lancamento", it)) },
            hoje = requireNotNull(hoje) { "falta o hoje" },
        )
        return copia(pergunta, "com", "gravado").put("erro", erro?.let(::nomeDe))
    }

    private fun validarCompra(pergunta: JSONObject): JSONObject {
        val erro = ValidacaoCompra.validar(
            compra = compra(com("compra", pergunta.getJSONObject("com"))),
            base = cadastros,
            original = pergunta.optJSONObject("gravado")?.let { compra(com("compra", it)) },
            hoje = requireNotNull(hoje) { "falta o hoje" },
        )
        return copia(pergunta, "com", "gravado").put("erro", erro?.let(::nomeDe))
    }

    private fun finalDaCompra(pergunta: JSONObject): JSONObject {
        val cartao = cartoes.single { it.id == pergunta.getString("cartao") }
        val atual = pergunta.textoOuNull("atual")
        val escolhido = pergunta.optString("escolhido")
        return copia(pergunta, "cartao", "atual", "escolhido")
            .put("oferece", JSONArray(FinalDoCartao.paraEscolher(cartao, atual)))
            .put("grava", FinalDoCartao.daCompra(cartao, escolhido, atual) ?: JSONObject.NULL)
            .put("falta", FinalDoCartao.falta(cartao, escolhido, atual).takeIf { it })
    }

    private fun realizar(pergunta: JSONObject): JSONObject {
        val dia = requireNotNull(hoje) { "falta o hoje" }
        val naLista = comFaturas.single { it.id == pergunta.getString("id") }
        return copia(pergunta, "id").put("grava", JSONObject(camposDoLancamento(realizado(naLista, projetadas(dia), dia))))
    }

    private fun confirmar(pergunta: JSONObject): JSONObject {
        val dia = requireNotNull(hoje) { "falta o hoje" }
        val naLista = comFaturas.single { it.id == pergunta.getString("id") }
        val fatura = projetadas(dia).firstOrNull { it.id == naLista.id }
        val grava = if (podeConfirmar(naLista, fatura, dia)) JSONObject(camposDoLancamento(confirmado(naLista))) else JSONObject.NULL
        return copia(pergunta, "id").put("grava", grava)
    }

    private fun baixa(previsto: Lancamento, doBanco: Lancamento) = JSONObject()
        .put("previsto", previsto.id)
        .put("grava", JSONObject(camposDoLancamento(comBaixa(previsto, doBanco))))

    private fun confirmacao(prevista: Compra, doBanco: Compra) = JSONObject()
        .put("prevista", prevista.id)
        .put("grava", JSONObject(camposDaCompra(comPrevista(doBanco, prevista))))

    /** O lançamento da linha ou, na da conferência, o dia dela. */
    private fun deQue(linha: LinhaDoFluxo): String = when (linha) {
        is LinhaDoFluxo.DoLancamento -> linha.lancamento.id
        is LinhaDoFluxo.DaConferencia -> "${linha.data}"
    }

    private fun coluna(linha: LinhaDoFluxo): String = when (linha) {
        is LinhaDoFluxo.DoLancamento -> nomeDe(linha.coluna)
        is LinhaDoFluxo.DaConferencia -> if (linha.primeira) "primeiraConferencia" else "semLancamento"
    }

    /** Como o [mes] fecha. Em todo caso, a soma do que se abre em cada valor do quadro tem de ser o valor. */
    private fun fechamentoDe(mes: YearMonth): FechamentoDoMes? {
        val faturas = faturasDaCasa()
        val f = FechamentoDoMes.de(ancoras, comFaturas, contas, faturas, mes) ?: return null
        val itens = itensDe(mes)
        val lados = mapOf(
            ColunaDoFechamento.REALIZADO to f.realizado,
            ColunaDoFechamento.CONFIRMADO to f.confirmado,
            ColunaDoFechamento.PROJETADO to f.projetado,
        )
        for ((coluna, lado) in lados) {
            val valores = mapOf(
                LinhaDoFechamento.RECEITAS to lado.receitasCentavos,
                LinhaDoFechamento.DESPESAS to -lado.despesasCentavos,
                LinhaDoFechamento.TRANSFERENCIAS to lado.transferenciasCentavos,
                LinhaDoFechamento.PRIMEIRA_CONFERENCIA to lado.primeiraConferenciaCentavos,
                LinhaDoFechamento.SEM_LANCAMENTO to lado.semLancamentoCentavos,
                LinhaDoFechamento.FORA_DO_SALDO to lado.foraDoSaldoCentavos,
            )
            val somas = LinhaDoFechamento.entries.associateWith { linha -> itens.de(linha, coluna).sumOf { it.valorCentavos } }
            assertEquals("$mes, $coluna: a soma dos itens é o valor do quadro", valores, somas)
        }
        for (g in LinhaDoFechamento.entries.flatMap { itens.de(it, ColunaDoFechamento.PROJETADO) }) {
            g.fatura?.let { assertEquals("a fatura inteira", it.noFluxo.valorCentavos, g.valorCentavos) }
        }
        return f
    }

    private fun itensDe(mes: YearMonth): ItensDoFechamento {
        val faturas = faturasDaCasa()
        // O dia de hoje só muda a média, que não entra no quadro.
        val relatorio = Relatorio.de(lancamentos, faturas, categorias, contas, mes, mes.atDay(1))
        return ItensDoFechamento.de(ancoras, comFaturas, contas, faturas, relatorio)
    }

    private fun itensDoFechamento(pergunta: JSONObject): JSONObject {
        val mes = YearMonth.parse(pergunta.getString("mes"))
        val itens = itensDe(mes)
        val obtido = copia(pergunta, "mes")
        for (linha in campos(pergunta) - "mes") {
            val colunas = JSONObject()
            for (coluna in campos(pergunta.getJSONObject(linha))) {
                val grupos = itens.de(
                    LinhaDoFechamento.entries.single { nomeDe(it) == linha },
                    ColunaDoFechamento.entries.single { nomeDe(it) == coluna },
                )
                colunas.put(coluna, JSONArray(grupos.map(::grupoDoFechamento)))
            }
            obtido.put(linha, colunas)
        }
        return obtido
    }

    private fun grupoDoFechamento(g: GrupoDoFechamento) = JSONObject()
        .put("fatura", g.fatura?.id)
        .put("valor", g.valorCentavos)
        .put(
            "itens",
            JSONArray(
                g.itens.map {
                    val id = when (val item = it.item) {
                        null -> "${it.data}"
                        is ItemDoRelatorio.DoLancamento -> item.lancamento.id
                        is ItemDoRelatorio.DaCompra -> item.item.compra.id
                        is ItemDoRelatorio.DaFatura -> if (g.fatura == null) item.fatura.id else "fatura"
                        is ItemDoRelatorio.DaEstimativa -> "estimativa"
                    }
                    JSONArray(listOf(id, it.valorCentavos))
                },
            ),
        )

    private fun fechamento(pergunta: JSONObject): JSONObject {
        val f = fechamentoDe(YearMonth.parse(pergunta.getString("mes")))
        return copia(pergunta, "mes")
            .put("calculado", true.takeIf { f?.calculado == true })
            .put("realizado", f?.let { fechamento(it.realizado) })
            .put("confirmado", f?.let { fechamento(it.confirmado) })
            .put("projetado", f?.let { fechamento(it.projetado) })
    }

    private fun fechamento(f: Fechamento) = JSONObject()
        .put("inicial", f.inicialCentavos)
        .put("receitas", f.receitasCentavos)
        .put("despesas", f.despesasCentavos)
        .put("transferencias", f.transferenciasCentavos)
        .put("primeiraConferencia", f.primeiraConferenciaCentavos)
        .put("semLancamento", f.semLancamentoCentavos)
        .put("foraDoSaldo", f.foraDoSaldoCentavos)
        .put("final", f.finalCentavos)

    /** O que o caso confere do relatório: de cada bloco, só o que ele pede, com a `ordem` das linhas no lugar delas. */
    private fun relatorio(pergunta: JSONObject): JSONObject {
        val dia = requireNotNull(hoje) { "falta o hoje" }
        val r = Relatorio.de(lancamentos, projetadas(dia), categorias, contas, YearMonth.parse(pergunta.getString("mes")), dia)
        // Em todo caso, o resultado e a parte confirmada dele têm de bater com o fluxo de caixa, mês a mês.
        assertEquals("o resultado é o do fluxo de caixa", r.meses.map { resultadoDoFluxo(it) }, r.resultado.porMes)
        val incertos = projetadas(dia).associateBy { it.id }
        assertEquals("o resultado confirmado é o do fluxo", resultadoDoFluxo(r.mes) { !podeMudar(it, incertos[it.id]) }, r.resultado.confirmadoCentavos)
        val f = requireNotNull(fechamentoDe(r.mes)) { "a casa não tem uma conferência do caixa todo antes de tudo" }
        val totais = { lado: Fechamento ->
            listOf(lado.receitasCentavos, lado.despesasCentavos, lado.semLancamentoCentavos, lado.foraDoSaldoCentavos)
        }
        assertEquals("o fechamento tem os totais", listOf(r.receitas.soma.valorCentavos, r.despesas.soma.valorCentavos, 0, 0), totais(f.projetado))
        assertEquals(
            "o fechamento confirmado tem os totais confirmados",
            listOf(r.receitas.soma.confirmadoCentavos, r.despesas.soma.confirmadoCentavos, 0, 0),
            totais(f.confirmado),
        )
        assertEquals(
            "o fechamento realizado tem o realizado do fluxo",
            resultadoDoFluxo(r.mes) { it.status == StatusLancamento.REALIZADO },
            f.realizado.run { receitasCentavos - despesasCentavos },
        )
        conferirSaldos(r)
        val obtido = copia(pergunta, "mes")
        for (parte in campos(pergunta) - "mes") {
            val tudo = when (parte) {
                "mesesDaMedia" -> {
                    obtido.put(parte, JSONArray(r.mesesDaMedia.map { "$it" }))
                    continue
                }
                "saldos" -> {
                    obtido.put(parte, JSONArray(r.saldos.map(::saldoDaCategoria)))
                    continue
                }
                "receitas" -> bloco(r.receitas)
                "despesas" -> bloco(r.despesas)
                "resultado" -> soma(r.resultado)
                else -> error("o relatório não tem \"$parte\"")
            }
            obtido.put(parte, JSONObject(tudo, campos(pergunta.getJSONObject(parte)).toTypedArray()))
        }
        return obtido
    }

    /**
     * Em todo caso, há um saldo para cada categoria com receita e despesa nos 12 meses, e só para elas. Ele é o das
     * receitas menos o das despesas, e as subcategorias e os itens dele somam o mesmo.
     */
    private fun conferirSaldos(r: Relatorio) {
        val em12 = { b: Bloco -> b.grupos.filter { it.id in categorias.map { c -> c.id } }.associate { it.id to it.soma.porMes.take(12) } }
        val (entrou, saiu) = listOf(r.receitas, r.despesas).map { b -> em12(b).filterValues { meses -> meses.any { it != 0L } } }
        assertEquals("as categorias com os dois lados", entrou.keys intersect saiu.keys, r.saldos.map { it.id }.toSet())
        assertEquals("cada categoria uma vez", r.saldos.size, r.saldos.distinctBy { it.id }.size)
        for (s in r.saldos) {
            val diferenca = entrou.getValue(s.id).zip(saiu.getValue(s.id)) { ganho, gasto -> ganho - gasto }
            assertEquals("as receitas menos as despesas", diferenca, s.saldo.porMes)
            assertEquals("as subcategorias somam a categoria", s.saldo.porMes, List(12) { i -> s.partes.sumOf { it.saldo.porMes[i] } })
            for (parte in s.partes) assertEquals("os itens da subcategoria", parte.saldo.valorCentavos, parte.itens.sumOf { it.valorCentavos })
        }
    }

    private fun saldo12(s: Saldo) =
        JSONObject().put("valor", s.valorCentavos).put("em12Meses", s.em12MesesCentavos).put("porMes", JSONArray(s.porMes))

    private fun saldoDaCategoria(s: SaldoDaCategoria) = saldo12(s.saldo)
        .put("id", s.id)
        .put(
            "partes",
            JSONArray(
                s.partes.map { p ->
                    val itens = p.itens.map { (item, valor) ->
                        JSONObject(itemDoRelatorio(item), arrayOf("id", "credito")).put("valor", valor)
                    }
                    saldo12(p.saldo).put("categoria", p.categoria ?: JSONObject.NULL).put("itens", JSONArray(itens))
                },
            ),
        )

    /** As entradas menos as saídas do fluxo de caixa do [mes], sem as transferências, só com o que [conta]. */
    private fun resultadoDoFluxo(mes: YearMonth, conta: (Lancamento) -> Boolean = { true }): Long =
        FluxoDoMes.de(ancoras, comFaturas, contas, mes).lancamentos
            .filter { it.lancamento.natureza != Natureza.TRANSFERENCIA && conta(it.lancamento) }
            .sumOf { it.valor }

    private fun soma(s: Soma) = JSONObject()
        .put("valor", s.valorCentavos)
        .put("podeMudar", s.podeMudarCentavos)
        .put("porMes", JSONArray(s.porMes))
        .put("media", s.mediaCentavos ?: JSONObject.NULL)

    private fun bloco(b: Bloco) = soma(b.soma)
        .put("ordem", JSONArray(b.grupos.map { it.id }))
        .put(
            "grupos",
            JSONArray(
                b.grupos.map { g ->
                    val partes = g.partes.map { p ->
                        soma(p.soma).put("categoria", p.categoria ?: JSONObject.NULL).put("itens", JSONArray(p.itens.map(::itemDoRelatorio)))
                    }
                    soma(g.soma).put("id", g.id).put("partes", JSONArray(partes))
                },
            ),
        )

    private fun itemDoRelatorio(i: ItemDoRelatorio): JSONObject {
        val item = JSONObject().put("valor", i.valorCentavos)
        if (i.previsto) item.put("previsto", true)
        if (i.podeMudar) item.put("podeMudar", true)
        return when (i) {
            is ItemDoRelatorio.DoLancamento -> item.put("id", i.lancamento.id)
            is ItemDoRelatorio.DaFatura -> item.put("id", i.fatura.id).put("compras", i.comprasCentavos)
            is ItemDoRelatorio.DaEstimativa -> item.put("id", i.fatura.id)
            is ItemDoRelatorio.DaCompra -> item.put("id", i.item.compra.id).apply {
                val credito = i.item.situacao == SituacaoDoItem.CREDITO
                if (credito) put("credito", true) else if (i.item.compra.parcelas > 1) put("parcela", i.item.parcela)
            }
        }
    }

    private fun documento(pergunta: JSONObject): JSONObject {
        val campos = pergunta.optJSONObject("compra")?.let { camposDaCompra(compra(com("compra", it))) }
            ?: camposDoLancamento(lancamento(com("lancamento", pergunta.getJSONObject("lancamento"))))
        return copia(pergunta, "lancamento", "compra").put("campos", JSONObject(campos))
    }

    private fun enesimos(mes: String, dias: JSONObject) = JSONObject().apply {
        for (n in campos(dias)) put(n, "${DiasUteis.enesimo(YearMonth.parse(mes), n.toInt())}")
    }

    private fun recorrencia(json: JSONObject): Recorrencia {
        soComOsCampos(json, CAMPOS_DA_RECORRENCIA)
        return Recorrencia(
            id = json.getString("id"),
            descricao = json.getString("descricao"),
            valorCentavos = json.getLong("valorCentavos"),
            natureza = requireNotNull(Natureza.de(json.getString("natureza"))),
            regra = requireNotNull(RegraDoDia.de(json.getString("regra"))),
            dia = json.getInt("dia"),
            conta = json.textoOuNull("conta"),
            categoria = json.textoOuNull("categoria"),
            geradoAte = json.textoOuNull("geradoAte")?.let(YearMonth::parse),
            arquivada = json.optBoolean("arquivada"),
            valorConfirmado = json.optBoolean("valorConfirmado"),
            contraConta = json.textoOuNull("contraConta"),
            inicio = json.textoOuNull("inicio")?.let(LocalDate::parse),
        )
    }

    /** A recorrência do caso com as trocas do campo [de] da [pergunta]. */
    private fun recorrenciaDa(pergunta: JSONObject, de: String = "com") =
        recorrencia(com("recorrencia", pergunta.getJSONObject(de)))

    private fun diasDaRecorrencia(pergunta: JSONObject): JSONObject {
        val r = recorrenciaDa(pergunta)
        val dias = JSONObject()
        for (mes in campos(pergunta.getJSONObject("dias"))) {
            dias.put(mes, JSONArray(Recorrencias.datasEm(r, YearMonth.parse(mes)).map { "$it" }))
        }
        return copia(pergunta, "com").put("dias", dias)
    }

    private fun previstosDaRecorrencia(pergunta: JSONObject): JSONObject {
        val previstos = JSONObject()
        for (l in Recorrencias.ocorrencias(recorrenciaDa(pergunta), YearMonth.parse(pergunta.getString("mes")))) {
            previstos.put(l.id, JSONObject(camposDoLancamento(l)))
        }
        return copia(pergunta, "com", "mes").put("previstos", previstos)
    }

    private fun gerar(pergunta: JSONObject): JSONObject {
        val geracao = Recorrencias.aGerar(recorrenciaDa(pergunta), contas, requireNotNull(hoje) { "falta o hoje" })
        return copia(pergunta, "com")
            .put("nascem", geracao?.let { g -> JSONArray(g.lancamentos.map { JSONArray(listOf(it.id, "${it.data}")) }) })
            .put("geradoAte", geracao?.geradoAte?.toString())
    }

    /** Sem "gravada", a recorrência é nova. O previsto já gerado está nos lançamentos do caso. */
    private fun salvarRecorrencia(pergunta: JSONObject): JSONObject {
        val gravada = if (pergunta.has("gravada")) recorrenciaDa(pergunta, "gravada") else null
        val s = Recorrencias.aoSalvar(gravada, recorrenciaDa(pergunta), lancamentos, requireNotNull(hoje) { "falta o hoje" })
        val trocam = JSONObject()
        for (l in s.trocar) trocam.put(l.id, JSONObject(camposDoLancamento(l)))
        return copia(pergunta, "gravada", "com")
            .put("grava", JSONObject(camposDaRecorrencia(s.recorrencia)))
            .put("trocam", trocam)
            .put("somem", JSONArray(s.apagar))
    }

    private fun validarRecorrencia(pergunta: JSONObject): JSONObject {
        val erro = ValidacaoRecorrencia.validar(
            recorrencia = recorrenciaDa(pergunta),
            base = cadastros,
            original = if (pergunta.has("gravado")) recorrenciaDa(pergunta, "gravado") else null,
        )
        return copia(pergunta, "com", "gravado").put("erro", erro?.let(::nomeDe))
    }

    private fun aviso(pergunta: JSONObject): JSONObject {
        val p = Pendente(
            id = pergunta.getString("id"),
            pacote = "com.exemplo.banco",
            titulo = pergunta.textoOuNull("titulo"),
            texto = pergunta.getString("texto"),
            postedAt = Instant.parse(pergunta.getString("postedAt")),
            status = StatusPendente.NAO_ENTENDIDA,
        )
        return copia(pergunta, "id", "titulo", "texto", "postedAt")
            .put("dia", "${p.dia}")
            .put("descricao", p.descricaoSugerida)
            .put("lancamento", p.idDoLancamento)
            .put("expiraEm", "${p.expiraEm}")
            .apply {
                pergunta.textoOuNull("hoje")?.let { put("hoje", it).put("hojeNoFormulario", "${p.hojeNoFormulario(LocalDate.parse(it))}") }
            }
    }

    private val sugestao get() = SugestaoDeCategoria.de(lancamentos, compras, categorias, nomesDosLugares)

    private fun nomeDado(id: String): String? {
        lancamentos.firstOrNull { it.id == id }?.let { return nomesDosLugares.dado(it) }
        return nomesDosLugares.dado(compras.first { it.id == id })
    }

    private fun darNome(pergunta: JSONObject): JSONObject {
        val descricao = compras.first { it.id == pergunta.getString("item") }.descricao
        val digitado = pergunta.getString("digitado")
        val obtido = copia(pergunta, "item", "digitado")
        if (NomesDosLugares.longo(descricao, digitado)) return obtido.put("longo", true)
        val mudanca = nomesDosLugares.mudanca(descricao, digitado) ?: return obtido.put("grava", JSONObject.NULL)
        val grava = JSONObject().put("id", mudanca.id).put("lugar", mudanca.lugar).put("nome", mudanca.nome ?: JSONObject.NULL)
        return obtido.put("grava", grava)
    }

    /** Sem a "natureza", a pergunta é pela compra no cartão. */
    private fun sugeridaPara(pergunta: JSONObject): JSONObject {
        val descricao = pergunta.getString("descricao")
        val natureza = pergunta.textoOuNull("natureza")?.let { requireNotNull(Natureza.de(it)) }
        val categoria = if (natureza == null) sugestao.paraCompra(descricao) else sugestao.paraLancamento(descricao, natureza)
        return copia(pergunta, "descricao", "natureza").put("categoria", categoria ?: JSONObject.NULL)
    }

    private fun sugerida(id: String): String? {
        lancamentos.firstOrNull { it.id == id }?.let { return sugestao.para(it) }
        return sugestao.para(compras.first { it.id == id })
    }

    /** Os lugares do que a tela lê: os lançamentos com categoria, de qualquer data, e os outros, dos últimos dias. */
    private val lugaresConhecidos: LugaresConhecidos
        get() {
            val desde = requireNotNull(hoje) { "falta o hoje" }.minusDays(LugaresConhecidos.JANELA_DIAS)
            val lidos = lancamentos.filter { it.categoria != null || it.data.isAfter(desde) }
            return LugaresConhecidos.de(lidos, compras, contas, cartoes, sugestao, nomesDosLugares)
        }

    private fun lugar(l: LugarConhecido) = JSONObject()
        .put("nome", l.nome)
        .put("natureza", l.natureza?.valor)
        .put("conta", l.conta)
        .put("para", l.para)
        .put("cartao", l.cartao)
        .put("final", l.final)
        .put("categoria", l.categoria)

    private fun lugar(json: JSONObject): LugarConhecido {
        soComOsCampos(json, setOf("nome", "natureza", "conta", "para", "cartao", "final", "categoria"))
        return LugarConhecido(
            nome = json.getString("nome"),
            natureza = json.textoOuNull("natureza")?.let { requireNotNull(Natureza.de(it)) },
            conta = json.textoOuNull("conta"),
            para = json.textoOuNull("para"),
            cartao = json.textoOuNull("cartao"),
            categoria = json.textoOuNull("categoria"),
            final = json.textoOuNull("final"),
        )
    }

    private fun tocar(pergunta: JSONObject): JSONObject {
        var campos = pergunta.getJSONObject("campos").let {
            soComOsCampos(it, setOf("conta", "de", "para", "cartao", "final", "categoria"))
            CamposDoLugar(
                conta = it.optString("conta"),
                de = it.optString("de"),
                para = it.optString("para"),
                cartao = it.optString("cartao"),
                categoria = it.optString("categoria"),
                final = it.optString("final"),
            )
        }
        var anterior = pergunta.optJSONObject("anterior")?.let { CamposDoLugar.de(lugar(it)) } ?: CamposDoLugar()
        for (toque in objetos(pergunta.getJSONArray("toques")).map(::lugar)) {
            campos = campos.com(toque, anterior, pergunta.optString("contaInicial"))
            anterior = CamposDoLugar.de(toque)
        }
        val ficam = JSONObject()
            .put("conta", campos.conta.ifEmpty { null })
            .put("de", campos.de.ifEmpty { null })
            .put("para", campos.para.ifEmpty { null })
            .put("cartao", campos.cartao.ifEmpty { null })
            .put("final", campos.final.ifEmpty { null })
            .put("categoria", campos.categoria.ifEmpty { null })
        return copia(pergunta, "campos", "contaInicial", "anterior", "toques").put("ficam", ficam)
    }

    /** O [campo] do caso com os valores de [trocas] no lugar dos dele. */
    private fun com(campo: String, trocas: JSONObject): JSONObject {
        val base = caso.getJSONObject(campo)
        val junto = JSONObject()
        for (nome in campos(base)) junto.put(nome, base.get(nome))
        for (nome in campos(trocas)) junto.put(nome, trocas.get(nome))
        return junto
    }

    /** Só os [nomes] da [pergunta]: a resposta entra ao lado deles. */
    private fun copia(pergunta: JSONObject, vararg nomes: String) = JSONObject(pergunta, nomes)

    private fun dia(s: SaldoDoDia) = JSONArray(listOf("${s.data}", s.saldoCentavos))

    /** Os itens da lista [campo] do caso, vazia se ele não a traz, lidos por [ler]. */
    private fun <T> lista(campo: String, vararg campos: String, ler: (JSONObject) -> T): List<T> =
        objetos(caso.optJSONArray(campo) ?: JSONArray()).map {
            soComOsCampos(it, campos.toSet())
            ler(it)
        }

    companion object {
        private val DA_CASA = setOf("hoje", "pessoas", "contas", "cartoes", "categorias", "nomesDosLugares", "ancoras", "compras", "lancamentos")

        private val CAMPOS_DA_CONTA = setOf(
            "id", "nome", "tipo", "titular", "banco", "fluxoDeCaixa", "arquivada", "mae", "recebeCashback", "chequeEspecialCentavos",
        )

        // O lançamento, a compra, a recorrência e o cadastro das perguntas de validação e de gravação.
        private val CAMPOS_DO_CASO = DA_CASA +
            setOf("nome", "esperado", "lancamento", "compra", "pessoa", "conta", "cartao", "categoria", "recorrencia")
        private val CAMPOS_DO_LANCAMENTO = setOf(
            "id", "data", "descricao", "valorCentavos", "status", "natureza", "origem",
            "conta", "categoria", "contraConta", "recorrencia", "cartao", "captura", "valorConfirmado",
        )
        private val CAMPOS_DA_COMPRA = setOf(
            "id", "cartao", "data", "descricao", "valorCentavos", "parcelas", "categoria", "origem", "captura", "estornadaEm",
            "foraDaMedia", "final", "prevista",
        )

        private val CAMPOS_DA_RECORRENCIA = setOf(
            "id", "descricao", "valorCentavos", "natureza", "regra", "dia", "conta", "categoria", "geradoAte", "arquivada",
            "valorConfirmado", "contraConta", "inicio",
        )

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

        private fun JSONObject.textoOuNull(campo: String): String? = if (isNull(campo)) null else getString(campo)

        private fun JSONObject.centavosOuNull(campo: String): Long? = if (isNull(campo)) null else getLong(campo)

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
