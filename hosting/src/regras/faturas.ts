import { fechaEmDiaUtil } from './cadastros.ts';
import { dividir, somar } from './centavos.ts';
import { type Dia, diaNoMes, maisMeses, type Mes, mesDe } from './dias.ts';
import { proximoUtil, utilMaisProximo } from './diasUteis.ts';
import type { Cartao, Compra, Conta, Lancamento } from './modelos.ts';
import type { ProjecaoDaFatura } from './projecaoDaFatura.ts';
import { contasDoFluxo, mexeNoFluxo } from './saldoProjetado.ts';

/**
 * Uma parcela de [compra] dentro de uma fatura, ou o crédito do estorno dela.
 *
 * @property parcela qual das parcelas ela é, a partir de 1. No crédito, que junta as já cobradas, é 0.
 * @property valorCentavos negativo como a compra, mesmo na riscada. O do crédito é positivo.
 * @property situacao `riscado` é a compra estornada antes de a fatura fechar, que não entra na soma. `credito`
 * é o estorno do que as faturas já fechadas cobraram.
 * @property data o dia que põe o item na ordem da fatura: o do estorno, no crédito, e o da compra, no resto.
 */
export type ItemDaFatura = {
  compra: Compra;
  parcela: number;
  valorCentavos: number;
  situacao: 'cobrado' | 'riscado' | 'credito';
  data: Dia;
};

/**
 * A fatura do [cartao] que vence no [mes].
 *
 * @property id também o do documento, quando ela é gravada.
 * @property fechamento o dia em que ela fecha: a compra desse dia em diante vai para a seguinte.
 * @property vencimento o dia em que ela sai da conta de débito: o dia do cartão, ou o dia útil seguinte.
 * @property itens o que o banco já cobrou: as parcelas das compras do ciclo e os créditos de estorno, em ordem de data.
 * @property previstas as parcelas das compras que ele ainda não cobrou, na mesma ordem. Só a linha do fluxo as soma.
 * @property somaCentavos o que os itens somam, sem os riscados. Fica positivo se os créditos passam das compras.
 * @property previstasCentavos o que as previstas somam, negativo, ou zero sem nenhuma.
 * @property derivada a fatura antes de ser gravada: prevista, no vencimento, na conta de débito do cartão, com
 * a soma das compras. O crédito que passa das compras não vira receita: ela fica em zero.
 * @property gravada a que o casal pagou ou corrigiu com o valor do banco, ou `null`.
 * @property projecao quanto ela deve somar no fechamento, ou `null` quando vale o que ela já tem.
 * @property lancamento o que o formulário mostra e grava: a [gravada], quando há, ou a [derivada].
 * @property noFluxo a linha do fluxo de caixa: o [lancamento] e, até ela ser gravada, com as previstas e a [projecao].
 */
export type Fatura = {
  id: string;
  cartao: Cartao;
  mes: Mes;
  fechamento: Dia;
  vencimento: Dia;
  itens: ItemDaFatura[];
  previstas: ItemDaFatura[];
  somaCentavos: number;
  previstasCentavos: number;
  derivada: Lancamento;
  gravada: Lancamento | null;
  projecao: ProjecaoDaFatura | null;
  lancamento: Lancamento;
  noFluxo: Lancamento;
};

/** Um [item] e o [mes] da fatura em que ele cai. */
type ItemNoMes = { mes: Mes; item: ItemDaFatura };

/** O id da fatura do [cartao] que vence no [mes]. */
export function idDaFatura(cartao: string, mes: Mes): string {
  return `fatura-${cartao}-${mes}`;
}

/** O mês da fatura em que cai a compra do dia [data]. */
export function mesDaCompra(cartao: Cartao, data: Dia): Mes {
  // Começa no mês anterior: o fechamento do dia 31 pode passar para o começo do mês seguinte.
  let mes = maisMeses(mesDe(data), -1);
  while (data >= fechamento(cartao, mes)) mes = maisMeses(mes, 1);
  return mes;
}

/**
 * O dia que põe a compra numa fatura: o dela. A prevista que passou do dia sem o banco cobrar conta hoje, porque só pode
 * ser cobrada daqui em diante: ela acompanha a fatura aberta até ser confirmada ou apagada.
 */
