import type { Casa, Categoria, Compra, Lancamento } from './modelos.ts';

/** O id da categoria sugerida em cada lugar. Quem pergunta por ela é a [sugerida]. */
export type Sugestao = ReadonlyMap<string, string>;

/**
 * Quantos usos de um lugar contam, do mais recente para trás. Com o histórico inteiro, a subcategoria criada
 * depois nunca seria sugerida num lugar com uso antigo.
 */
const ULTIMOS = 5;

/** O lançamento ou a compra a que se sugere uma categoria. */
type ASugerir =
  | { parte: 'lancamentos'; valor: Pick<Lancamento, 'descricao' | 'natureza' | 'categoria' | 'recorrencia' | 'status'> }
  | { parte: 'compras'; valor: Pick<Compra, 'descricao' | 'categoria'> };

/** Um uso de um lugar, com a categoria que o casal deu a ele. */
type Uso = { chave: string; data: string; id: string; categoria: Categoria };

/**
 * A categoria que o histórico da casa sustenta em cada lugar, aprendida do que o casal já escolheu nele. Ela é
 * só sugerida: nada é gravado sem o toque do casal, e por isso se aprende só com o que ele confirmou.
 *
 * - Com os [ULTIMOS] usos na mesma categoria ou subcategoria, ela.
 * - Com eles em níveis ou subcategorias diferentes da mesma categoria, só a categoria.
 * - Com eles em categorias diferentes, nada.
 *
 * O lugar é a descrição, sem o que os bancos acrescentam ([lugarDe]). O dinheiro que entra e o que sai aprendem
 * separados. A compra no cartão e a despesa na conta aprendem juntas, porque o mesmo lugar aparece nas duas. O texto
 * do banco e o nome que o casal deu são o mesmo lugar, e dois lugares com o mesmo nome também. A subcategoria
 * arquivada dá lugar à categoria dela, e a categoria arquivada não é sugerida.
 */
export function sugestaoDe(casa: Pick<Casa, 'lancamentos' | 'compras' | 'categorias' | 'nomesDosLugares'>): Sugestao {
  const { lancamentos, compras, categorias, nomesDosLugares } = casa;
  const porId = new Map(categorias.map((c) => [c.id, c]));
  const nomeado = lugarNomeado(nomesDosLugares);
  const uso = (chave: string, { data, id, categoria }: Lancamento | Compra): Uso[] => {
    const usada = porId.get(categoria ?? '');
    return usada === undefined ? [] : [{ chave, data, id, categoria: usada }];
  };
  const usos = [
    ...lancamentos.filter(temSugestao).flatMap((l) => uso(chaveDe(nomeado(l.descricao), l.natureza === 'receita'), l)),
    ...compras.flatMap((c) => uso(chaveDe(nomeado(c.descricao), false), c)),
  ];
  const porLugar = new Map<string, Categoria[]>();
  for (const { chave, categoria } of usos.sort(recentesPrimeiro)) {
    const usadas = porLugar.get(chave) ?? [];
    if (usadas.length < ULTIMOS) porLugar.set(chave, [...usadas, categoria]);
  }
  const sugestao = new Map<string, string>();
  for (const [chave, usadas] of porLugar) {
    const comum = nivelComum(usadas, porId);
    if (comum !== null) sugestao.set(chave, comum.id);
  }
  // Quem pergunta tem só o texto do banco: a chave dele responde pelo nome.
  const comOBanco = new Map(sugestao);
  for (const { lugar, nome } of nomesDosLugares) {
    for (const entrada of [true, false]) {
      const doNome = sugestao.get(chaveDe(lugarDe(nome), entrada));
      if (doNome === undefined) comOBanco.delete(chaveDe(lugar, entrada));
      else comOBanco.set(chaveDe(lugar, entrada), doNome);
    }
  }
  return comOBanco;
}

/** O lugar de uma descrição, já pelo nome que o casal deu a ele em [nomes]: o texto do banco e o nome dão o mesmo. */
export function lugarNomeado(nomes: Casa['nomesDosLugares']): (descricao: string) => string {
  const porLugar = new Map(nomes.map(({ lugar, nome }) => [lugar, lugarDe(nome)]));
  return (descricao) => {
    const lugar = lugarDe(descricao);
    return porLugar.get(lugar) ?? lugar;
  };
}

