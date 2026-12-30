package br.com.rodorush.noazul.ui.comum

import java.time.LocalDate
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.stateIn

/** De quanto em quanto tempo a tela aberta confere se o dia virou, como a página (`hosting/src/casa/useHoje.ts`). */
internal const val INTERVALO_DO_DIA_MS = 30_000L

/**
 * O dia de [hoje], que vira sozinho na tela que fica aberta de um dia para o outro. Só confere enquanto alguém o ouve.
 *
 * @param paradaMs quanto ele ainda confere depois que a tela sai da frente, o mesmo que as listas dela.
 */
internal fun CoroutineScope.diaDeHoje(paradaMs: Long, hoje: () -> LocalDate): StateFlow<LocalDate> =
    flow {
        while (true) {
            emit(hoje())
            delay(INTERVALO_DO_DIA_MS)
        }
    }.stateIn(this, SharingStarted.WhileSubscribed(paradaMs), hoje())