export function diaNaFatura({ data, prevista }: Pick<Compra, 'data' | 'prevista'>, hoje: Dia): Dia {
  return prevista && data < hoje ? hoje : data;
}

/**
 * O dia em que fecha a fatura do [cartao] que vence no [mes]: o dia do cartão ou, no banco que só fecha em dia útil, o
 * dia útil mais perto dele.
 */
export function fechamento(cartao: Cartao, mes: Mes): Dia {
  const dia = diaNoMes(venceNoMesDoFechamento(cartao) ? mes : maisMeses(mes, -1), cartao.diaFechamento);
  return fechaEmDiaUtil(cartao.banco) ? utilMaisProximo(dia) : dia;
}

/** O dia em que vence a fatura do [cartao] do [mes]: o dia do cartão, ou o dia útil seguinte. */
export function vencimento(cartao: Cartao, mes: Mes): Dia {
  return proximoUtil(diaNoMes(mes, cartao.diaVencimento));
}

/** Se a [fatura] ainda recebe compras no dia [hoje]. */
export function aberta(fatura: Fatura, hoje: Dia): boolean {
  return hoje < fatura.fechamento;
}

/**
 * As [faturas] que ainda não foram pagas e têm compra, na ordem delas: a que recebe as compras de [hoje], em cada
 * cartão, e as que já fecharam. Ficam de fora a que ainda não abriu, a que fechou em zero, que não se paga, e a que
 * não debita numa das [contas] do fluxo de caixa.
 */
export function porPagar(faturas: readonly Fatura[], contas: readonly Conta[], hoje: Dia): Fatura[] {
  const caixa = contasDoFluxo(contas);
  return faturas.filter((fatura) => {
    const { cartao, mes, itens, previstas, lancamento } = fatura;
    const temCompra = itens.length + previstas.length > 0 && (lancamento.valorCentavos !== 0 || aberta(fatura, hoje));
    return lancamento.status === 'previsto' && temCompra && mes <= mesDaCompra(cartao, hoje) && mexeNoFluxo(lancamento, caixa);
  });
}

/** A fatura que vence antes e a que vence depois da [fatura], no mesmo cartão, ou `null` na ponta. O mês sem fatura se pula. */
export function vizinhas(faturas: readonly Fatura[], fatura: Fatura): { anterior: Fatura | null; seguinte: Fatura | null } {
  // Em ordem de vencimento, que num cartão só é a dos meses.
  const doCartao = faturas.filter((f) => f.cartao.id === fatura.cartao.id).sort(ordemDasFaturas);
  return {
    anterior: doCartao.findLast((f) => f.mes < fatura.mes) ?? null,
    seguinte: doCartao.find((f) => f.mes > fatura.mes) ?? null,
  };
}

/**
 * O limite de um cartão e quanto dele as faturas por pagar já usam.
 *
 * @property usadoCentavos positivo, ou zero sem nada por pagar.
 * @property disponivelCentavos quanto ainda se pode gastar no cartão, negativo quando o usado passa do limite.
 */
export type UsoDoLimite = { limiteCentavos: number; usadoCentavos: number; disponivelCentavos: number };

/**
 * Quanto do limite do cartão já está usado, ou `null` se ele não tem limite. Conta o valor de toda fatura dele que
 * ainda não foi paga, com as parcelas dos meses seguintes. A estimativa da projeção e a compra prevista ficam de fora,
 * porque ainda não foram gastas. O crédito de estorno que passa das compras da fatura abate as outras enquanto ela não fecha.
 */
export function usoDoLimite({ id, limiteCentavos }: Cartao, faturas: readonly Fatura[], hoje: Dia): UsoDoLimite | null {
  if (limiteCentavos === null) return null;
  const porPagar = faturas.filter((f) => f.cartao.id === id && f.lancamento.status === 'previsto');
  const valores = porPagar.map((f) => (f.gravada === null && aberta(f, hoje) ? f.somaCentavos : f.lancamento.valorCentavos));
  const usadoCentavos = Math.max(0 - somar(valores), 0);
  return { limiteCentavos, usadoCentavos, disponivelCentavos: limiteCentavos - usadoCentavos };
}

