import type { Fatura } from './faturas.ts';
import type { Lancamento } from './modelos.ts';

/**
 * Se o valor de [l] ainda pode mudar: o previsto que o casal não confirmou. A fatura do cartão se confirma com o valor
 * do banco, que a grava. Até lá, a compra nova e o estorno a mudam.
 *
 * @param fatura a do cartão que tem o id de [l], ou `undefined` no que não é uma.
 */
export function podeMudar(l: Lancamento, fatura: Fatura | undefined): boolean {
  if (l.status === 'realizado') return false;
  return l.natureza === 'fatura' ? (fatura?.gravada ?? null) === null : !l.valorConfirmado;
}
