import { BANCOS, CARTEIRA } from './bancos.js';
import { classificar } from './classificar.js';
import { VALOR, centavos } from './valor.js';

/** Dois avisos iguais do mesmo app com até esse intervalo são o mesmo aviso repetido. */
export const JANELA_DUPLICATA_MS = 10_000;

/**
 * O aviso da Carteira do Google e o do banco da mesma operação chegam com até esse intervalo, um antes
 * ou depois do outro. Nas capturas reais, o maior intervalo visto é de 16 s.
 */
export const JANELA_CARTEIRA_MS = 60_000;

/** A captura como a leitura das vizinhas a vê: o aviso, o instante, o status e a origem da duplicata. */
export interface Vizinha {
  id: string;
  pacote: string;
  titulo?: string;
  texto: string;
  canal?: string;
  postedAtMs: number;
  status: string;
  duplicadaDe?: string;
}

/** Se [a] veio antes de [b]: vence o instante menor e, no empate, o id menor. */
function antes(a: Vizinha, b: Vizinha): boolean {
  return a.postedAtMs < b.postedAtMs || (a.postedAtMs === b.postedAtMs && a.id < b.id);
}

/** A mais próxima de [ref] no tempo, e no empate a de id menor, ou `null` sem candidata. */
export function maisProxima(ref: Vizinha, candidatas: Vizinha[]): Vizinha | null {
  let melhor: Vizinha | null = null;
  for (const c of candidatas) {
    const d = Math.abs(c.postedAtMs - ref.postedAtMs);
    const dm = melhor ? Math.abs(melhor.postedAtMs - ref.postedAtMs) : Infinity;
    if (d < dm || (d === dm && melhor && c.id < melhor.id)) melhor = c;
  }
  return melhor;
}

/**
 * A captura de que [c] é repetição: a primeira do mesmo app, com o mesmo título e o mesmo texto, de até
 * [JANELA_DUPLICATA_MS] antes dela. As duas capturas chegam à mesma resposta, porque a anterior vence
 * pelo instante e, no empate, pelo id.
 */
export function repeticaoDe(c: Vizinha, vizinhas: Vizinha[]): Vizinha | null {
  const iguais = vizinhas.filter((v) =>
    v.id !== c.id && v.pacote === c.pacote && v.texto === c.texto && (v.titulo ?? '') === (c.titulo ?? '')
    && c.postedAtMs - v.postedAtMs <= JANELA_DUPLICATA_MS && antes(v, c));
  return iguais.reduce<Vizinha | null>((a, v) => (a && antes(a, v) ? a : v), null);
}

/** O valor do aviso da Carteira do Google, em centavos, ou `null` para outro app ou outro formato. */
function valorDaCarteira(c: Vizinha): number | null {
  if (c.pacote !== CARTEIRA) return null;
  const r = classificar(c);
  return r.status === 'carteira' ? r.valorCentavos : null;
}

/**
 * O valor do aviso de um app de banco, em centavos: o do aviso que o parser reconheceu ou, no aviso que
 * ele não entendeu, o primeiro valor em reais, para o banco sem parser também achar o par na Carteira.
 * `null` para a propaganda, o aviso sem dinheiro, o app que não é de banco e o estorno, que tem o valor da
 * compra e tomaria dela o aviso da Carteira.
 */
export function valorDoAviso(c: Vizinha): number | null {
  if (!BANCOS[c.pacote]) return null;
  const r = classificar(c);
  if (r.status === 'reconhecida') return r.aviso.tipo === 'estorno' ? null : r.aviso.valorCentavos;
  if (r.status !== 'naoEntendida') return null;
  const m = new RegExp(VALOR).exec(`${c.titulo ?? ''} ${c.texto}`);
  return m ? centavos(m[1], m[2]) : null;
}

/** Se o aviso de banco [idBanco] já tem a sua captura da Carteira, sem contar a [exceto]. */
function temCarteira(idBanco: string, vizinhas: Vizinha[], exceto?: string): boolean {
  return vizinhas.some((v) => v.id !== exceto && v.pacote === CARTEIRA && v.status === 'duplicada' && v.duplicadaDe === idBanco);
}

/**
 * O aviso do banco de que a captura da Carteira [carteira] é a repetição: o mais próximo dela, com até
 * [JANELA_CARTEIRA_MS] antes ou depois, com o mesmo valor, que não seja ele mesmo uma duplicada e que
 * ainda não tenha a sua captura da Carteira. O aviso do banco vale com qualquer outro status, mesmo
 * `nova`, porque o valor sai do texto dele.
 */
export function parDaCarteira(carteira: Vizinha, vizinhas: Vizinha[]): Vizinha | null {
  const valor = valorDaCarteira(carteira);
  if (valor === null) return null;
  return maisProxima(carteira, vizinhas.filter((b) =>
    b.id !== carteira.id && b.status !== 'duplicada'
    && Math.abs(b.postedAtMs - carteira.postedAtMs) <= JANELA_CARTEIRA_MS
    && valorDoAviso(b) === valor && !temCarteira(b.id, vizinhas, carteira.id)));
}

/**
 * A captura da Carteira que o aviso do banco [aviso] absorve, quando chega depois dela: a mais próxima,
 * com até [JANELA_CARTEIRA_MS] antes ou depois, com o mesmo valor, que ficou sem par (`naoEntendida`) ou
 * que ainda não foi lida (`nova`). A `nova` que repete outra captura da Carteira fica de fora: absorvê-la
 * deixaria sem par a primeira. `null` se o aviso já tem a sua captura da Carteira.
 */
export function carteiraSemPar(aviso: Vizinha, vizinhas: Vizinha[]): Vizinha | null {
  const valor = valorDoAviso(aviso);
  if (valor === null || temCarteira(aviso.id, vizinhas)) return null;
  return maisProxima(aviso, vizinhas.filter((w) =>
    w.id !== aviso.id && w.pacote === CARTEIRA
    && (w.status === 'naoEntendida' || (w.status === 'nova' && !repeticaoDe(w, vizinhas)))
    && Math.abs(w.postedAtMs - aviso.postedAtMs) <= JANELA_CARTEIRA_MS
    && valorDaCarteira(w) === valor));
}
