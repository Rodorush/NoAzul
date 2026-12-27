package br.com.rodorush.noazul.fluxo

import br.com.rodorush.noazul.cadastro.Conta
import br.com.rodorush.noazul.cadastro.TipoConta
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.StatusLancamento
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ConferenciaTest {

    private val contas = listOf(
        Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
        Conta("carteira", "Carteira", TipoConta.CAIXA, "p2"),
        Conta("reserva", "Reserva", TipoConta.INVESTIMENTO, "p2"),
    )

    private val hoje = dia(17)
    private val ontem = dia(16)

    private fun dia(d: Int) = LocalDate.of(2026, 12, d)

    private fun lancamento(
        d: Int,
        valor: Long,
        status: StatusLancamento = StatusLancamento.REALIZADO,
        natureza: Natureza = if (valor > 0) Natureza.RECEITA else Natureza.DESPESA,
        conta: String? = null,
        contraConta: String? = null,
    ) = Lancamento("", dia(d), "x", valor, status, natureza, conta = conta, contraConta = contraConta)

    private fun conferencia(ancoras: List<Ancora>, lancamentos: List<Lancamento>, contas: List<Conta> = this.contas) =
        Conferencia.de(ancoras, lancamentos, contas, hoje)

    private fun Conferencia.esperados() = contas.associate { it.conta.id to it.esperadoNoBanco }

    /** As âncoras de uma conferência anterior, no dia [d], para a corrente e a carteira. */
    private fun conferidasEm(d: Int, corrente: Long, carteira: Long, caixa: Long = 0) = listOf(
        Ancora("corrente", dia(d), corrente),
        Ancora("carteira", dia(d), carteira),
        Ancora(null, dia(d), caixa),
    )

    @Test
    fun `cada conta espera a ancora dela mais os realizados dela depois da ancora, ate hoje`() {
        val c = conferencia(
            conferidasEm(14, corrente = 100_000, carteira = 5_000),
            listOf(
                lancamento(14, -9_999, conta = "corrente"),
                lancamento(15, -2_000, conta = "corrente"),
                lancamento(17, 50_000, conta = "corrente"),
                lancamento(16, -1_000, StatusLancamento.PREVISTO, conta = "carteira"),
                lancamento(16, -300, conta = "carteira"),
            ),
        )
        // O realizado do dia da âncora já está nela, e o previsto não está no banco.
        assertEquals(mapOf("corrente" to 148_000L, "carteira" to 4_700L), c.esperados())
        val corrente = c.contas.first { it.conta.id == "corrente" }
        assertEquals(2_000L, corrente.diferenca(150_000))
        assertEquals(0L, corrente.diferenca(148_000))
        assertEquals(152_700L, c.total)
        assertEquals(0L, c.semConta)
        assertEquals(dia(15), c.conferidaEm)
    }

    @Test
    fun `a conferencia tem um campo por conta ativa do fluxo de caixa, pela marca e nao pelo tipo`() {
        val marcadas = listOf(
            Conta("caixinha", "Caixinha", TipoConta.INVESTIMENTO, "p1", fluxoDeCaixa = true),
            Conta("paralela", "Paralela", TipoConta.CAIXA, "p1", fluxoDeCaixa = false),
            Conta("antiga", "Antiga", TipoConta.CAIXA, "p1", arquivada = true),
            Conta("corrente", "Corrente", TipoConta.CAIXA, "p1"),
        )
        val c = conferencia(emptyList(), emptyList(), marcadas)

        assertEquals(listOf("caixinha", "corrente"), c.contas.map { it.conta.id })
    }

    @Test
    fun `as novas ancoras ficam no fim de ontem, sem o que os realizados de hoje movem em cada conta`() {
        val lancamentos = listOf(
            lancamento(17, -3_000, conta = "corrente"),
            lancamento(17, 1_000, conta = "carteira"),
            lancamento(16, -500, conta = "corrente"),
        )
        val c = conferencia(conferidasEm(10, 0, 0), lancamentos)

        val novas = c.novasAncoras(mapOf("corrente" to 80_000L, "carteira" to 2_000L))

        assertEquals(
            listOf(Ancora("corrente", ontem, 83_000), Ancora("carteira", ontem, 1_000), Ancora(null, ontem, 0)),
            novas,
        )
        // Logo depois de gravar, o app espera em cada conta o saldo informado, e o total é a soma.
        val depois = conferencia(conferidasEm(10, 0, 0) + novas, lancamentos)
        assertEquals(mapOf("corrente" to 80_000L, "carteira" to 2_000L), depois.esperados())
        assertEquals(82_000L, depois.total)
        assertEquals(hoje, depois.conferidaEm)
    }

    @Test
    fun `o realizado sem conta entra no total, e a conferencia guarda o oposto do de hoje no caixa todo`() {
        val lancamentos = listOf(
            lancamento(14, -700),
            lancamento(15, -400),
            lancamento(17, -250),
        )
        val c = conferencia(conferidasEm(14, corrente = 10_000, carteira = 1_000), lancamentos)

        // O de depois da última conferência entra no total, fora dos campos.
        assertEquals(mapOf("corrente" to 10_000L, "carteira" to 1_000L), c.esperados())
        assertEquals(-650L, c.semConta)
        assertEquals(10_350L, c.total)
        // A diferença aparece na conta que pagou, e a do total explica.
        val saldos = mapOf("corrente" to 9_350L, "carteira" to 1_000L)
        assertEquals(-650L, c.contas.first().diferenca(9_350))
        assertEquals(0L, c.diferencaTotal(saldos))

        val novas = c.novasAncoras(saldos)
        assertEquals(Ancora(null, ontem, 250), novas.last())

        // Depois de gravar, o de até ontem está nos saldos, e o de hoje continua no total.
        val depois = conferencia(conferidasEm(14, 10_000, 1_000) + novas, lancamentos)
        assertEquals(10_350L, depois.total)
        assertEquals(0L, depois.semConta)
        assertEquals(0L, depois.diferencaTotal(saldos))
    }

    @Test
    fun `o realizado sem conta lancado depois da conferencia entra no total`() {
        val antes = listOf(lancamento(17, -3_000, conta = "corrente"))
        val novas = conferencia(emptyList(), antes).novasAncoras(mapOf("corrente" to 80_000L, "carteira" to 0L))

        val depois = conferencia(novas, antes + lancamento(17, -700))

        assertEquals(79_300L, depois.total)
        assertEquals(-700L, depois.semConta)
        assertEquals(80_000L, depois.contas.first().esperadoNoBanco)
    }

    @Test
    fun `conferir de novo no mesmo dia troca as ancoras do mesmo dia`() {
        val lancamentos = listOf(lancamento(17, -3_000, conta = "corrente"))
        val primeira = conferencia(conferidasEm(10, 0, 0), lancamentos)
            .novasAncoras(mapOf("corrente" to 80_000L, "carteira" to 500L))

        val segunda = conferencia(conferidasEm(10, 0, 0) + primeira, lancamentos)

        assertEquals(1_000L, segunda.contas.first().diferenca(81_000))
        assertEquals(
            listOf(Ancora("corrente", ontem, 84_000), Ancora("carteira", ontem, 500), Ancora(null, ontem, 0)),
            segunda.novasAncoras(mapOf("corrente" to 81_000L, "carteira" to 500L)),
        )
    }

    @Test
    fun `a conta sem ancora e a primeira conferencia dela, e o total fica sem a diferenca`() {
        val c = conferencia(
            listOf(Ancora("corrente", dia(14), 10_000), Ancora(null, dia(14), 0)),
            listOf(lancamento(15, -200, conta = "carteira"), lancamento(17, -50, conta = "carteira")),
        )
        val carteira = c.contas.first { it.conta.id == "carteira" }

        assertNull(carteira.ancora)
        assertNull(carteira.esperadoNoBanco)
        assertNull(carteira.diferenca(1_000))
        assertEquals(1, c.contasSemConferencia)
        assertNull(c.diferencaTotal(mapOf("corrente" to 10_000L, "carteira" to 1_000L)))
        // A carteira passa a ter âncora própria, e o realizado dela de hoje não vai para o caixa todo.
        assertEquals(
            listOf(Ancora("corrente", ontem, 10_000), Ancora("carteira", ontem, 1_050), Ancora(null, ontem, 0)),
            c.novasAncoras(mapOf("corrente" to 10_000L, "carteira" to 1_000L)),
        )
    }

    @Test
    fun `sem ancora nao ha o que esperar, e a primeira conferencia vira o ponto de partida`() {
        val c = conferencia(emptyList(), listOf(lancamento(17, -250, conta = "corrente"), lancamento(17, 100)))

        assertNull(c.total)
        assertNull(c.conferidaEm)
        assertEquals(2, c.contasSemConferencia)
        assertEquals(
            listOf(Ancora("corrente", ontem, 5_250), Ancora("carteira", ontem, 0), Ancora(null, ontem, -100)),
            c.novasAncoras(mapOf("corrente" to 5_000L, "carteira" to 0L)),
        )
    }

    @Test
    fun `a ancora legada do caixa todo perde a vigencia na primeira conferencia conta a conta`() {
        val legada = listOf(Ancora(null, dia(10), 50_000))
        val c = conferencia(legada, listOf(lancamento(12, -1_000)))
        assertEquals(49_000L, c.total)

        val novas = c.novasAncoras(mapOf("corrente" to 30_000L, "carteira" to 19_000L))
        val depois = conferencia(legada + novas, listOf(lancamento(12, -1_000)))

        assertEquals(49_000L, depois.total)
        assertEquals(0L, depois.semConta)
    }

    @Test
    fun `o aporte sai da conta, o resgate entra, e a transferencia entre contas do fluxo soma zero`() {
        val c = conferencia(
            conferidasEm(14, corrente = 10_000, carteira = 1_000),
            listOf(
                lancamento(15, -4_000, natureza = Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "reserva"),
                lancamento(16, 1_500, natureza = Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "reserva"),
                lancamento(16, -2_000, natureza = Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "carteira"),
            ),
        )
        assertEquals(mapOf("corrente" to 5_500L, "carteira" to 3_000L), c.esperados())
        assertEquals(8_500L, c.total)
    }

    @Test
    fun `a conta fora do fluxo de caixa fica de fora`() {
        val lancamentos = listOf(lancamento(15, 9_000, conta = "reserva"), lancamento(17, -300, conta = "reserva"))
        val c = conferencia(conferidasEm(14, 1_000, 0) + Ancora("reserva", dia(14), 70_000), lancamentos)

        assertEquals(listOf("corrente", "carteira"), c.contas.map { it.conta.id })
        assertEquals(1_000L, c.total)
        assertEquals(Ancora(null, ontem, 0), c.novasAncoras(mapOf("corrente" to 1_000L, "carteira" to 0L)).last())
    }

    @Test
    fun `o saldo negativo e o zero valem`() {
        val c = conferencia(conferidasEm(16, 0, 0), emptyList())

        assertEquals(-12_000L, c.contas.first().diferenca(-12_000))
        assertEquals(Ancora("corrente", ontem, -12_000), c.novasAncoras(mapOf("corrente" to -12_000L, "carteira" to 0L)).first())
    }

    @Test(expected = IllegalArgumentException::class)
    fun `sem o saldo de todas as contas nao ha ancora`() {
        conferencia(emptyList(), emptyList()).novasAncoras(mapOf("corrente" to 1_000L))
    }

    @Test
    fun `conferir uma conta so troca a ancora dela, e as outras e o total continuam certos`() {
        val antes = conferidasEm(10, corrente = 100_000, carteira = 5_000)
        val lancamentos = listOf(
            lancamento(12, -2_000, conta = "corrente"),
            lancamento(13, -300, conta = "carteira"),
            lancamento(17, -3_000, conta = "corrente"),
            lancamento(17, -40, conta = "carteira"),
        )
        val c = conferencia(antes, lancamentos)
        val nova = c.novaAncora("corrente", 90_000)

        // O realizado de hoje sai da âncora, como na conferência de todas.
        assertEquals(Ancora("corrente", ontem, 93_000), nova)
        val depois = conferencia(antes + nova, lancamentos)
        assertEquals(mapOf("corrente" to 90_000L, "carteira" to 4_660L), depois.esperados())
        assertEquals(94_660L, depois.total)
        assertEquals(0L, depois.semConta)
        // Conferir a outra depois, no mesmo dia, dá o mesmo que conferir as duas juntas.
        val asDuas = conferencia(antes + nova + depois.novaAncora("carteira", 4_000), lancamentos)
        val juntas = conferencia(antes + c.novasAncoras(mapOf("corrente" to 90_000L, "carteira" to 4_000L)), lancamentos)
        assertEquals(juntas.esperados(), asDuas.esperados())
        assertEquals(juntas.total, asDuas.total)
    }

    @Test
    fun `cada conta tem o dia da conferencia dela, e a de todas mostra o mais antigo`() {
        val antes = conferidasEm(10, 0, 0)
        val iguais = conferencia(antes, emptyList())
        assertEquals(dia(11), iguais.conferidaEm)
        assertFalse(iguais.emDiasDiferentes)

        val depois = conferencia(antes + iguais.novaAncora("corrente", 1_000), emptyList())
        assertEquals(listOf(hoje, dia(11)), depois.contas.map { it.conferidaEm })
        assertEquals(dia(11), depois.conferidaEm)
        assertTrue(depois.emDiasDiferentes)

        // A conta sem conferência não puxa o dia, e a âncora só do caixa todo vale sem nenhuma conta conferida.
        val soUma = conferencia(listOf(Ancora("corrente", dia(14), 0), Ancora(null, dia(10), 0)), emptyList())
        assertEquals(dia(15), soUma.conferidaEm)
        assertFalse(soUma.emDiasDiferentes)
        assertEquals(dia(11), conferencia(listOf(Ancora(null, dia(10), 0)), emptyList()).conferidaEm)
    }

    @Test
    fun `a conta arquivada nao puxa o dia da conferencia mais antiga`() {
        val comAntiga = contas + Conta("antiga", "Antiga", TipoConta.CAIXA, "p1", arquivada = true)
        val c = conferencia(conferidasEm(14, 0, 0) + Ancora("antiga", dia(1), 500), emptyList(), comAntiga)

        assertEquals(dia(15), c.conferidaEm)
        assertFalse(c.emDiasDiferentes)
    }

    @Test
    fun `a transferencia entre contas conferidas em dias diferentes conta so na que ainda nao a tem no saldo`() {
        for (valor in listOf(-2_000L, 2_000L)) {
            val pix = lancamento(14, valor, natureza = Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "carteira")
            val antes = conferidasEm(10, corrente = 10_000, carteira = 5_000)
            val c = conferencia(antes, listOf(pix))
            assertEquals("$valor", 15_000L, c.total)

            // O saldo da corrente no banco já tem o Pix. O da carteira, conferida antes, ainda não.
            val daCorrente = conferencia(antes + c.novaAncora("corrente", 10_000 + valor), listOf(pix))
            assertEquals("$valor", mapOf("corrente" to 10_000 + valor, "carteira" to 5_000 - valor), daCorrente.esperados())
            assertEquals("$valor", 15_000L, daCorrente.total)

            // E o contrário: conferida só a conta do outro lado.
            val daCarteira = conferencia(antes + c.novaAncora("carteira", 5_000 - valor), listOf(pix))
            assertEquals("$valor", mapOf("corrente" to 10_000 + valor, "carteira" to 5_000 - valor), daCarteira.esperados())
            assertEquals("$valor", 15_000L, daCarteira.total)
        }
    }

    @Test
    fun `a primeira conferencia de uma conta, como a do dinheiro depois de um saque, parte do saldo informado`() {
        val saque = lancamento(14, -10_000, natureza = Natureza.TRANSFERENCIA, conta = "corrente", contraConta = "carteira")
        val antes = listOf(Ancora("corrente", dia(10), 50_000), Ancora(null, dia(10), 0))
        val c = conferencia(antes, listOf(saque))
        assertNull(c.contas.last().conferidaEm)

        // Dos 100 sacados, sobraram 80 na mão.
        val depois = conferencia(antes + c.novaAncora("carteira", 8_000), listOf(saque))
        assertEquals(mapOf("corrente" to 40_000L, "carteira" to 8_000L), depois.esperados())
        assertEquals(48_000L, depois.total)
        assertEquals(0L, depois.semConta)
        assertEquals(0, depois.contasSemConferencia)
    }

    @Test
    fun `sem nenhuma conferencia, conferir uma conta so parte dela, e o total e o saldo dela`() {
        val lancamentos = listOf(lancamento(15, -100, conta = "carteira"), lancamento(15, -70), lancamento(17, -30))
        val c = conferencia(emptyList(), lancamentos)
        // O sem conta de até ontem não entra em saldo nenhum, e o de hoje mudaria a conta ao recebê-la.
        assertEquals(listOf(dia(17)), c.realizadosSemConta.map { it.data })

        val depois = conferencia(listOf(c.novaAncora("corrente", 1_000)), lancamentos)
        assertEquals(1_000L, depois.total)
        assertEquals(1, depois.contasSemConferencia)
    }

    @Test
    fun `os realizados sem conta sao os de depois da ultima conferencia de todas, em ordem de data`() {
        val lancamentos = listOf(
            lancamento(17, -5),
            lancamento(10, -1),
            lancamento(11, -2),
            lancamento(12, -3, StatusLancamento.PREVISTO),
            lancamento(13, -4, conta = "corrente"),
        )
        val antes = conferidasEm(10, 0, 0)
        val c = conferencia(antes, lancamentos)
        assertEquals(listOf(-2L, -5L), c.realizadosSemConta.map { it.valorCentavos })

        // A conferência de uma conta não os cobre, e a de todas, sim, com o de hoje, que ela desconta.
        val deUma = conferencia(antes + c.novaAncora("corrente", 0), lancamentos)
        assertEquals(listOf(-2L, -5L), deUma.realizadosSemConta.map { it.valorCentavos })
        val ancorasDeTodas = antes + c.novasAncoras(mapOf("corrente" to 0L, "carteira" to 0L))
        assertTrue(conferencia(ancorasDeTodas, lancamentos).realizadosSemConta.isEmpty())

        // Com outro do mesmo dia lançado depois dela, o app não sabe qual é qual, e os dois aparecem.
        val comOutro = conferencia(ancorasDeTodas, lancamentos + lancamento(17, -8))
        assertEquals(listOf(-5L, -8L), comOutro.realizadosSemConta.map { it.valorCentavos })
    }

    @Test
    fun `o sem conta lancado depois da conferencia de todas, no dia dela, aparece`() {
        val c = conferencia(conferidasEm(13, corrente = 10_000, carteira = 1_000), listOf(lancamento(14, -700)))

        assertEquals(listOf(-700L), c.realizadosSemConta.map { it.valorCentavos })
    }

    @Test
    fun `o saldo no banco e o da conta ou, sem conta, o total`() {
        val c = conferencia(conferidasEm(14, corrente = 10_000, carteira = 1_000), listOf(lancamento(15, -300)))

        assertEquals(10_000L, c.noBanco("corrente"))
        assertEquals(10_700L, c.noBanco(null))
        assertNull(c.noBanco("reserva"))
    }

    @Test
    fun `o sem conta que ganha a conta antes de salvar fica certo na conta e no total`() {
        val antes = conferidasEm(10, corrente = 10_000, carteira = 1_000)
        val lancamentos = listOf(lancamento(16, -700, conta = "corrente"), lancamento(17, -250, conta = "corrente"))
        val c = conferencia(antes, lancamentos)
        assertEquals(0L, c.contas.first().diferenca(9_050))

        val depois = conferencia(antes + c.novaAncora("corrente", 9_050), lancamentos)
        assertEquals(9_050L, depois.contas.first().esperadoNoBanco)
        assertEquals(10_050L, depois.total)
    }

    @Test
    fun `o sem conta de ate ontem se corrige ao ganhar a conta depois de salvar, e o de hoje, so na proxima conferencia`() {
        val antes = conferidasEm(10, corrente = 10_000, carteira = 1_000)
        fun depoisDeSalvar(d: Int, conta: String?): Conferencia {
            val nova = conferencia(antes, listOf(lancamento(d, -700))).novaAncora("corrente", 9_300)
            return conferencia(antes + nova, listOf(lancamento(d, -700, conta = conta)))
        }
        // Sem a conta, os dois contam em dobro no total.
        assertEquals(9_600L, depoisDeSalvar(16, null).total)
        assertEquals(9_600L, depoisDeSalvar(17, null).total)

        assertEquals(9_300L, depoisDeSalvar(16, "corrente").contas.first().esperadoNoBanco)
        assertEquals(10_300L, depoisDeSalvar(16, "corrente").total)

        val deHoje = depoisDeSalvar(17, "corrente")
        assertEquals(8_600L, deHoje.contas.first().esperadoNoBanco)
        assertEquals(Ancora("corrente", ontem, 10_000), deHoje.novaAncora("corrente", 9_300))
    }

    @Test
    fun `o sem conta ja descontado na conferencia de todas deixa resto no total ate a proxima de todas`() {
        // Limitação do README: a âncora do caixa todo guarda o oposto do lançamento do dia dela. O diálogo não
        // o lista, mas o casal ainda pode dar a conta a ele pelo fluxo de caixa.
        val antes = conferidasEm(13, corrente = 10_000, carteira = 1_000, caixa = 700)
        val semConta = conferencia(antes, listOf(lancamento(14, -700)))
        assertEquals(11_000L, semConta.total)
        assertTrue(semConta.realizadosSemConta.isEmpty())

        val comConta = listOf(lancamento(14, -700, conta = "corrente"))
        val deUma = antes + conferencia(antes, comConta).novaAncora("corrente", 10_000)
        assertEquals(10_000L, conferencia(deUma, comConta).contas.first().esperadoNoBanco)
        assertEquals(11_700L, conferencia(deUma, comConta).total)

        val deTodas = deUma + conferencia(deUma, comConta).novasAncoras(mapOf("corrente" to 10_000L, "carteira" to 1_000L))
        assertEquals(11_000L, conferencia(deTodas, comConta).total)
    }

    @Test(expected = IllegalArgumentException::class)
    fun `a conta fora da conferencia nao tem ancora nova`() {
        conferencia(emptyList(), emptyList()).novaAncora("reserva", 1_000)
    }

    @Test
    fun `os lancamentos vem de depois da ancora vigente mais antiga, ou de ontem`() {
        assertEquals(ontem, Conferencia.desde(emptyList(), contas, hoje))
        assertEquals(
            dia(10),
            Conferencia.desde(
                listOf(Ancora("corrente", dia(3), 1), Ancora("corrente", dia(12), 1), Ancora(null, dia(10), 0)),
                contas,
                hoje,
            ),
        )
        // A âncora de conta fora do fluxo, e a de antes da vigente, não puxam a leitura para trás.
        assertEquals(dia(12), Conferencia.desde(listOf(Ancora("reserva", dia(1), 1), Ancora("corrente", dia(12), 1)), contas, hoje))
        assertEquals(ontem, Conferencia.desde(listOf(Ancora("corrente", dia(20), 1)), contas, hoje))
    }
}