/**
 * As faturas dos [cartoes] com compra ou com fatura gravada, em ordem de vencimento. A compra e a fatura
 * gravada de cartão que não está em [cartoes] ficam de fora.
 *
 * @param cartoes os da casa, arquivados incluídos: o arquivado continua com as faturas das compras dele.
 * @param gravadas lançamentos da casa. Valem os de fatura que têm cartão e o id da fatura.
 */
export function faturasDe(
  compras: readonly Compra[],
  cartoes: readonly Cartao[],
  gravadas: readonly Lancamento[],
  hoje: Dia,
): Fatura[] {
  const porId = new Map(cartoes.map((c) => [c.id, c]));
  type Achada = { cartao: Cartao; mes: Mes; itens: ItemDaFatura[]; previstas: ItemDaFatura[]; gravada: Lancamento | null };
  const achadas = new Map<string, Achada>();
  const daFatura = (cartao: Cartao, mes: Mes) => {
    const id = idDaFatura(cartao.id, mes);
    const achada = achadas.get(id) ?? { cartao, mes, itens: [], previstas: [], gravada: null };
    achadas.set(id, achada);
    return achada;
  };
  for (const compra of compras) {
    const cartao = porId.get(compra.cartao);
    if (cartao === undefined) continue;
    if (compra.prevista) {
      for (const { mes, item } of parcelasDe(compra, cartao, diaNaFatura(compra, hoje))) daFatura(cartao, mes).previstas.push(item);
    } else {
      for (const { mes, item } of itensDe(compra, cartao)) daFatura(cartao, mes).itens.push(item);
    }
  }
  for (const l of gravadas) {
    const cartao = l.cartao === null ? undefined : porId.get(l.cartao);
    const mes = mesDaGravada(l);
    if (cartao !== undefined && mes !== null) daFatura(cartao, mes).gravada = l;
  }
  return [...achadas.values()].map((f) => montarFatura(f.cartao, f.mes, f.itens, f.gravada, f.previstas)).sort(ordemDasFaturas);
}

/** A ordem das faturas nas listas: a do vencimento e, no mesmo dia, a dos códigos das letras do nome, como no app. */
export function ordemDasFaturas(a: Fatura, b: Fatura): number {
  if (a.vencimento !== b.vencimento) return a.vencimento < b.vencimento ? -1 : 1;
  if (a.cartao.nome === b.cartao.nome) return 0;
  return a.cartao.nome < b.cartao.nome ? -1 : 1;
}

/** A fatura do [cartao] que vence no [mes], com os [itens] e as [previstas] em ordem de data. */
export function montarFatura(
  cartao: Cartao,
  mes: Mes,
  itens: readonly ItemDaFatura[] = [],
  gravada: Lancamento | null = null,
  previstas: readonly ItemDaFatura[] = [],
  projecao: ProjecaoDaFatura | null = null,
): Fatura {
  const somaCentavos = somaDos(itens);
  const previstasCentavos = somaDos(previstas);
  const derivada: Lancamento = {
    id: idDaFatura(cartao.id, mes),
    data: vencimento(cartao, mes),
    descricao: `Fatura ${cartao.nome}`,
    valorCentavos: Math.min(somaCentavos, 0),
    status: 'previsto',
    natureza: 'fatura',
    origem: 'manual',
    conta: cartao.contaDebito,
    categoria: null,
    contraConta: null,
    recorrencia: null,
    cartao: cartao.id,
    captura: null,
    valorConfirmado: false,
  };
  const lancamento = gravada ?? derivada;
  const aoFechar = projecao?.valorCentavos ?? Math.min(somaCentavos + previstasCentavos, 0);
  return {
    id: derivada.id,
    cartao,
    mes,
    fechamento: fechamento(cartao, mes),
    vencimento: derivada.data,
    itens: itens.toSorted(porData),
    previstas: previstas.toSorted(porData),
    somaCentavos,
    previstasCentavos,
    derivada,
    gravada,
    projecao,
    lancamento,
    noFluxo: gravada ?? { ...derivada, valorCentavos: aoFechar },
  };
}

const porData = (a: ItemDaFatura, b: ItemDaFatura) => (a.data === b.data ? 0 : a.data < b.data ? -1 : 1);

