package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.lancamento.Origem
import java.time.LocalDate

/**
 * Compra no cartão de crédito. Ela não é linha do fluxo de caixa: a fatura do cartão soma as compras
 * do ciclo ([Faturas]), e é a fatura que entra no fluxo.
 *
 * @property id id do documento no Firestore. Vazio numa compra nova, que ganha o id ao ser salva.
 * @property cartao id do cartão.
 * @property final os 4 últimos dígitos do cartão em que ela foi feita, um dos finais dele, ou `null` quando não foi
 * dito ou não há, como no IOF e na anuidade.
 * @property data o dia da compra, que decide em que fatura ela cai.
 * @property valorCentavos a compra inteira, negativa como a despesa, mesmo na parcelada.
 * @property parcelas em quantas faturas seguidas a compra se divide, de 1 a [ValidacaoCompra.PARCELAS_MAX].
 * @property categoria id da categoria ou da subcategoria, ou `null` para "sem categoria".
 * @property captura id da captura de onde a compra veio, só na [Origem.CAPTURA]. O id do documento é
 * `cap-{captura}`, o mesmo da compra manual que resolve a captura na caixa de entrada.
 * @property estornadaEm o dia em que a loja devolveu a compra inteira, ou `null` se ela vale. Ele decide se
 * a compra é riscada na fatura dela ou se vira crédito em outra ([Faturas.itens]).
 * @property foraDaMedia se ela não se repete, e por isso não conta na média que estima a fatura aberta
 * ([ProjecaoDaFatura]). Só na compra à vista: a parcelada nunca conta.
 * @property prevista se o banco ainda não a cobrou, e o aviso dele deve confirmá-la. Só na lançada à mão, e sem estorno.
 */
data class Compra(
    val id: String,
    val cartao: String,
    val data: LocalDate,
    val descricao: String,
    val valorCentavos: Long,
    val parcelas: Int = 1,
    val categoria: String? = null,
    val origem: Origem = Origem.MANUAL,
    val captura: String? = null,
    val estornadaEm: LocalDate? = null,
    val foraDaMedia: Boolean = false,
    val final: String? = null,
    val prevista: Boolean = false,
)
