import { type Par, serve, umParaCada } from './baixa.ts';
import { diasEntre } from './dias.ts';
import type { Compra } from './modelos.ts';

/**
 * A compra prevista que cada compra do aviso do banco pode confirmar, pelo id da do aviso. É a do mesmo cartão e do
 * mesmo final, até 10 dias antes ou depois, com o valor igual ou até 30% diferente, como na cobrança em dólar. A que está
 * sem final serve a qualquer um. Cada prevista serve a uma compra só, na ordem de [umParaCada]. O nome não conta, porque
 * o do banco costuma ser outro. A parcelada fica de fora: o aviso não diz as parcelas.
 *
 * A de valor igual e até 3 dias de distância, quando é uma só, a Cloud Function já confirma ao ler o aviso
 * (`functions/src/baixa.ts`).
 */
export function previstasDosAvisos(compras: readonly Compra[]): ReadonlyMap<string, Compra> {
  const previstas = compras.filter((c) => c.prevista && c.parcelas === 1);
  return umParaCada(compras.filter(doAviso).flatMap((doBanco) => previstas.flatMap((prevista) => parDe(doBanco, prevista) ?? [])));
}

/** A compra [doBanco] com o que o casal já tinha dito na [prevista]: a categoria e a marca da média. */
export function comPrevista(doBanco: Compra, prevista: Compra): Compra {
  return {
    ...doBanco,
    categoria: prevista.categoria ?? doBanco.categoria,
    foraDaMedia: prevista.foraDaMedia || doBanco.foraDaMedia,
  };
}

/** A que veio de um aviso do banco: a do push e a lançada à mão pela caixa de entrada, que tem o id da captura. */
function doAviso({ id, origem, prevista, parcelas, estornadaEm }: Compra): boolean {
  return (origem === 'captura' || id.startsWith('cap-')) && !prevista && parcelas === 1 && estornadaEm === null;
}

function parDe(doBanco: Compra, previsto: Compra): Par<Compra> | null {
  const mesmoFinal = doBanco.final === null || previsto.final === null || doBanco.final === previsto.final;
  if (doBanco.cartao !== previsto.cartao || !mesmoFinal) return null;
  const dias = Math.abs(diasEntre(previsto.data, doBanco.data));
  const diferenca = Math.abs(doBanco.valorCentavos - previsto.valorCentavos);
  return serve(dias, diferenca, previsto.valorCentavos) ? { doBanco, previsto, dias, diferenca } : null;
}
