package br.com.rodorush.noazul.demonstracao

import br.com.rodorush.noazul.cadastro.Banco
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Cartao
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.Pessoa
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.caixadeentrada.MotivoSemCadastro
import br.com.rodorush.noazul.caixadeentrada.Pendente
import br.com.rodorush.noazul.caixadeentrada.StatusPendente
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fatura.ProjecaoDaFatura
import br.com.rodorush.noazul.fluxo.Ancora
import br.com.rodorush.noazul.fluxo.SaldoProjetado
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.recorrencia.Recorrencia
import br.com.rodorush.noazul.recorrencia.Recorrencias
import br.com.rodorush.noazul.recorrencia.RegraDoDia
import br.com.rodorush.noazul.sugestao.NomeDeLugar
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import br.com.rodorush.noazul.sugestao.lugarDe
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth

/**
 * Uma casa inventada, com pessoas, lojas e valores que não são de ninguém. As datas andam com o dia de
 * [hoje], e os lançamentos nascem pelas regras do app: o previsto, das [recorrencias], e a fatura, das
 * [compras].
 *
 * Todo mês acaba com o mesmo saldo em cada conta ([SALDOS_NO_FIM_DO_MES]), menor que o aluguel do dia
 * 1º. Assim o mês seguinte sempre entra no vermelho e volta ao azul no salário, que é o que o app
 * existe para mostrar.
 */
internal class CasaDeDemonstracao(private val hoje: LocalDate) {

    private val mes = YearMonth.from(hoje)

    val cadastros = Cadastros(
        pessoas = listOf(
            Pessoa(ANA, "Ana", uid = ANA, nomeCompleto = "Ana Exemplo da Silva"),
            Pessoa(BRUNO, "Bruno", nomeCompleto = "Bruno Exemplo da Silva"),
        ),
        contas = listOf(
            Conta(ITAU, "Itaú", TipoConta.CAIXA, ANA, banco = Banco.ITAU, chequeEspecialCentavos = 2_000_00),
            Conta(PICPAY, "PicPay", TipoConta.CAIXA, BRUNO, banco = Banco.PICPAY),
            Conta(RESERVA, "Reserva de emergência", TipoConta.INVESTIMENTO, ANA, banco = Banco.ITAU, mae = ITAU),
            Conta(CASHBACK, "Cashback", TipoConta.INVESTIMENTO, BRUNO, banco = Banco.PICPAY, mae = PICPAY, recebeCashback = true),
        ),
        cartoes = listOf(
            Cartao(
                CARTAO, "Itaú", ANA, ITAU,
                diaFechamento = 28, diaVencimento = 5, banco = Banco.ITAU, finais = listOf("1234", "5678"), limiteCentavos = 8_000_00,
            ),
            // Fecha longe do outro: em qualquer dia, a fatura de um dos dois tem projeção.
            Cartao(
                CARTAO_PICPAY, "PicPay", BRUNO, PICPAY,
                diaFechamento = 15, diaVencimento = 22, banco = Banco.PICPAY, finais = listOf("9012"), limiteCentavos = 3_000_00,
            ),
        ),
        categorias = listOf(
            Categoria("moradia", "Moradia"),
            Categoria("aluguel", "Aluguel", mae = "moradia"),
            Categoria("contas", "Contas da casa", mae = "moradia"),
            Categoria("alimentacao", "Alimentação"),
            Categoria("mercado", "Mercado", mae = "alimentacao"),
            Categoria("transporte", "Transporte"),
            Categoria("combustivel", "Combustível", mae = "transporte"),
            Categoria("educacao", "Educação"),
            Categoria("saude", "Saúde"),
            Categoria("salario", "Salário"),
            // Com os dois lados, para o saldo por categoria.
            Categoria("bazar", "Bazar"),
            Categoria("tecidos", "Tecidos", mae = "bazar"),
            Categoria("vendas-bazar", "Vendas do bazar", mae = "bazar"),
        ),
        nomes = NomesDosLugares(listOf(NomeDeLugar(lugarDe("JOTASILVA"), "Lava Rápido do Jota"))),
    )

