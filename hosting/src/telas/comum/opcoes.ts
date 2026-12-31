import { nomesDasContas } from '../../regras/cadastros.ts';
import type { Casa, Categoria, Conta } from '../../regras/modelos.ts';
import { type DoLugar, nomeDado, nomesPorLugar } from '../../regras/nomesDosLugares.ts';
import type { Opcao } from './campos.tsx';

/* As contas e as categorias da casa como os formulários as oferecem, e os nomes delas. */

export const DESCONHECIDO = '(não encontrado)';

/** A subcategoria vem com a categoria: "Transporte › Uber". */
export function nomesDasCategorias(categorias: readonly Categoria[]): Map<string, string> {
  const porId = new Map(categorias.map((c) => [c.id, c.nome]));
  return new Map(categorias.map((c) => [c.id, c.mae === null ? c.nome : `${porId.get(c.mae) ?? DESCONHECIDO} › ${c.nome}`]));
}

/**
 * O nome das contas, dos cartões e das categorias pelo id.
 *
 * @property lugar o nome que o casal deu ao lugar de um lançamento ou de uma compra do push, ou `null` quando vale a
 * descrição.
 */
export type Nomes = {
  conta: (id: string | null) => string;
  cartao: (id: string | null) => string | null;
  categoria: (id: string | null) => string | null;
  lugar: (item: DoLugar) => string | null;
};

export function nomesDe(casa: Pick<Casa, 'contas' | 'cartoes' | 'categorias' | 'nomesDosLugares'>): Nomes {
  const { contas, cartoes, categorias, nomesDosLugares } = casa;
  const porConta = nomesDasContas(contas);
  const porCartao = new Map(cartoes.map((c) => [c.id, c.nome]));
  const porCategoria = nomesDasCategorias(categorias);
  const porLugar = nomesPorLugar(nomesDosLugares);
  return {
    conta: (id) => (id === null ? 'Sem conta' : (porConta.get(id) ?? DESCONHECIDO)),
    cartao: (id) => (id === null ? null : (porCartao.get(id) ?? null)),
    categoria: (id) => (id === null ? null : (porCategoria.get(id) ?? null)),
    lugar: (item) => nomeDado(porLugar, item),
  };
}

/**
 * Como a linha diz que o [item] veio do push: com o texto do banco, quando ela mostra o nome que o casal deu ao lugar.
 * `null` no que não veio.
 */
export function marcaDoPush(item: DoLugar, nomes: Nomes): string | null {
  if (item.origem !== 'captura') return null;
  return nomes.lugar(item) === null ? 'push' : `push: ${item.descricao}`;
}

/** As contas ativas do fluxo de caixa, de qualquer tipo, mais a [atual] se foi arquivada ou saiu do fluxo. */
export function opcoesDeConta(contas: readonly Conta[], atual: string | null): Opcao[] {
  const nomes = nomesDasContas(contas);
  return contas
    .filter((c) => c.id === atual || (c.fluxoDeCaixa && !c.arquivada))
    .map((c) => ({ id: c.id, nome: nomes.get(c.id) ?? c.nome }));
}

/** As contas ativas da casa, que são as pontas de uma transferência, mais a [atual] se foi arquivada. */
export function opcoesDeTransferencia(contas: readonly Conta[], atual: string | null): Opcao[] {
  const nomes = nomesDasContas(contas);
  return contas
    .filter((c) => c.id === atual || !c.arquivada)
    .map(({ id, fluxoDeCaixa }) => ({ id, nome: fluxoDeCaixa ? `${nomes.get(id)}` : `${nomes.get(id)} (fora do fluxo)` }));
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
