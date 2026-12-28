import type { Item } from '../../casa/gravacao.ts';
import { type Sugestao, sugerida } from '../../regras/sugestaoDeCategoria.ts';
import type { Nomes } from '../comum/opcoes.ts';

/** Uma sugestão à vista: o que ainda não tem categoria, o id da sugerida e o nome dela. */
export type SugestaoNaTela = { item: Item; categoria: string; nome: string };

/** As sugestões dos [itens], pelo id de cada um. O que já tem categoria, ou de que nada se sabe, fica de fora. */
export function sugestoesPara(itens: readonly Item[], sugestao: Sugestao, nomes: Nomes): ReadonlyMap<string, SugestaoNaTela> {
  const achadas = new Map<string, SugestaoNaTela>();
  for (const item of itens) {
    const categoria = sugerida(sugestao, item);
    const nome = nomes.categoria(categoria);
    if (categoria !== null && nome !== null) achadas.set(item.valor.id, { item, categoria, nome });
  }
  return achadas;
}