    /** Com o previsto já gerado até o mês seguinte, para o fluxo de caixa não pedir a geração. */
    val recorrencias = listOf(
        recorrencia("salario-ana", "Salário Ana", 5_400_00, RegraDoDia.DIA_UTIL, 5, ITAU, "salario"),
        recorrencia("salario-bruno", "Salário Bruno", 3_200_00, RegraDoDia.DIA_FIXO, 15, PICPAY, "salario"),
        recorrencia("aluguel", "Aluguel", -2_200_00, RegraDoDia.DIA_FIXO, 1, ITAU, "aluguel"),
        recorrencia("escola", "Escola", -1_650_00, RegraDoDia.DIA_FIXO, 10, ITAU, "educacao"),
        recorrencia("condominio", "Condomínio", -480_00, RegraDoDia.DIA_FIXO, 10, ITAU, "moradia"),
        recorrencia("luz", "Luz", -210_00, RegraDoDia.DIA_FIXO, 12, ITAU, "contas"),
        recorrencia("internet", "Internet", -120_00, RegraDoDia.DIA_FIXO, 12, ITAU, "contas"),
        recorrencia("plano", "Plano de saúde", -1_120_00, RegraDoDia.DIA_FIXO, 18, PICPAY, "saude"),
        recorrencia("carro", "Seguro do carro", -650_00, RegraDoDia.DIA_FIXO, 20, PICPAY, "transporte"),
        recorrencia("academia", "Academia", -250_00, RegraDoDia.DIA_FIXO, 25, PICPAY, "saude"),
    )

    /** As sem categoria são de um lugar que já teve uma, para a fatura mostrar as sugeridas. Só a anuidade não tem nem ela nem final. */
    val compras = listOf(
        compra("padaria", 1, "Padaria do Bairro", -32_50, "alimentacao"),
        compra("posto", 2, "Posto Avenida", -180_00, categoria = null),
        compra("mercado", 4, "Supermercado Boa Compra", -412_80, categoria = null, final = "5678"),
        // O banco manda um nome que não lembra o lugar, e o casal deu outro.
        compra("lavagem", 5, "JOTASILVA", -70_00, "transporte"),
        compra("livraria", 6, "Livraria Página Um", -89_90, "educacao").copy(estornadaEm = hoje.minusDays(3)),
        compra("farmacia", 9, "Farmácia da Praça", -64_30, "saude", doPush = false, final = "5678"),
        compra("tecido", 3, "Casa dos Tecidos", -84_60, "tecidos", doPush = false),
        compra("anuidade", 8, "Anuidade do cartão", -32_00, categoria = null, doPush = false, final = null),
        compra("mercado-anterior", 32, "Supermercado Boa Compra", -438_20, "mercado", final = "5678"),
        compra("posto-anterior", 33, "MP *Posto Avenida", -165_00, "combustivel"),
        compra("geladeira", 35, "Geladeira", -3_600_00, "moradia", doPush = false).copy(parcelas = 10),
        compra("aplicativo", 2, "Aplicativo de Corridas", -27_40, "transporte", cartao = CARTAO_PICPAY),
        compra("restaurante", 7, "Restaurante da Vila", -96_00, "alimentacao", cartao = CARTAO_PICPAY),
        compra("papelaria", 12, "Papelaria Central", -58_00, "educacao", cartao = CARTAO_PICPAY),
        compra("restaurante-anterior", 25, "Restaurante da Vila", -88_00, "alimentacao", cartao = CARTAO_PICPAY),
        // O banco ainda não as cobrou. A da padaria de ontem pode ser o bolo, de valor parecido.
        prevista("assinatura", 20, "Assinatura da nuvem", -129_90, categoria = null),
        prevista("bolo", 1, "Bolo encomendado", -35_00, "alimentacao"),
    )

    /** A fatura que já venceu foi paga no dia. A que ainda vai vencer é só a soma das compras. */
    private val faturasPagas = Faturas.de(compras, cadastros.cartoes, gravadas = emptyList(), hoje)
        .filter { it.vencimento.isBefore(hoje) }
        .map { it.derivada.copy(status = StatusLancamento.REALIZADO) }

