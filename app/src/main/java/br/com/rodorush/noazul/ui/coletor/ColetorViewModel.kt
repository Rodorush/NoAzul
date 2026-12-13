package br.com.rodorush.noazul.ui.coletor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.rodorush.noazul.auth.AuthRepository
import br.com.rodorush.noazul.captura.PermissoesColetor
import br.com.rodorush.noazul.casa.CasaRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class EstadoCasa { VERIFICANDO, ENCONTRADA, NAO_ENCONTRADA }

data class EstadoColetor(
    val acessoNotificacoes: Boolean = false,
    val bateriaSemRestricao: Boolean = false,
    val casa: EstadoCasa = EstadoCasa.VERIFICANDO,
)

/** O que falta liberar para o coletor gravar. A tela chama [atualizar] a cada volta a ela. */
class ColetorViewModel(
    private val permissoes: PermissoesColetor,
    private val auth: AuthRepository,
    private val casas: CasaRepository,
) : ViewModel() {

    private val _estado = MutableStateFlow(EstadoColetor())
    val estado: StateFlow<EstadoColetor> = _estado.asStateFlow()

    /** Relê as permissões, que o usuário muda fora do app, e procura a casa de novo se faltar. */
    fun atualizar() {
        _estado.update {
            it.copy(
                acessoNotificacoes = permissoes.acessoNotificacoes(),
                bateriaSemRestricao = permissoes.bateriaSemRestricao(),
            )
        }
        if (_estado.value.casa == EstadoCasa.ENCONTRADA) return
        val uid = auth.usuario.value?.uid
        if (uid == null) {
            _estado.update { it.copy(casa = EstadoCasa.NAO_ENCONTRADA) }
            return
        }
        viewModelScope.launch {
            val casa = if (casas.casaDe(uid) != null) EstadoCasa.ENCONTRADA else EstadoCasa.NAO_ENCONTRADA
            _estado.update { it.copy(casa = casa) }
        }
    }
}
