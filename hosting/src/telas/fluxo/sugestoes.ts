import type { Item } from '../../casa/gravacao.ts';
import type { Dia } from '../../regras/dias.ts';
import type { Fatura } from '../../regras/faturas.ts';
import type { FluxoDoMes } from '../../regras/fluxoDoMes.ts';
import { type Sugestao, sugerida } from '../../regras/sugestaoDeCategoria.ts';
import { marcaDoPush, type Nomes } from '../comum/opcoes.ts';
import { textoDoItem } from './textos.ts';

/**
 * Um lançamento ou uma compra, com o que a tela mostra dele: na compra parcelada, o valor é o da parcela.
 *
 * @property push o texto do banco, quando a [descricao] é o nome que o casal deu ao lugar.
 */
type NaTela = { item: Item; dia: Dia; descricao: string; push: string | null; valorCentavos: number };

/** Uma sugestão à vista: o que ainda não tem categoria, o id da sugerida e o nome dela. */
export type SugestaoNaTela = NaTela & { categoria: string; nome: string };

/** As sugestões das linhas do mês, pelo id do lançamento. */
export function sugestoesDoMes(fluxo: FluxoDoMes, sugestao: Sugestao, nomes: Nomes): ReadonlyMap<string, SugestaoNaTela> {
  const naTela = fluxo.linhas.flatMap(({ lancamento, valor }): NaTela[] => {
    if (lancamento === null) return [];
    const descricao = nomes.lugar(lancamento) ?? lancamento.descricao;
    const push = doBanco(lancamento, nomes);
    return [{ item: { parte: 'lancamentos', valor: lancamento }, dia: lancamento.data, descricao, push, valorCentavos: valor }];
  });
  return sugestoesPara(naTela, sugestao, nomes);
}

/** As sugestões das compras da [fatura], pelo id da compra. O crédito é de uma que está noutra, e a sugestão aparece lá. */
export function sugestoesDaFatura(fatura: Fatura, sugestao: Sugestao, nomes: Nomes): ReadonlyMap<string, SugestaoNaTela> {
  const naTela = fatura.itens
    .filter((i) => i.situacao !== 'credito')
    .map((i): NaTela => {
      const { compra, data, valorCentavos } = i;
      const push = doBanco(compra, nomes);
      return { item: { parte: 'compras', valor: compra }, dia: data, descricao: textoDoItem(i, nomes).nome, push, valorCentavos };
    });
  return sugestoesPara(naTela, sugestao, nomes);
}

const doBanco = (item: Item['valor'], nomes: Nomes) => (nomes.lugar(item) === null ? null : marcaDoPush(item, nomes));

/** O que já tem categoria, ou de que nada se sabe, fica de fora. */
function sugestoesPara(naTela: readonly NaTela[], sugestao: Sugestao, nomes: Nomes): ReadonlyMap<string, SugestaoNaTela> {
  const achadas = new Map<string, SugestaoNaTela>();
  for (const linha of naTela) {
    const categoria = sugerida(sugestao, linha.item);
    const nome = nomes.categoria(categoria);
    if (categoria !== null && nome !== null) achadas.set(linha.item.valor.id, { ...linha, categoria, nome });
  }
  return achadas;
}
