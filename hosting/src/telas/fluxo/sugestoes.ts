import type { Item } from '../../casa/gravacao.ts';
import type { Dia } from '../../regras/dias.ts';
import type { Fatura } from '../../regras/faturas.ts';
import type { FluxoDoMes } from '../../regras/fluxoDoMes.ts';
import type { Lancamento } from '../../regras/modelos.ts';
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

/** Uma receita sem categoria, com a conta em que entrou e a sugestão para ela, ou `null` se não há. */
export type ReceitaNaTela = NaTela & { lancamento: Lancamento; conta: string; sugestao: SugestaoNaTela | null };

/** As sugestões das linhas do mês, pelo id do lançamento. */
export function sugestoesDoMes(fluxo: FluxoDoMes, sugestao: Sugestao, nomes: Nomes): ReadonlyMap<string, SugestaoNaTela> {
  const naTela = fluxo.linhas.flatMap(({ lancamento, valor }) => (lancamento === null ? [] : doLancamento(lancamento, valor, nomes)));
  return sugestoesPara(naTela, sugestao, nomes);
}

/** As [receitas] sem categoria da caixa de entrada, na ordem em que vêm. */
export function receitasNaTela(receitas: readonly Lancamento[], sugestao: Sugestao, nomes: Nomes): ReceitaNaTela[] {
  const naTela = receitas.map((l) => ({ ...doLancamento(l, l.valorCentavos, nomes), lancamento: l, conta: nomes.conta(l.conta) }));
  const sugestoes = sugestoesPara(naTela, sugestao, nomes);
  return naTela.map((receita) => ({ ...receita, sugestao: sugestoes.get(receita.lancamento.id) ?? null }));
}

/** As sugestões das compras da [fatura], pelo id da compra. O crédito é de uma que está noutra, e a sugestão aparece lá. */
export function sugestoesDaFatura(fatura: Fatura, sugestao: Sugestao, nomes: Nomes): ReadonlyMap<string, SugestaoNaTela> {
  const naTela = [...fatura.itens, ...fatura.previstas]
    .filter((i) => i.situacao !== 'credito')
    .map((i): NaTela => {
      const { compra, data, valorCentavos } = i;
      const push = doBanco(compra, nomes);
      return { item: { parte: 'compras', valor: compra }, dia: data, descricao: textoDoItem(i, nomes).nome, push, valorCentavos };
    });
  return sugestoesPara(naTela, sugestao, nomes);
}

function doLancamento(lancamento: Lancamento, valorCentavos: number, nomes: Nomes): NaTela {
  const descricao = nomes.lugar(lancamento) ?? lancamento.descricao;
  const push = doBanco(lancamento, nomes);
  return { item: { parte: 'lancamentos', valor: lancamento }, dia: lancamento.data, descricao, push, valorCentavos };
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
