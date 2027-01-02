package br.com.rodorush.noazul.ui.lancamentos

import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.CompraRepository
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.ValidacaoCompra
import br.com.rodorush.noazul.fatura.ondeCaiu
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.LancamentoRepository
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.lancamento.aindaPrevisto
import br.com.rodorush.noazul.lancamento.confirmado
import java.time.LocalDate
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * O que o formulário do lançamento e da compra grava e apaga, com o [aviso] do que falhou depois e o desfazer do
 * último apagado, da última baixa ou da última prevista confirmada. O fluxo de caixa, os relatórios e a caixa de entrada
 * abrem o mesmo formulário.
 *
 * @param hoje o dia de hoje.
 */
internal class EdicaoDeLancamentos(
    private val repositorio: LancamentoRepository,
    private val compras: CompraRepository,
    private val hoje: () -> LocalDate,
) {
    private val _aviso = MutableStateFlow<AvisoLancamentos?>(null)
    val aviso: StateFlow<AvisoLancamentos?> = _aviso.asStateFlow()

    /** Devolve o último apagado, ou os dois da última baixa ou da última prevista confirmada, na casa de onde saiu. */
    private var desfazerUltimo: (() -> Unit)? = null

    private val _aCaminho = MutableStateFlow<Set<String>>(emptySet())

    /**
     * Os ids do que está a caminho do servidor: o previsto e o lançamento do aviso de cada baixa, o previsto que se
     * confirma ou que muda e continua previsto, e a compra prevista e a do aviso que a confirma.
     */
    val aCaminho: StateFlow<Set<String>> = _aCaminho.asStateFlow()

    fun avisar(aviso: AvisoLancamentos) {
        _aviso.value = aviso
    }

    fun avisoVisto() {
        _aviso.value = null
    }

    /**
     * Valida e grava [lancamento] na casa [hid]. O que era previsto e já foi pago, como por um aviso do banco que chegou com
     * o formulário aberto, fica como está. O que continua previsto espera o servidor, e o resto vale na hora, mesmo sem
     * rede.
     *
     * @param original o lançamento como está gravado, ou `null` no novo e no previsto que saiu de onde a tela o acha.
     * @param eraPrevisto se ele estava previsto quando o casal começou a mudá-lo.
     * @param aoTerminar chamado uma vez se não há erro, com o que impediu a gravação ou com `null`. Devolve se a falha
     * ainda se mostra onde se pediu: se o formulário já fechou, ela vai para o [aviso].
     * @return o erro que impediu o pedido, ou `null`. A recusa do servidor ao que valeu na hora chega depois, em [aviso].
     */
    fun salvar(
        hid: String,
        lancamento: Lancamento,
        base: Cadastros,
        original: Lancamento?,
        eraPrevisto: Boolean = false,
        aoTerminar: (FalhaNoPrevisto?) -> Boolean = { false },
    ): ErroLancamento? {
        val terminar = { falha: FalhaNoPrevisto? ->
            if (!aoTerminar(falha) && falha != null) avisar(AvisoLancamentos.PrevistoNaoSalvo(falha))
        }
        // Do importado só a categoria se grava, e nada o devolve a previsto.
        val doPrevisto = eraPrevisto && lancamento.origem == Origem.MANUAL
        // Antes de validar: contra o que já mudou, a recusa diria outra coisa.
        if (doPrevisto && !aindaPrevisto(original)) {
            terminar(FalhaNoPrevisto.MUDOU)
            return null
        }
        ValidacaoLancamento.validar(lancamento, base, original, hoje())?.let { return it }
        when {
            doPrevisto && lancamento.status == StatusLancamento.PREVISTO -> {
                // A lista ainda o mostra sem a mudança: o ✓ dado até a resposta gravaria por cima dela.
                _aCaminho.value += lancamento.id
                repositorio.editarPrevisto(hid, lancamento) { falha ->
                    _aCaminho.value -= lancamento.id
                    terminar(falha)
                }
            }
            else -> {
                repositorio.salvar(hid, lancamento) { avisar(AvisoLancamentos.FalhaAoSalvar) }
                terminar(null)
            }
        }
        return null
    }

    /**
     * Valida e confirma o valor do [previsto] na casa [hid]. O segundo pedido, com o primeiro a caminho, não vale.
     *
     * @return o erro que impediu o pedido, ou `null`. O que o servidor não confirma chega depois, em [aviso].
     */
    fun confirmar(hid: String, previsto: Lancamento, base: Cadastros): ErroLancamento? {
        // A fatura que se confirma ainda não está gravada.
        val original = previsto.takeUnless(::ehFatura)
        ValidacaoLancamento.validar(confirmado(previsto), base, original, hoje())?.let { return it }
        if (previsto.id in _aCaminho.value) return null
        _aCaminho.value += previsto.id
        repositorio.confirmar(hid, previsto) { falha ->
            _aCaminho.value -= previsto.id
            if (falha != null) avisar(AvisoLancamentos.NaoConfirmado(falha))
        }
        return null
    }

    /**
     * Valida e grava [compra] na casa [hid], com a descrição sem espaço nas pontas. Se ela não está na fatura aberta, o
     * [aviso] diz em qual caiu.
     *
     * @param gravadas as compras da casa.
     * @param manterEstorno se o estorno não foi mexido, e fica o que está no servidor.
     * @return como em [salvar].
     */
    fun salvarCompra(hid: String, compra: Compra, base: Cadastros, gravadas: List<Compra>, manterEstorno: Boolean): ErroCompra? {
        val limpa = compra.copy(descricao = compra.descricao.trim())
        val original = gravadas.firstOrNull { it.id == limpa.id && limpa.id.isNotEmpty() }
        if (limpa.id.isNotEmpty() && original == null) return ErroCompra.INDISPONIVEL
        ValidacaoCompra.validar(limpa, base, original, hoje())?.let { return it }
        // Antes de gravar: a recusa do servidor chega depois e toma o lugar dele.
        ondeCaiu(limpa, original, base.cartoes, hoje())?.let { avisar(AvisoLancamentos.CompraEmOutraFatura(it)) }
        compras.salvar(hid, limpa, existente = original != null, manterEstorno) { avisar(AvisoLancamentos.FalhaAoSalvar) }
        return null
    }

    /**
     * Apaga o lançamento manual ou o do push e avisa com a opção de desfazer. O importado não se apaga pelo app, e a
     * fatura do cartão volta às compras por [voltarAsCompras].
     */
    fun apagar(hid: String, lancamento: Lancamento) {
        if (lancamento.origem !in APAGAVEIS || lancamento.id.isEmpty() || ehFatura(lancamento)) return
        apagarLancamento(hid, lancamento, AvisoLancamentos.Apagado(lancamento))
    }

    /** Apaga a fatura [gravada], que volta a ser a soma das compras, e avisa com a opção de desfazer. */
    fun voltarAsCompras(hid: String, gravada: Lancamento) =
        apagarLancamento(hid, gravada, AvisoLancamentos.VoltouAsCompras(gravada))

    private fun apagarLancamento(hid: String, lancamento: Lancamento, aviso: AvisoLancamentos) {
        desfazerUltimo = { repositorio.salvar(hid, lancamento) { avisar(AvisoLancamentos.FalhaAoSalvar) } }
        // O aviso vem antes: a recusa do servidor chega depois e toma o lugar dele.
        avisar(aviso)
        repositorio.apagar(hid, lancamento.id) { avisar(AvisoLancamentos.FalhaAoApagar) }
    }

    /** Apaga a compra manual ou a do push e avisa com a opção de desfazer. */
    fun apagarCompra(hid: String, compra: Compra) {
        if (compra.origem !in APAGAVEIS || compra.id.isEmpty()) return
        desfazerUltimo = { compras.salvar(hid, compra) { avisar(AvisoLancamentos.FalhaAoSalvar) } }
        avisar(AvisoLancamentos.CompraApagada(compra))
        compras.apagar(hid, compra.id) { avisar(AvisoLancamentos.FalhaAoApagar) }
    }

    /**
     * Dá baixa no [previsto] com o lançamento [doBanco], que veio do aviso: o previsto fica pago, com o dia e o valor
     * dele, e ele sai. O resultado chega depois, em [aviso]: a baixa dada oferece desfazer, que devolve os dois. O
     * segundo pedido da mesma baixa, com o primeiro a caminho, não vale.
     */
    fun darBaixa(hid: String, previsto: Lancamento, doBanco: Lancamento) {
        val dela = setOf(previsto.id, doBanco.id)
        if (_aCaminho.value.any { it in dela }) return
        _aCaminho.value += dela
        repositorio.darBaixa(hid, previsto, doBanco) { falha ->
            _aCaminho.value -= dela
            if (falha == null) {
                desfazerUltimo = { repositorio.desfazerBaixa(hid, previsto, doBanco) { avisar(AvisoLancamentos.FalhaAoSalvar) } }
                avisar(AvisoLancamentos.BaixaDada(previsto))
            } else {
                avisar(AvisoLancamentos.BaixaNaoDada(falha))
            }
        }
    }

    /**
     * Confirma a compra [prevista] com a compra [doBanco], que veio do aviso: a do banco fica, e a prevista sai. O
     * resultado chega depois, em [aviso], como em [darBaixa].
     */
    fun confirmarPrevista(hid: String, prevista: Compra, doBanco: Compra) {
        val dela = setOf(prevista.id, doBanco.id)
        if (_aCaminho.value.any { it in dela }) return
        _aCaminho.value += dela
        compras.confirmarPrevista(hid, prevista, doBanco) { falha ->
            _aCaminho.value -= dela
            if (falha == null) {
                desfazerUltimo = { compras.desfazerPrevista(hid, prevista, doBanco) { avisar(AvisoLancamentos.FalhaAoSalvar) } }
                avisar(AvisoLancamentos.PrevistaConfirmada(prevista))
            } else {
                avisar(AvisoLancamentos.PrevistaNaoConfirmada(falha))
            }
        }
    }

    /**
     * Devolve o último lançamento, compra ou valor de fatura apagado, com o mesmo id, ou desfaz a última baixa ou a última
     * prevista confirmada, na casa de onde saiu.
     */
    fun desfazer() {
        val acao = desfazerUltimo ?: return
        desfazerUltimo = null
        acao()
    }

    private companion object {
        /** O que o app apaga: o lançado à mão e o que veio do push. O importado sai só pelo import. */
        val APAGAVEIS = setOf(Origem.MANUAL, Origem.CAPTURA)
    }
}

/** Se [l] é a fatura de um cartão, que nasce das compras dele. */
internal fun ehFatura(l: Lancamento) = l.natureza == Natureza.FATURA && l.cartao != null