/**
 * O que a [compra] põe em cada fatura: as parcelas, quando ela vale. Na estornada, a parcela da fatura que
 * ainda não tinha fechado no dia do estorno fica riscada. A da fatura já fechada continua cobrada, e a soma
 * delas volta num crédito só, na fatura aberta nesse dia.
 */
export function itensDe(compra: Compra, cartao: Cartao): ItemNoMes[] {
  const parcelas = parcelasDe(compra, cartao);
  const dia = compra.estornadaEm;
  if (dia === null) return parcelas;
  const aindaAberta = ({ mes }: ItemNoMes) => dia < fechamento(cartao, mes);
  const fechadas = parcelas.filter((p) => !aindaAberta(p));
  const riscadas = parcelas.filter(aindaAberta).map(({ mes, item }): ItemNoMes => ({ mes, item: { ...item, situacao: 'riscado' } }));
  if (fechadas.length === 0) return riscadas;
  const valorCentavos = 0 - somar(fechadas.map((p) => p.item.valorCentavos));
  return [
    ...fechadas,
    ...riscadas,
    { mes: mesDaCompra(cartao, dia), item: { compra, parcela: 0, valorCentavos, situacao: 'credito', data: dia } },
  ];
}

/** O valor de cada parcela da compra: ela dividida pelas parcelas, com o resto dos centavos na primeira. */
export function valoresDasParcelas({ valorCentavos, parcelas }: Pick<Compra, 'valorCentavos' | 'parcelas'>): number[] {
  const n = Math.max(parcelas, 1);
  const base = dividir(valorCentavos, n);
  const resto = valorCentavos - base * n;
  return Array.from({ length: n }, (_, i) => (i === 0 ? base + resto : base));
}

/**
 * As compras de uma fatura feitas com o mesmo final do cartão.
 *
 * @property final `null` nas que não têm um.
 * @property somaCentavos o que elas somam, sem as riscadas. Os grupos da fatura somam o que ela soma.
 */
export type GrupoDoFinal = { final: string | null; itens: ItemDaFatura[]; somaCentavos: number };

/**
 * As compras da [fatura] separadas pelo final do cartão, na ordem do cadastro dele. Depois vem o final que já saiu do
 * cadastro e, por último, as compras sem final. A parcela e o estorno ficam no final da compra deles.
 */
export function porFinal({ cartao, itens }: Fatura): GrupoDoFinal[] {
  const usados = new Set(itens.map((i) => i.compra.final));
  const foraDoCadastro = [...usados].filter((f) => f !== null && !cartao.finais.includes(f)).sort();
  return [...cartao.finais, ...foraDoCadastro, null]
    .filter((final) => usados.has(final))
    .map((final) => {
      const doFinal = itens.filter((i) => i.compra.final === final);
      return { final, itens: doFinal, somaCentavos: somaDos(doFinal) };
    });
}

/** O que os [itens] somam, sem os riscados. */
const somaDos = (itens: readonly ItemDaFatura[]) => somar(itens.filter((i) => i.situacao !== 'riscado').map((i) => i.valorCentavos));

/** As parcelas da [compra], cada uma com o mês da fatura dela. A primeira cai na do [dia]. */
function parcelasDe(compra: Compra, cartao: Cartao, dia: Dia = compra.data): ItemNoMes[] {
  const primeira = mesDaCompra(cartao, dia);
  return valoresDasParcelas(compra).map((valorCentavos, i) => ({
    mes: maisMeses(primeira, i),
    item: { compra, parcela: i + 1, valorCentavos, situacao: 'cobrado', data: compra.data },
  }));
}

/** O mês da fatura gravada [l], tirado do id, ou `null` se ele não é o de uma fatura do cartão dela. */
export function mesDaGravada(l: Lancamento): Mes | null {
  if (l.cartao === null || l.natureza !== 'fatura') return null;
  const mes = l.id.slice(idDaFatura(l.cartao, '').length);
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) && l.id === idDaFatura(l.cartao, mes) ? mes : null;
}

/** Se a fatura vence no mesmo mês em que fecha. Senão, ela vence no mês seguinte. */
function venceNoMesDoFechamento(cartao: Cartao): boolean {
  return cartao.diaVencimento > cartao.diaFechamento;
}
