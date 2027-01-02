import { dividir, somar } from './centavos.ts';
import { type Dia, diasEntre, fimDoMes, horizonte, maisDias, maisMeses } from './dias.ts';
import { type Fatura, fechamento, idDaFatura, mesDaCompra, montarFatura, ordemDasFaturas } from './faturas.ts';
import type { Cartao, Compra } from './modelos.ts';

/**
 * Quanto a fatura deve somar no fechamento: as compras já feitas, as previstas e a média por dia do cartão nos dias que
 * ainda recebem compra, até o limite do cartão. É só estimativa, e nunca é gravada.
 *
 * @property valorCentavos a fatura inteira no fechamento, negativa como a despesa. Fica em zero se o crédito de
 * estorno passa até do que ainda deve entrar.
 * @property aEntrarCentavos só o que ainda deve entrar sem estar lançado, negativo: a média nos [dias], ou o que cabe no
 * limite do cartão, se ela passa dele. Com a soma das compras e a das previstas, dá o [valorCentavos], menos quando ele
 * para no zero.
 * @property porDiaCentavos a média por dia do cartão, negativa, sem as frações de centavo.
 * @property dias os dias que a média conta. Na fatura aberta, os que faltam, de amanhã até a véspera do
 * fechamento.
 * @property cicloInteiro se a fatura ainda não abriu, e os [dias] são os do ciclo todo dela.
 * @property noLimite se a média nos [dias] passaria do limite do cartão, e a estimativa parou nele.
 * @property media de onde a média por dia vem.
 */
export type ProjecaoDaFatura = {
  valorCentavos: number;
  aEntrarCentavos: number;
  porDiaCentavos: number;
  dias: number;
  cicloInteiro: boolean;
  noLimite: boolean;
  media: MediaDoCartao;
};

/**
 * De onde vem a média por dia de um cartão.
 *
 * @property compras as que entraram nela, da maior para a menor.
 * @property gastoCentavos o que elas somam, negativo.
 * @property desde o primeiro dia que ela conta.
 * @property dias quantos dias ela conta, até hoje.
 */
export type MediaDoCartao = { compras: Compra[]; gastoCentavos: number; desde: Dia; dias: number };

/** A média olha estes dias para trás, com hoje: cerca de dois ciclos, para a compra grande pesar menos. */
const JANELA_DIAS = 60;

/** Com menos dias de histórico que isso na casa, uma compra só mandaria na média, e nada é projetado. */
const MINIMO_DIAS = 14;

/**
 * As [faturas] com a projeção, em cada cartão ativo, na que recebe as compras de [hoje] e nas seguintes que
 * vencem até o fim do mês seguinte, que é até onde o previsto nasce. A que ainda não tem compra entra na lista,
 * se o cartão tem média. A gravada fica como está: vale o valor dela.
 *
 * A média conta desde a primeira compra que veio do push, em qualquer cartão da casa, porque o cartão parado
 * também tem dias sem gasto. A lançada à mão de antes disso fica fora da média: sozinha, ela juntaria à conta
 * dias em que o app não via as compras. Sem nenhuma do push, vale a primeira de todas. Também ficam de fora a
 * parcelada, que já põe as parcelas dela em cada fatura, a estornada, a prevista e a que o casal marcou para não contar.
 *
 * No cartão com limite, a estimativa para nele, porque o banco recusa a compra que passa dele.
 *
 * @param compras as da casa, de qualquer data.
 * @param cartoes os da casa. O arquivado não é projetado.
 */
