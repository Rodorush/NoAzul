import { BANCOS, CARTEIRA } from './bancos.js';
import { classificar } from './classificar.js';
import { VALOR, centavos } from './valor.js';

/** Dois avisos iguais do mesmo app com até esse intervalo são o mesmo aviso repetido. */
export const JANELA_DUPLICATA_MS = 10_000;

/** Quanto o aviso da Carteira do Google pode vir antes do aviso do banco da mesma operação. */
export const CARTEIRA_ANTES_MS = 60_000;

/**
 * O mesmo adianto quando a Carteira cita o cartão do banco que avisou. Além de [CARTEIRA_ANTES_MS], é só o
 * cartão que separa a compra que o banco demorou a avisar da tentativa que não seguiu e foi paga em outro banco
 * logo depois. Nas capturas reais, o maior adianto visto é de 73 s.
 */
export const CARTEIRA_ANTES_NO_MESMO_BANCO_MS = 5 * 60_000;

/**
 * Quanto o aviso da Carteira do Google pode vir depois do aviso do banco da mesma operação. O celular às
 * vezes a mostra com atraso: nas capturas reais, o maior é de 17 min.
 */
export const CARTEIRA_DEPOIS_MS = 30 * 60_000;

/**
 * Até quanto depois a Carteira do Google reposta o aviso de uma compra, o que ela faz quando se paga de novo por
 * aproximação. Nas capturas reais, o maior intervalo é de 42 min.
 */
export const CARTEIRA_REPOSTA_MS = 2 * 60 * 60_000;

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
  /** O documento que ela lançou, marcou ou pagou, como `transactions/{id}`. */
  lancamento?: string;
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

/** Os avisos de pagamento, os únicos que a Carteira do Google repete: a compra e o Pix enviado. */
const PAGAMENTOS = ['credito', 'debito', 'saida'];

/**
 * O valor do aviso de pagamento de um app de banco, em centavos: o do aviso que o parser reconheceu ou, no
 * aviso que ele não entendeu, o primeiro valor em reais, para o banco sem parser também achar o par na
 * Carteira. `null` para a propaganda, o aviso sem dinheiro, o app que não é de banco e o que não é
 * pagamento (a entrada, o saque e o estorno), que tomaria de uma compra de mesmo valor o aviso da Carteira.
 */
export function valorDoAviso(c: Vizinha): number | null {
  if (!BANCOS[c.pacote]) return null;
  const r = classificar(c);
  if (r.status === 'reconhecida') return PAGAMENTOS.includes(r.aviso.tipo) ? r.aviso.valorCentavos : null;
  if (r.status !== 'naoEntendida') return null;
  const m = new RegExp(VALOR).exec(`${c.titulo ?? ''} ${c.texto}`);
  return m ? centavos(m[1], m[2]) : null;
}

/** O id do banco cujo cartão a captura da Carteira [carteira] cita, ou `null` se ela não cita um cartão conhecido. */
function bancoCitado(carteira: Vizinha): string | null {
  return Object.values(BANCOS).find((b) => b.naCarteira?.test(carteira.texto))?.banco ?? null;
}

/** Se a captura da Carteira [carteira] cita o cartão do banco que avisou em [aviso]. */
function citaOBanco(carteira: Vizinha, aviso: Vizinha): boolean {
  const citado = bancoCitado(carteira);
  return citado !== null && citado === BANCOS[aviso.pacote]?.banco;
}

/**
 * Se a captura da Carteira [carteira] pode ser da mesma operação do aviso do banco [aviso]: veio perto o bastante dele e
 * não cita o cartão de outro banco. A que não cita um cartão conhecido serve ao aviso de qualquer um.
 */
function naJanela(carteira: Vizinha, aviso: Vizinha): boolean {
  const doBanco = citaOBanco(carteira, aviso);
  if (!doBanco && bancoCitado(carteira) !== null) return false;
  const atraso = carteira.postedAtMs - aviso.postedAtMs;
  const adianto = doBanco ? CARTEIRA_ANTES_NO_MESMO_BANCO_MS : CARTEIRA_ANTES_MS;
  return atraso >= -adianto && atraso <= CARTEIRA_DEPOIS_MS;
}

/** Se o aviso de banco [idBanco] já tem a sua captura da Carteira, sem contar a [exceto]. */
function temCarteira(idBanco: string, vizinhas: Vizinha[], exceto?: string): boolean {
  return vizinhas.some((v) => v.id !== exceto && v.pacote === CARTEIRA && v.status === 'duplicada' && v.duplicadaDe === idBanco);
}

/**
 * Se o aviso do banco [b] conta uma operação que nenhum outro aviso do mesmo app já conta. A repetição do
 * mesmo app não conta, mas a duplicada do aviso de outro banco conta: no Pix entre contas da casa, o Pix
 * enviado pode ficar como duplicado da entrada, que a Carteira não repete.
 */