/**
 * O id da categoria sugerida para o lançamento ou a compra, ou `null` se já tem uma ou se não há o que sugerir. A
 * transferência e a fatura não são gasto nem ganho e ficam sem sugestão. O previsto que uma recorrência gerou
 * também: a categoria dele se muda nela.
 */
export function sugerida(sugestao: Sugestao, item: ASugerir): string | null {
  if (item.valor.categoria !== null) return null;
  if (item.parte === 'compras') return sugestao.get(chaveDe(lugarDe(item.valor.descricao), false)) ?? null;
  const { descricao, natureza, recorrencia, status } = item.valor;
  if (!temSugestao({ natureza }) || (recorrencia !== null && status === 'previsto')) return null;
  return sugestao.get(chaveDe(lugarDe(descricao), natureza === 'receita')) ?? null;
}

/** O mais recente antes. O id desempata os do mesmo dia, para a ordem não mudar de uma leitura para a outra. */
export function recentesPrimeiro(a: { data: string; id: string }, b: { data: string; id: string }): number {
  if (a.data !== b.data) return a.data > b.data ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const temSugestao = ({ natureza }: Pick<Lancamento, 'natureza'>) => natureza === 'receita' || natureza === 'despesa';

const chaveDe = (lugar: string, entrada: boolean) => (entrada ? '+' : '-') + lugar;

/** A categoria ativa mais funda em que cabem todas as [usadas], ou `null` se elas não têm uma em comum. */
function nivelComum(usadas: readonly Categoria[], porId: ReadonlyMap<string, Categoria>): Categoria | null {
  const unica = (ids: string[]) => (new Set(ids).size === 1 ? porId.get(ids[0]) : undefined);
  const comum = unica(usadas.map((c) => c.id)) ?? unica(usadas.map((c) => c.mae ?? c.id));
  if (comum === undefined) return null;
  if (!comum.arquivada) return comum;
  const mae = comum.mae === null ? undefined : porId.get(comum.mae);
  return mae === undefined || mae.arquivada ? null : mae;
}

/**
 * O lugar da [descricao], para comparar uma com a outra: em maiúsculas, sem acento, com um espaço só entre as
 * palavras e sem o que os bancos põem em volta do nome. Só entram os formatos vistos em capturas reais:
 * - o intermediário no começo, "DL*" ou "MP*";
 * - o "* PENDING" no fim;
 * - o código da cobrança no fim, uma palavra de 5 ou 6 caracteres que mistura letra e número;
 * - a palavra repetida em seguida.
 *
 * O número da filial fica, porque é só de algarismos: duas filiais são lugares diferentes.
 */
export function lugarDe(descricao: string): string {
  return semEnfeite(comparavel(descricao));
}

/** O nome do lugar para mostrar: como o [lugarDe], com os acentos e as maiúsculas da [descricao]. */
export function nomeDoLugar(descricao: string): string {
  return semEnfeite(descricao.trim().replace(/\s+/g, ' '));
}

/** O [texto] para comparar com outro: em maiúsculas, sem acento e com um espaço só entre as palavras. */
export function comparavel(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}+/gu, '').toUpperCase().trim().replace(/\s+/g, ' ');
}

const INTERMEDIARIO = /^(DL|MP) ?\* ?/i;
const PENDENTE = / ?\* ?PENDING$/i;
const CODIGO = / (?=[A-Z]*[0-9])(?=[0-9]*[A-Z])[A-Z0-9]{5,6}$/i;

function semEnfeite(texto: string): string {
  // O nome que é só o enfeite fica como veio.
  const nome = [INTERMEDIARIO, PENDENTE, CODIGO].reduce((resto, enfeite) => resto.replace(enfeite, '') || resto, texto);
  const palavras = nome.split(' ');
  return palavras.filter((palavra, i) => i === 0 || comparavel(palavra) !== comparavel(palavras[i - 1])).join(' ');
}
