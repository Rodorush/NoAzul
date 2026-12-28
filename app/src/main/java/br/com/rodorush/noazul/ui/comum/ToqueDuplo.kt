package br.com.rodorush.noazul.ui.comum

import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerEvent
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.node.CompositionLocalConsumerModifierNode
import androidx.compose.ui.node.ModifierNodeElement
import androidx.compose.ui.node.PointerInputModifierNode
import androidx.compose.ui.node.currentValueOf
import androidx.compose.ui.node.requireDensity
import androidx.compose.ui.node.requireLayoutCoordinates
import androidx.compose.ui.platform.InspectorInfo
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.IntSize
import kotlin.math.hypot

/**
 * Diz quando o segundo toque de um duplo cai no que não é mais o que foi tocado: a lista subiu, ou uma janela se
 * abriu ou se fechou. Ele poderia gravar o que ninguém escolheu. O toque repetido no mesmo botão, como o do mês
 * anterior, continua valendo. É a mesma regra da página (`hosting/src/toqueDuplo.ts`).
 *
 * A janela nova ele percebe sozinho. O que some ou anda na mesma janela, só a ação que o tira dali sabe: ela
 * chama [mudou].
 */
internal class ToqueDuplo {

    private class Toque(val janela: Any, val x: Float, val y: Float, val quando: Long, var mudou: Boolean = false)

    private var primeiro: Toque? = null

    /**
     * Se o toque vale. O que não vale não conta como o primeiro de outro duplo.
     *
     * @param janela a tela, o diálogo ou o menu em que ele caiu.
     * @param x a posição na tela, em dp, como o [y].
     * @param quando em ms, num relógio que só anda para a frente.
     */
    fun vale(janela: Any, x: Float, y: Float, quando: Long): Boolean {
        val antes = primeiro
        if (antes != null &&
            quando - antes.quando < DURACAO &&
            hypot(x - antes.x, y - antes.y) < DISTANCIA &&
            (antes.mudou || antes.janela != janela)
        ) {
            return false
        }
        primeiro = Toque(janela, x, y, quando)
        return true
    }

    /** O que acabou de ser tocado não está mais ali. */
    fun mudou() {
        primeiro?.mudou = true
    }

    private companion object {
        /** Até quando, em ms, e a que distância, em dp, um toque ainda é o segundo de um duplo. */
        const val DURACAO = 500L
        const val DISTANCIA = 40f
    }
}

/** O [ToqueDuplo] do app, um só para a tela, os diálogos e os menus: o duplo começa num e termina no outro. */
internal val LocalToqueDuplo = staticCompositionLocalOf { ToqueDuplo() }

/** Ignora aqui dentro o toque que o [ToqueDuplo] recusa. Vai na raiz da tela e em cada diálogo e menu. */
internal fun Modifier.ignorarToqueNoQueMudou(): Modifier = this then ElementoDoToqueDuplo

private object ElementoDoToqueDuplo : ModifierNodeElement<NoDoToqueDuplo>() {
    override fun create() = NoDoToqueDuplo()
    override fun update(node: NoDoToqueDuplo) = Unit
    override fun hashCode() = System.identityHashCode(this)
    override fun equals(other: Any?) = other === this
    override fun InspectorInfo.inspectableProperties() {
        name = "ignorarToqueNoQueMudou"
    }
}

private class NoDoToqueDuplo : Modifier.Node(), PointerInputModifierNode, CompositionLocalConsumerModifierNode {

    private var ignorando = false

    override fun onPointerEvent(pointerEvent: PointerEvent, pass: PointerEventPass, bounds: IntSize) {
        // Antes dos botões, que só veem o evento no passo seguinte.
        if (pass != PointerEventPass.Initial) return
        val toques = pointerEvent.changes
        val comeco = toques.singleOrNull()?.takeIf { it.pressed && !it.previousPressed }
        if (comeco != null) {
            val onde = requireLayoutCoordinates().localToScreen(comeco.position)
            ignorando = !currentValueOf(LocalToqueDuplo).vale(currentValueOf(LocalView), dp(onde.x), dp(onde.y), comeco.uptimeMillis)
        }
        // Até o dedo sair, para o botão não ver um toque pela metade.
        if (ignorando) toques.forEach { it.consume() }
        if (toques.none { it.pressed }) ignorando = false
    }

    override fun onCancelPointerInput() {
        ignorando = false
    }

    private fun dp(px: Float) = px / requireDensity().density
}
