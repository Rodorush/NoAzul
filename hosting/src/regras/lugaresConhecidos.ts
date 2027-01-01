import { type Dia, maisDias } from './dias.ts';
import type { Casa, Lancamento } from './modelos.ts';
import { nomesPorLugar } from './nomesDosLugares.ts';
import { contasDoFluxo, mexeNoFluxo } from './saldoProjetado.ts';
import { comparavel, lugarDe, lugarNomeado, nomeDoLugar, recentesPrimeiro, type Sugestao, sugerida } from './sugestaoDeCategoria.ts';
import { deEPara } from './transferencia.ts';

/**
 * Um lugar que a casa já usou e a forma como o dinheiro andou nele. O valor fica de fora: ele muda de um uso
 * para o outro, e quem o digita é o casal.
 *
 * @property nome o que o casal deu ao lugar ou, sem ele, a descrição do uso mais recente, sem o que os bancos põem em
 * volta.
 * @property natureza a do lançamento, ou `null` na compra no cartão.
 * @property conta a conta ou, na transferência, a de onde o dinheiro sai. `null` na compra, no lançamento sem
 * conta e no da conta que não se escolhe mais.
 * @property para a conta onde o dinheiro entra, só na transferência.
 * @property cartao só na compra. `null` se ele foi arquivado.
 * @property final o do [cartao], só quando ele tem mais de um: o único entra sozinho. `null` também no que saiu do cadastro.
 * @property categoria a sugerida para o lugar, ou `null`.
 */
export type LugarConhecido = {
  nome: string;
  natureza: Lancamento['natureza'] | null;
  conta: string | null;
  para: string | null;
  cartao: string | null;
  final: string | null;
  categoria: string | null;
};

const MINIMO_DE_LETRAS = 2;
const MAXIMO = 4;

/** O lançamento sem categoria conta por estes dias. O com categoria e a compra contam de qualquer data. */
const JANELA_DIAS = 90;

/**
 * Os lugares que a [casa] já usou, do usado há menos tempo ao usado há mais, para completar a descrição do
 * lançamento novo. O mesmo lugar tem uma entrada por forma: a padaria no débito de uma conta e no crédito de um
 * cartão são duas, e a dos dois finais do mesmo cartão, também. A forma sem conta nem cartão só aparece quando o lugar não
 * tem outra com o mesmo tipo, e a sem final, quando não tem outra com o mesmo cartão.
 *
 * A fatura do cartão e o que nasceu de uma recorrência ficam de fora, porque já nascem sozinhos. A receita e a
 * despesa de uma conta fora do fluxo de caixa também, porque não se lança à mão nela. A conta e o cartão arquivados
 * não se escolhem mais, e o lugar aparece sem eles.
 */
export function lugaresConhecidos(casa: Casa, hoje: Dia, sugestao: Sugestao): LugarConhecido[] {
  const ativas = new Set(casa.contas.filter((c) => !c.arquivada).map((c) => c.id));
  const caixa = contasDoFluxo(casa.contas);
  const doFluxo = new Set(casa.contas.filter((c) => !c.arquivada && c.fluxoDeCaixa).map((c) => c.id));
  const cartoes = new Map(casa.cartoes.filter((c) => !c.arquivada).map((c) => [c.id, c]));
  const se = (ids: ReadonlySet<string>, id: string | null) => (id !== null && ids.has(id) ? id : null);
  const desde = maisDias(hoje, -JANELA_DIAS);
  const dados = nomesPorLugar(casa.nomesDosLugares);
  const nomeDe = (descricao: string) => dados.get(lugarDe(descricao)) ?? nomeDoLugar(descricao);
  const chaveDe = lugarNomeado(casa.nomesDosLugares);
  const usoDe = ({ descricao, data, id }: { descricao: string; data: Dia; id: string }, lugar: LugarConhecido): Uso => ({
    chave: chaveDe(descricao),
    data,
    id,
    lugar,
  });

  const dosLancamentos = casa.lancamentos
    .filter((l) => l.natureza !== 'fatura' && l.recorrencia === null && (l.categoria !== null || l.data > desde))
    .filter((l) => l.natureza === 'transferencia' || mexeNoFluxo(l, caixa))
    .map((l) => {
      const lugar = { ...SEM_FORMA, nome: nomeDe(l.descricao), natureza: l.natureza };
      if (l.natureza !== 'transferencia') {
        const categoria = sugerida(sugestao, { parte: 'lancamentos', valor: { ...l, categoria: null } });
        return usoDe(l, { ...lugar, conta: se(doFluxo, l.conta), categoria });
      }
      const { de, para } = deEPara(l);
      const vale = se(ativas, de) && se(ativas, para) && (se(doFluxo, de) || se(doFluxo, para));
      return usoDe(l, vale ? { ...lugar, conta: de, para } : lugar);
    });
  const dasCompras = casa.compras.map((c) => {
    const categoria = sugerida(sugestao, { parte: 'compras', valor: { ...c, categoria: null } });
    const finais = cartoes.get(c.cartao)?.finais ?? [];
    const final = finais.length > 1 && finais.includes(c.final ?? '') ? c.final : null;
    return usoDe(c, { ...SEM_FORMA, nome: nomeDe(c.descricao), cartao: cartoes.has(c.cartao) ? c.cartao : null, final, categoria });
  });

  const usos = [...dosLancamentos, ...dasCompras].sort(recentesPrimeiro);
  const nomes = new Map<string, string>();
  for (const { chave, lugar } of usos) if (!nomes.has(chave)) nomes.set(chave, lugar.nome);
  const doTipo = ({ chave, lugar }: Uso) => `${lugar.natureza} ${chave}`;
  const comForma = new Set(usos.filter(temForma).map(doTipo));
  const doCartao = ({ chave, lugar }: Uso) => `${lugar.cartao} ${chave}`;
  const comFinal = new Set(usos.filter(({ lugar }) => lugar.final !== null).map(doCartao));
  const unicos = new Map<string, LugarConhecido>();
  for (const uso of usos) {
    if (!temForma(uso) && comForma.has(doTipo(uso))) continue;
    if (uso.lugar.final === null && comFinal.has(doCartao(uso))) continue;
    const lugar = { ...uso.lugar, nome: nomes.get(uso.chave) ?? uso.lugar.nome };
    const { nome, natureza, conta, para, cartao, final, categoria } = lugar;
    const chave = JSON.stringify([nome, natureza, conta, para, cartao, final, categoria]);
    if (!unicos.has(chave)) unicos.set(chave, lugar);
  }
  return [...unicos.values()];
}

