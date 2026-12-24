package br.com.rodorush.noazul.ui.cadastros

import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Pessoa

/**
 * O que a linha da pessoa mostra: quantas contas e cartões ativos ela tem como titular e se já
 * entrou no app, isto é, se o uid dela está ligado.
 */
internal data class ResumoPessoa(val contas: Int, val cartoes: Int, val entrouNoApp: Boolean)

internal fun resumoDa(pessoa: Pessoa, cadastros: Cadastros) = ResumoPessoa(
    contas = cadastros.contas.count { it.titular == pessoa.id && !it.arquivada },
    cartoes = cadastros.cartoes.count { it.titular == pessoa.id && !it.arquivada },
    entrouNoApp = pessoa.uid != null,
)