    /** As faturas como o fluxo de caixa as vê: pagas, a pagar e, na aberta, projetada até o fechamento. */
    val faturas = ProjecaoDaFatura.projetar(Faturas.de(compras, cadastros.cartoes, faturasPagas, hoje), compras, cadastros.cartoes, hoje)

    val lancamentos: List<Lancamento> =
        doMesAnteriorAteHoje() + previstos() + revisaoDoCarro() + vendasDoBazar() + entreContas() + doPush() + faturasPagas

    /**
     * Uma conferência de cada conta, cinco dias antes de hoje. Na do fluxo de caixa, o saldo é o que faz a
     * conta acabar o mês no de [SALDOS_NO_FIM_DO_MES].
     */
    val ancoras: List<Ancora> = run {
        val dia = hoje.minusDays(6)
        val fim = mes.atEndOfMonth()
        val aPagar = faturas.filter { it.gravada == null }.map { it.noFluxo }
        SALDOS_NO_FIM_DO_MES.map { (conta, saldo) ->
            val zerada = Ancora(conta, dia, 0)
            val movido = checkNotNull(
                SaldoProjetado.projetar(listOf(zerada), lancamentos + aPagar, cadastros.contas, fim, fim, conta),
            ).final.saldoCentavos
            zerada.copy(valorCentavos = saldo - movido)
        } + listOf(Ancora(RESERVA, dia, 6_300_00), Ancora(CASHBACK, dia, 48_15))
    }

    val pendentes = listOf(
        Pendente(
            id = "p1",
            pacote = "com.nu.production",
            titulo = "Compra no crédito aprovada",
            texto = "Compra de R$ 47,90 APROVADA em CAFE DA ESQUINA para o cartão com final 4321.",
            postedAt = ontemAs(LocalTime.of(16, 5)),
            status = StatusPendente.SEM_CADASTRO,
            motivo = MotivoSemCadastro.SEM_CARTAO,
        ),
        Pendente(
            id = "p2",
            pacote = "com.itau",
            titulo = "Compra parcelada",
            texto = "Compra de R$ 540,00 em 3x na LOJA CASA NOVA, no cartão final 1234.",
            postedAt = ontemAs(LocalTime.of(11, 32)),
            status = StatusPendente.NAO_ENTENDIDA,
        ),
    )

    private fun recorrencia(
        id: String,
        descricao: String,
        valorCentavos: Long,
        regra: RegraDoDia,
        dia: Int,
        conta: String,
        categoria: String,
    ) = Recorrencia(
        id = id,
        descricao = descricao,
        valorCentavos = valorCentavos,
        natureza = if (valorCentavos > 0) Natureza.RECEITA else Natureza.DESPESA,
        regra = regra,
        dia = dia,
        conta = conta,
        categoria = categoria,
        // As contas de consumo vêm num valor por mês.
        valorConfirmado = id !in setOf("condominio", "luz"),
        geradoAte = Recorrencias.horizonte(hoje),
    )

    private fun compra(
        id: String,
        diasAtras: Long,
        loja: String,
        valorCentavos: Long,
        categoria: String?,
        doPush: Boolean = true,
        cartao: String = CARTAO,
        final: String? = if (cartao == CARTAO) "1234" else "9012",
    ) =
        Compra(
            id = id,
            cartao = cartao,
            data = hoje.minusDays(diasAtras),
            descricao = loja,
            valorCentavos = valorCentavos,
            categoria = categoria,
            origem = if (doPush) Origem.CAPTURA else Origem.MANUAL,
            captura = id.takeIf { doPush },
            final = final,
        )

    /** A compra que o banco cobra daqui a [emDias] dias. */
    private fun prevista(id: String, emDias: Long, nome: String, valorCentavos: Long, categoria: String?) =
        compra(id, -emDias, nome, valorCentavos, categoria, doPush = false).copy(prevista = true, foraDaMedia = true)

    /** O que as recorrências já trouxeram no mês passado e neste, pago no dia. */
    private fun doMesAnteriorAteHoje() = listOf(mes.minusMonths(1), mes)
        .flatMap { m -> recorrencias.flatMap { Recorrencias.ocorrencias(it, m) } }
        .filter { it.data.isBefore(hoje) }
        .map { it.copy(status = StatusLancamento.REALIZADO, valorConfirmado = false) }