/**
 * Até [MAXIMO] dos [lugares] cujo nome contém o [digitado], sem diferença de acento nem de maiúscula: primeiro os
 * que começam com ele e, entre eles, o mais recente. Vale o meio da palavra, porque os bancos colam os nomes. Com
 * menos de [MINIMO_DE_LETRAS], nenhum.
 */
export function lugaresPara(lugares: readonly LugarConhecido[], digitado: string): LugarConhecido[] {
  const busca = comparavel(digitado);
  if (busca.length < MINIMO_DE_LETRAS) return [];
  const achados = lugares.map((lugar) => ({ lugar, onde: comparavel(lugar.nome).indexOf(busca) })).filter((a) => a.onde >= 0);
  return [...achados.filter((a) => a.onde === 0), ...achados.filter((a) => a.onde > 0)].slice(0, MAXIMO).map((a) => a.lugar);
}

/** Um uso de um lugar, com a [chave] que junta os nomes que os bancos dão a ele. */
type Uso = { chave: string; data: Dia; id: string; lugar: LugarConhecido };

const SEM_FORMA: LugarConhecido = { nome: '', natureza: null, conta: null, para: null, cartao: null, final: null, categoria: null };

const temForma = ({ lugar }: Uso) => lugar.conta !== null || lugar.cartao !== null;

/** Os campos do lançamento novo que o toque num lugar preenche, pelo id. O sem escolha é `''`. */
export type CamposDoLugar = { conta: string; de: string; para: string; cartao: string; final: string; categoria: string };

/** Antes do primeiro toque. */
export const SEM_LUGAR: CamposDoLugar = { conta: '', de: '', para: '', cartao: '', final: '', categoria: '' };

/** Os campos que a linha do lugar mostra. */
export function camposDoLugar({ natureza, conta, para, cartao, final, categoria }: LugarConhecido): CamposDoLugar {
  const transferencia = natureza === 'transferencia';
  return {
    conta: transferencia ? '' : (conta ?? ''),
    de: transferencia ? (conta ?? '') : '',
    para: para ?? '',
    cartao: cartao ?? '',
    final: final ?? '',
    categoria: categoria ?? '',
  };
}

/**
 * Os [campos] depois do toque no [lugar]. O que a linha dele mostra entra. No que ela não mostra, a escolha do
 * casal fica, e só o que veio do [anterior] volta a como o formulário abriu, para a categoria de um lugar não
 * sobrar em outro. O final é do cartão escolhido, e sai quando ele troca.
 *
 * @param anterior o que a linha do último lugar tocado mostrava, ou [SEM_LUGAR].
 * @param contaInicial a conta do formulário ao abrir, ou `''`. Os outros abrem vazios.
 */
export function comOLugar(campos: CamposDoLugar, lugar: LugarConhecido, anterior: CamposDoLugar, contaInicial: string): CamposDoLugar {
  const linha = camposDoLugar(lugar);
  const campo = (nome: keyof CamposDoLugar, aoAbrir = '') =>
    linha[nome] || (campos[nome] === anterior[nome] && campos[nome] !== '' ? aoAbrir : campos[nome]);
  const conta = campo('conta', contaInicial);
  const de = campo('de');
  const cartao = campo('cartao');
  return {
    conta,
    // Como na escolha do tipo à mão: a transferência sem origem parte da conta do formulário.
    de: lugar.natureza === 'transferencia' ? de || conta : de,
    para: campo('para'),
    cartao,
    final: linha.final || (cartao === campos.cartao ? campo('final') : ''),
    categoria: campo('categoria'),
  };
}