export function contaOperacao(b: Vizinha, vizinhas: Vizinha[]): boolean {
  return b.status !== 'duplicada' || vizinhas.some((o) => o.id === b.duplicadaDe && o.pacote !== b.pacote);
}

/**
 * O aviso do banco de que a captura da Carteira [carteira] é a repetição: o mais próximo dela na janela
 * (`naJanela`), com o mesmo valor, que não seja repetição de outro (`contaOperacao`) e que ainda não tenha
 * a sua captura da Carteira. O aviso do banco vale com qualquer outro status, mesmo `nova`, porque o valor sai
 * do texto dele.
 */
export function parDaCarteira(carteira: Vizinha, vizinhas: Vizinha[]): Vizinha | null {
  const valor = valorDaCarteira(carteira);
  if (valor === null) return null;
  return maisProxima(carteira, vizinhas.filter((b) =>
    b.id !== carteira.id && contaOperacao(b, vizinhas)
    && naJanela(carteira, b)
    && valorDoAviso(b) === valor && !temCarteira(b.id, vizinhas, carteira.id)));
}

/**
 * Se a captura da Carteira [carteira] ficou como reposta de outra dela (`repostaDaCarteira`), sem o aviso do banco. A
 * outra pode estar longe demais para ser vizinha. O aviso do banco, não: a leitura das vizinhas sempre o alcança.
 */
function ficouReposta(carteira: Vizinha, vizinhas: Vizinha[]): boolean {
  return carteira.status === 'duplicada' && !repeticaoDe(carteira, vizinhas)
    && !vizinhas.some((v) => v.id === carteira.duplicadaDe && v.pacote !== CARTEIRA);
}

/**
 * A captura da Carteira que o aviso do banco [aviso] absorve, quando é lido depois dela: a mais próxima na
 * janela (`naJanela`), com o mesmo valor, que ficou sem par (`naoEntendida`) ou que ainda não foi lida
 * (`nova`). A `nova` que repete outra captura da Carteira fica de fora: absorvê-la deixaria sem par a
 * primeira. Sem nenhuma, vale a que ficou como reposta e cita o cartão deste banco: na segunda de duas compras iguais,
 * a Carteira pode vir antes do banco, e o aviso dele, livre, tomaria a de outra compra. A reposta de outro cartão
 * repete outra compra, e a Carteira desta ainda vai chegar. `null` se o aviso já tem a sua captura da Carteira.
 */
export function carteiraSemPar(aviso: Vizinha, vizinhas: Vizinha[]): Vizinha | null {
  const valor = valorDoAviso(aviso);
  if (valor === null || temCarteira(aviso.id, vizinhas)) return null;
  const perto = vizinhas.filter((w) =>
    w.id !== aviso.id && w.pacote === CARTEIRA && naJanela(w, aviso) && valorDaCarteira(w) === valor);
  return maisProxima(aviso, perto.filter((w) => w.status === 'naoEntendida' || (w.status === 'nova' && !repeticaoDe(w, vizinhas))))
    ?? maisProxima(aviso, perto.filter((w) => citaOBanco(w, aviso) && ficouReposta(w, vizinhas)));
}

/**
 * O aviso da Carteira do Google que a captura [carteira] reposta: o mais próximo dela em até [CARTEIRA_REPOSTA_MS], com
 * o mesmo texto, que diz o valor e o cartão, e o mesmo valor, que no Pix só o título diz. O nome da loja não conta,
 * porque a Carteira às vezes o troca ao repostar. Só vale para a que não achou o aviso do banco (`parDaCarteira`): as
 * duas compras iguais de verdade têm cada uma o seu.
 *
 * O aviso de antes serve com qualquer status: o que o casal descartou ou lançou à mão não volta à caixa. O de depois,
 * que foi lido primeiro, só serve se já tem o aviso do banco. Senão, as duas apontariam uma para a outra, e nenhuma
 * ficaria na caixa.
 *
 * @param outras as capturas com o mesmo texto, de qualquer app e de qualquer data.
 */
export function repostaDaCarteira(carteira: Vizinha, outras: Vizinha[]): Vizinha | null {
  const valor = valorDaCarteira(carteira);
  if (valor === null) return null;
  const iguais = outras.filter((o) => o.id !== carteira.id && o.texto === carteira.texto && valorDaCarteira(o) === valor);
  const daCarteira = new Set([carteira, ...iguais].map((o) => o.id));
  const temBanco = (o: Vizinha) => o.status === 'duplicada' && o.duplicadaDe !== undefined && !daCarteira.has(o.duplicadaDe);
  return maisProxima(carteira, iguais.filter((o) =>
    Math.abs(o.postedAtMs - carteira.postedAtMs) <= CARTEIRA_REPOSTA_MS && (antes(o, carteira) || temBanco(o))));
}
