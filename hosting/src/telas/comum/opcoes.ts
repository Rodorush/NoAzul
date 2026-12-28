import type { Categoria, Conta } from '../../regras/modelos.ts';
import type { Opcao } from './campos.tsx';

/* As contas e as categorias da casa como os formulários as oferecem, e os nomes delas. */

export const DESCONHECIDO = '(não encontrado)';

/** A subcategoria vem com a categoria: "Transporte › Uber". */
export function nomesDasCategorias(categorias: readonly Categoria[]): Map<string, string> {
  const porId = new Map(categorias.map((c) => [c.id, c.nome]));
  return new Map(categorias.map((c) => [c.id, c.mae === null ? c.nome : `${porId.get(c.mae) ?? DESCONHECIDO} › ${c.nome}`]));
}

/** As contas ativas do fluxo de caixa, de qualquer tipo, mais a [atual] se foi arquivada ou saiu do fluxo. */
export function opcoesDeConta(contas: readonly Conta[], atual: string | null): Opcao[] {
  return contas.filter((c) => c.id === atual || (c.fluxoDeCaixa && !c.arquivada));
}

/** Cada categoria ativa seguida das subcategorias ativas dela, mais a [atual] se foi arquivada. */
export function opcoesDeCategoria(categorias: readonly Categoria[], atual: string | null): Opcao[] {
  const nomes = nomesDasCategorias(categorias);
  const ids = new Set(categorias.map((c) => c.id));
  const naOrdem = [
    ...categorias.filter((c) => c.mae === null).flatMap((mae) => [mae, ...categorias.filter((c) => c.mae === mae.id)]),
    ...categorias.filter((c) => c.mae !== null && !ids.has(c.mae)),
  ];
  return naOrdem.filter((c) => !c.arquivada || c.id === atual).map((c) => ({ id: c.id, nome: nomes.get(c.id) ?? c.nome }));
}