export function projetarFaturas(
  faturas: readonly Fatura[],
  compras: readonly Compra[],
  cartoes: readonly Cartao[],
  hoje: Dia,
): Fatura[] {
  const aVista = compras.filter((c) => c.parcelas <= 1 && !c.prevista && c.data <= hoje);
  const doPush = aVista.filter((c) => c.origem === 'captura');
  const primeira = (doPush.length > 0 ? doPush : aVista).map((c) => c.data).sort()[0];
  if (primeira === undefined) return [...faturas];
  const inicioDaJanela = maisDias(hoje, 1 - JANELA_DIAS);
  const inicio = primeira > inicioDaJanela ? primeira : inicioDaJanela;
  const historico = diasEntre(inicio, hoje) + 1;
  if (historico < MINIMO_DIAS) return [...faturas];

  const naMedia = aVista.filter((c) => c.estornadaEm === null && !c.foraDaMedia && c.data >= inicio).sort(daMaiorParaAMenor);
  const porId = new Map(faturas.map((f) => [f.id, f]));
  const ate = fimDoMes(horizonte(hoje));
  for (const cartao of cartoes.filter((c) => !c.arquivada)) {
    const doCartao = naMedia.filter((c) => c.cartao === cartao.id);
    if (doCartao.length === 0) continue;
    const gasto = somar(doCartao.map((c) => c.valorCentavos));
    const media = { compras: doCartao, gastoCentavos: gasto, desde: inicio, dias: historico };
    const aberta = mesDaCompra(cartao, hoje);
    for (let mes = aberta; ; mes = maisMeses(mes, 1)) {
      const fatura = porId.get(idDaFatura(cartao.id, mes)) ?? montarFatura(cartao, mes);
      if (mes !== aberta && fatura.vencimento > ate) break;
      const inicioDaMedia = mes === aberta ? maisDias(hoje, 1) : fechamento(cartao, maisMeses(mes, -1));
      const dias = diasEntre(inicioDaMedia, fatura.fechamento);
      if (fatura.gravada !== null || dias <= 0) continue;
      const daMedia = dividir(gasto * dias, historico);
      const aEntrarCentavos = Math.max(daMedia, cabeNoLimite(fatura, faturas) ?? daMedia);
      const projecao = {
        valorCentavos: Math.min(fatura.somaCentavos + fatura.previstasCentavos + aEntrarCentavos, 0),
        aEntrarCentavos,
        porDiaCentavos: dividir(gasto, historico),
        dias,
        cicloInteiro: mes !== aberta,
        noLimite: aEntrarCentavos !== daMedia,
        media,
      };
      porId.set(fatura.id, montarFatura(cartao, mes, fatura.itens, null, fatura.previstas, projecao));
    }
  }
  return [...porId.values()].sort(ordemDasFaturas);
}

/**
 * Quanto ainda pode entrar na [fatura] sem passar do limite do cartão, negativo como a compra, ou `null` sem limite. É
 * zero se as compras dela, com as previstas, já passam dele. Das outras do cartão, ainda sem a projeção, ocupam o limite
 * as que só se pagam do [fechamento] dela em diante: as seguintes, com as parcelas, e a anterior que vence tão tarde. A
 * que se paga antes devolve o limite.
 */
function cabeNoLimite({ id, cartao, fechamento, somaCentavos, previstasCentavos }: Fatura, faturas: readonly Fatura[]): number | null {
  if (cartao.limiteCentavos === null) return null;
  const outras = faturas
    .filter((f) => f.cartao.id === cartao.id && f.id !== id)
    .map((f) => f.noFluxo)
    .filter((l) => l.status === 'previsto' && l.data >= fechamento);
  const jaUsado = somaCentavos + previstasCentavos + somar(outras.map((l) => l.valorCentavos));
  return Math.min(0 - cartao.limiteCentavos - jaUsado, 0);
}

/** A compra é negativa: a maior é a de menor valor. No mesmo valor, valem a data e o id. */
function daMaiorParaAMenor(a: Compra, b: Compra): number {
  if (a.valorCentavos !== b.valorCentavos) return a.valorCentavos - b.valorCentavos;
  const [deA, deB] = a.data === b.data ? [a.id, b.id] : [a.data, b.data];
  return deA < deB ? -1 : 1;
}
