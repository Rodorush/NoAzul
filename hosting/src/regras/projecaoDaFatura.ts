import { dividir, somar } from './centavos.ts';
import { type Dia, diasEntre, fimDoMes, horizonte, maisDias, maisMeses } from './dias.ts';
import { type Fatura, fechamento, idDaFatura, mesDaCompra, montarFatura, ordemDasFaturas } from './faturas.ts';
import type { Cartao, Compra } from './modelos.ts';

/**
 * Quanto a fatura deve somar no fechamento: as compras já feitas mais a média por dia do cartão nos dias que
 * ainda recebem compra. É só estimativa, e nunca é gravada.
 *
 * @property valorCentavos a fatura inteira no fechamento, negativa como a despesa. Fica em zero se o crédito de
 * estorno passa até do que ainda deve entrar.
 * @property porDiaCentavos a média por dia do cartão, negativa, sem as frações de centavo.
 * @property dias os dias que a média conta. Na fatura aberta, os que faltam, de amanhã até a véspera do
 * fechamento.
 * @property cicloInteiro se a fatura ainda não abriu, e os [dias] são os do ciclo todo dela.
 */
export type ProjecaoDaFatura = { valorCentavos: number; porDiaCentavos: number; dias: number; cicloInteiro: boolean };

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
 * parcelada, que já põe as parcelas dela em cada fatura, e a estornada.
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
  const aVista = compras.filter((c) => c.parcelas <= 1 && c.data <= hoje);
  const doPush = aVista.filter((c) => c.origem === 'captura');
  const primeira = (doPush.length > 0 ? doPush : aVista).map((c) => c.data).sort()[0];
  if (primeira === undefined) return [...faturas];
  const inicioDaJanela = maisDias(hoje, 1 - JANELA_DIAS);
  const inicio = primeira > inicioDaJanela ? primeira : inicioDaJanela;
  const historico = diasEntre(inicio, hoje) + 1;
  if (historico < MINIMO_DIAS) return [...faturas];

  const naMedia = aVista.filter((c) => c.estornadaEm === null && c.data >= inicio);
  const porId = new Map(faturas.map((f) => [f.id, f]));
  const ate = fimDoMes(horizonte(hoje));
  for (const cartao of cartoes.filter((c) => !c.arquivada)) {
    const doCartao = naMedia.filter((c) => c.cartao === cartao.id);
    if (doCartao.length === 0) continue;
    const gasto = somar(doCartao.map((c) => c.valorCentavos));
    const aberta = mesDaCompra(cartao, hoje);
    for (let mes = aberta; ; mes = maisMeses(mes, 1)) {
      const fatura = porId.get(idDaFatura(cartao.id, mes)) ?? montarFatura(cartao, mes);
      if (mes !== aberta && fatura.vencimento > ate) break;
      const inicioDaMedia = mes === aberta ? maisDias(hoje, 1) : fechamento(cartao, maisMeses(mes, -1));
      const dias = diasEntre(inicioDaMedia, fatura.fechamento);
      if (fatura.gravada !== null || dias <= 0) continue;
      const projecao = {
        valorCentavos: Math.min(fatura.somaCentavos + dividir(gasto * dias, historico), 0),
        porDiaCentavos: dividir(gasto, historico),
        dias,
        cicloInteiro: mes !== aberta,
      };
      porId.set(fatura.id, montarFatura(cartao, mes, fatura.itens, null, projecao));
    }
  }
  return [...porId.values()].sort(ordemDasFaturas);
}
