import { diasEntre } from './dias.ts';
import type { Lancamento } from './modelos.ts';
import { podeMudar } from './previsto.ts';

/** A maior distância entre o dia do previsto e o do aviso. A Cloud Function usa a mesma (`functions/src/baixa.ts`). */
const DIAS_MAX = 10;
/** Quanto o aviso pode diferir do previsto que ainda pode mudar, em centésimos do valor previsto. */
const DIFERENCA_MAX = 30;

type Par = { doBanco: Lancamento; previsto: Lancamento; dias: number; diferenca: number };

/**
 * O previsto em que cada lançamento do aviso do banco pode dar baixa, pelo id do lançamento. É o da mesma conta e da
 * mesma natureza, até 10 dias antes ou depois, com o valor igual ou, se ele ainda pode mudar, até 30% diferente. Cada
 * previsto serve a um lançamento só, na ordem do valor igual, do dia mais perto e do valor mais perto.
 *
 * O de valor igual, quando é um só, a Cloud Function já resolve ao ler o aviso. Aqui ele é o que nasceu depois, ou
 * um de dois à mesma distância.
 */
export function baixas(lancamentos: readonly Lancamento[]): ReadonlyMap<string, Lancamento> {
  const previstos = lancamentos.filter((l) => l.status === 'previsto' && l.origem === 'manual');
  const pares = lancamentos
    .filter((l) => l.status === 'realizado' && l.origem === 'captura')
    .flatMap((doBanco) => previstos.flatMap((previsto) => parDe(doBanco, previsto) ?? []))
    .sort(
      (a, b) =>
        Number(a.diferenca > 0) - Number(b.diferenca > 0) ||
        a.dias - b.dias ||
        a.diferenca - b.diferenca ||
        ordem(a.previsto.id, b.previsto.id) ||
        ordem(a.doBanco.id, b.doBanco.id),
    );
  const achadas = new Map<string, Lancamento>();
  const usados = new Set<string>();
  for (const { doBanco, previsto } of pares) {
    if (achadas.has(doBanco.id) || usados.has(previsto.id)) continue;
    achadas.set(doBanco.id, previsto);
    usados.add(previsto.id);
  }
  return achadas;
}

/** O [previsto] pago, com o dia e o valor do lançamento [doBanco]. A categoria é a do previsto ou, sem ela, a do outro. */
export function comBaixa(previsto: Lancamento, doBanco: Lancamento): Lancamento {
  return {
    ...previsto,
    status: 'realizado',
    data: doBanco.data,
    valorCentavos: doBanco.valorCentavos,
    categoria: previsto.categoria ?? doBanco.categoria,
    valorConfirmado: false,
  };
}

function parDe(doBanco: Lancamento, previsto: Lancamento): Par | null {
  const { natureza, conta } = doBanco;
  if (natureza !== 'receita' && natureza !== 'despesa') return null;
  if (previsto.natureza !== natureza || conta === null || previsto.conta !== conta) return null;
  const dias = Math.abs(diasEntre(previsto.data, doBanco.data));
  const diferenca = Math.abs(doBanco.valorCentavos - previsto.valorCentavos);
  const valorServe = diferenca === 0 || (podeMudar(previsto, undefined) && diferenca * 100 <= Math.abs(previsto.valorCentavos) * DIFERENCA_MAX);
  return dias <= DIAS_MAX && valorServe ? { doBanco, previsto, dias, diferenca } : null;
}

const ordem = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