    private fun previstos() = recorrencias.flatMap {
        Recorrencias.aGerar(it.copy(geradoAte = null), cadastros.contas, hoje)?.lancamentos.orEmpty()
    }

    /** O previsto lançado à mão, de valor estimado, que o aviso da oficina pode pagar. */
    private fun revisaoDoCarro() = Lancamento(
        id = "revisao",
        data = hoje,
        descricao = "Revisão do carro",
        valorCentavos = -380_00,
        status = StatusLancamento.PREVISTO,
        natureza = Natureza.DESPESA,
        conta = PICPAY,
        categoria = "transporte",
    )

    /** O que o bazar rendeu, lançado à mão: junto dos tecidos do cartão, é a categoria com receita e despesa. */
    private fun vendasDoBazar() = listOf(4L to 150_00L, 34L to 95_00L).map { (diasAtras, valorCentavos) ->
        Lancamento(
            id = "bazar-$diasAtras",
            data = hoje.minusDays(diasAtras),
            descricao = "Vendas do bazar",
            valorCentavos = valorCentavos,
            status = StatusLancamento.REALIZADO,
            natureza = Natureza.RECEITA,
            conta = PICPAY,
            categoria = "vendas-bazar",
        )
    }

    /** O aporte na reserva, no dia 10, e o Pix de uma conta do casal para a outra, no dia 16. */
    private fun entreContas() = listOf(mes.minusMonths(1), mes, mes.plusMonths(1)).flatMap { m ->
        listOf(
            transferencia("reserva-$m", m.atDay(10), "Reserva do mês", -800_00, ITAU, RESERVA),
            transferencia("pix-$m", m.atDay(16), "Pix para as contas da casa", -1_100_00, PICPAY, ITAU),
        )
    }

    private fun transferencia(id: String, data: LocalDate, descricao: String, valorCentavos: Long, de: String, para: String) =
        Lancamento(
            id = id,
            data = data,
            descricao = descricao,
            valorCentavos = valorCentavos,
            status = if (data.isBefore(hoje)) StatusLancamento.REALIZADO else StatusLancamento.PREVISTO,
            natureza = Natureza.TRANSFERENCIA,
            conta = de,
            contraConta = para,
        )

    /** A feira e a padaria de agora não têm categoria: a feira de antes e a compra na padaria a sugerem. */
    private fun doPush() = listOf(
        doPush("pix-recebido", 1, "Pix recebido de Carla", 120_00, PICPAY, categoria = null),
        doPush("oficina", 1, "Oficina Modelo", -412_50, PICPAY, categoria = null),
        doPush("feira", 3, "Feira Livre", -58_40, ITAU, categoria = null),
        doPush("padaria-debito", 5, "PADARIA DO BAIRRO", -18_90, ITAU, categoria = null),
        doPush("feira-anterior", 10, "Feira Livre", -61_20, ITAU, "alimentacao"),
    )

    private fun doPush(id: String, diasAtras: Long, descricao: String, valorCentavos: Long, conta: String, categoria: String?) =
        Lancamento(
            id = "cap-$id",
            data = hoje.minusDays(diasAtras),
            descricao = descricao,
            valorCentavos = valorCentavos,
            status = StatusLancamento.REALIZADO,
            natureza = if (valorCentavos > 0) Natureza.RECEITA else Natureza.DESPESA,
            origem = Origem.CAPTURA,
            conta = conta,
            categoria = categoria,
            captura = id,
        )

    private fun ontemAs(hora: LocalTime) = hoje.minusDays(1).atTime(hora).atZone(Pendente.FUSO).toInstant()

    companion object {
        /** O uid de quem está logado na demonstração, que é também o id da pessoa na casa. */
        const val ANA = "ana"

        private const val BRUNO = "bruno"
        private const val ITAU = "itau"
        private const val PICPAY = "picpay"
        private const val RESERVA = "reserva"
        private const val CASHBACK = "cashback"
        private const val CARTAO = "cartao"
        private const val CARTAO_PICPAY = "cartao-picpay"

        private val SALDOS_NO_FIM_DO_MES = mapOf(ITAU to 1_450_00L, PICPAY to 400_00L)
    }
}
