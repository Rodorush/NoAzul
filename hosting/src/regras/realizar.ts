import type { Dia } from './dias.ts';
import type { Fatura } from './faturas.ts';
import type { Lancamento } from './modelos.ts';

/**
 * O que o ✓ grava para marcar o previsto como realizado. O de data futura foi pago adiantado e passa para
 * hoje, porque o realizado é o que já está no banco. O atrasado mantém a data: o caso comum é marcar depois o
 * que foi pago no dia. A fatura projetada é paga pela soma das compras, porque a estimativa nunca é gravada. O valor
 * confirmado é só do previsto, e sai.
 *
 * @param faturas as faturas da casa, com a projeção.
 */
export function realizado(l: Lancamento, faturas: readonly Fatura[], hoje: Dia): Lancamento {
  const projetada = faturas.find((f) => f.id === l.id && f.projecao !== null);
  const aPagar = projetada?.derivada ?? l;
  return { ...aPagar, status: 'realizado', valorConfirmado: false, data: aPagar.data < hoje ? aPagar.data : hoje };
}
