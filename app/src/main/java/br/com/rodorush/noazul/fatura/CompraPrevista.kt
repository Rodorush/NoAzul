package br.com.rodorush.noazul.fatura

import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.Par
import br.com.rodorush.noazul.lancamento.serve
import br.com.rodorush.noazul.lancamento.umParaCada
import java.time.temporal.ChronoUnit
import kotlin.math.abs

/**
 * A compra prevista que cada compra do aviso do banco pode confirmar, pelo id da do aviso. É a do mesmo cartão e do
 * mesmo final, até 10 dias antes ou depois, com o valor igual ou até 30% diferente, como na cobrança em dólar. A que está
 * sem final serve a qualquer um. Cada prevista serve a uma compra só, na ordem de [umParaCada]. O nome não conta, porque
 * o do banco costuma ser outro. A parcelada fica de fora: o aviso não diz as parcelas.
 *
 * A de valor igual e até 3 dias de distância, quando é uma só, a Cloud Function já confirma ao ler o aviso
 * (`functions/src/baixa.ts`).
 */
fun previstasDosAvisos(compras: List<Compra>): Map<String, Compra> {
    val previstas = compras.filter { it.prevista && it.parcelas == 1 }
    return umParaCada(compras.filter(::doAviso).flatMap { doBanco -> previstas.mapNotNull { parDe(doBanco, it) } }, Compra::id)
}

/** A compra [doBanco] com o que o casal já tinha dito na [prevista]: a categoria e a marca da média. */
fun comPrevista(doBanco: Compra, prevista: Compra): Compra = doBanco.copy(
    categoria = prevista.categoria ?: doBanco.categoria,
    foraDaMedia = prevista.foraDaMedia || doBanco.foraDaMedia,
)

/** O que a confirmação faz com o que está no servidor na hora dela. */
enum class PassoDaPrevista { GRAVAR, JA_FEITA, MUDOU }

/**
 * O passo de confirmar a [prevista] com a compra [doBanco], como a tela mostra as duas. Se uma delas mudou em outro
 * aparelho, nada se grava.
 *
 * @param gravada a prevista como está no servidor, ou `null` se saiu. Sem ela, com a do aviso já confirmada, uma
 * tentativa anterior gravou sem a resposta chegar.
 * @param avisoGravado a compra do aviso como está no servidor, ou `null` se foi apagada.
 */
fun passoDaPrevista(gravada: Compra?, avisoGravado: Compra?, prevista: Compra, doBanco: Compra): PassoDaPrevista = when {
    gravada == null && avisoGravado == comPrevista(doBanco, prevista) -> PassoDaPrevista.JA_FEITA
    gravada == prevista && avisoGravado == doBanco -> PassoDaPrevista.GRAVAR
    else -> PassoDaPrevista.MUDOU
}

/** Se ela veio de um aviso do banco: a do push e a lançada à mão pela caixa de entrada, que tem o id da captura. */
private fun doAviso(c: Compra): Boolean =
    (c.origem == Origem.CAPTURA || c.id.startsWith("cap-")) && !c.prevista && c.parcelas == 1 && c.estornadaEm == null

private fun parDe(doBanco: Compra, prevista: Compra): Par<Compra>? {
    val mesmoFinal = doBanco.final == null || prevista.final == null || doBanco.final == prevista.final
    if (doBanco.cartao != prevista.cartao || !mesmoFinal) return null
    val dias = abs(ChronoUnit.DAYS.between(prevista.data, doBanco.data))
    val diferenca = abs(doBanco.valorCentavos - prevista.valorCentavos)
    return if (serve(dias, diferenca, prevista.valorCentavos)) Par(doBanco, prevista, dias, diferenca) else null
}
