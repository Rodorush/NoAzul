package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.fatura.Fatura
import java.time.LocalDate

/**
 * Se o valor do lançamento [l] ainda pode mudar: o previsto que o casal não confirmou. A fatura do cartão se
 * confirma com o valor do banco, que a grava. Até lá, a compra nova e o estorno a mudam.
 *
 * @param fatura a do cartão que tem o id de [l], ou `null` no que não é uma.
 */
fun podeMudar(l: Lancamento, fatura: Fatura?): Boolean = when {
    l.status == StatusLancamento.REALIZADO -> false
    l.natureza == Natureza.FATURA -> fatura?.gravada == null
    else -> !l.valorConfirmado
}

/**
 * Se o previsto [l] se marca como realizado pela lista, com o ✓: o lançado à mão, o da recorrência ou a fatura. A
 * fatura, só depois de fechada: paga antes, ela ficaria com a soma parcial, e a compra que ainda entra no ciclo não a
 * mudaria mais. A que os estornos zeraram não tem o que pagar. A que fecha com a tela aberta desde um dia anterior ainda
 * traz a projeção ou a compra prevista, e espera a leitura nova: nenhuma das duas é gravada nela.
 *
 * @param fatura como em [podeMudar].
 */
fun podeRealizar(l: Lancamento, fatura: Fatura?, hoje: LocalDate): Boolean =
    l.status == StatusLancamento.PREVISTO && l.origem == Origem.MANUAL && l.valorCentavos != 0L &&
        (fatura == null || (!fatura.aberta(hoje) && !fatura.projetada))

/**
 * Se o valor de [l] se confirma pela lista, no botão ao lado do ✓: o que tem o ✓ e ainda pode mudar.
 *
 * @param fatura como em [podeMudar].
 */
fun podeConfirmar(l: Lancamento, fatura: Fatura?, hoje: LocalDate): Boolean =
    podeRealizar(l, fatura, hoje) && podeMudar(l, fatura)

/**
 * O que confirmar o valor de [l] grava. A fatura vai como está, sem a marca: gravá-la já diz que a soma das compras é o
 * valor do banco.
 */
fun confirmado(l: Lancamento): Lancamento = if (l.natureza == Natureza.FATURA) l else l.copy(valorConfirmado = true)

/**
 * Se a edição de um previsto, que o mantém previsto, pode ser gravada por cima do [gravado] no servidor. O que já foi pago,
 * como por um aviso do banco que chegou antes dela, fica como está, e o apagado não volta.
 *
 * @param gravado o que está no servidor, ou `null` se não há nada ou se não dá para ler.
 */
fun aindaPrevisto(gravado: Lancamento?): Boolean = gravado?.status == StatusLancamento.PREVISTO

/** O que confirmar faz com o que está no servidor na hora do toque. */
enum class PassoDoConfirmar { GRAVAR, JA_FEITO, MUDOU }

/**
 * O passo de confirmar o [previsto], como a tela o mostra. O que já foi pago, ou está com outro valor, fica como está. A
 * fatura que ainda é a soma das compras não tem documento, e a gravada já está confirmada.
 *
 * @param existe se há documento com o id dele no servidor.
 * @param gravado o que está no servidor, ou `null` se não há nada ou se não dá para ler.
 */
fun passoDoConfirmar(existe: Boolean, gravado: Lancamento?, previsto: Lancamento): PassoDoConfirmar {
    val ehFatura = previsto.natureza == Natureza.FATURA
    return when {
        !existe -> if (ehFatura) PassoDoConfirmar.GRAVAR else PassoDoConfirmar.MUDOU
        gravado?.status != StatusLancamento.PREVISTO || gravado.valorCentavos != previsto.valorCentavos -> PassoDoConfirmar.MUDOU
        ehFatura || gravado.valorConfirmado -> PassoDoConfirmar.JA_FEITO
        else -> PassoDoConfirmar.GRAVAR
    }
}
