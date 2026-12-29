package br.com.rodorush.noazul.cadastro

/** No que deu cadastrar uma categoria pelo formulário de um lançamento. */
sealed interface NovaCategoria {
    /** A categoria foi gravada com o [id], que o lançamento já pode levar. */
    data class Gravada(val id: String) : NovaCategoria

    /** Nada foi gravado, pelo [erro]. */
    data class Recusada(val erro: ErroCadastro) : NovaCategoria
}

/**
 * Valida e grava a [categoria] na casa [hid], com o nome sem espaço nas pontas. As telas que abrem o formulário do
 * lançamento cadastram por aqui a categoria que falta nele.
 *
 * @param base os cadastros da casa, de onde sai a mãe da subcategoria.
 * @param aoFalhar chamado se o servidor recusar a gravação, que chega depois.
 */
fun CadastroRepository.cadastrarCategoria(hid: String, categoria: Categoria, base: Cadastros, aoFalhar: () -> Unit): NovaCategoria {
    val limpa = categoria.copy(nome = categoria.nome.trim())
    ValidacaoCadastro.validar(limpa, base)?.let { return NovaCategoria.Recusada(it) }
    return NovaCategoria.Gravada(salvar(hid, limpa, aoFalhar))
}
