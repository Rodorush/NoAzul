import type { Dia } from './dias.ts';
import { aberta, type Fatura } from './faturas.ts';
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

/**
 * Se o previsto [l] se marca como realizado pela lista, com o ✓: o lançado à mão, o da recorrência ou a fatura. A que
 * os estornos zeraram não tem o que pagar, e a projetada ainda é estimativa.
 *
 * @param fatura como em [podeMudar].
 */
export function podeRealizar(l: Lancamento, fatura: Fatura | undefined): boolean {
  return l.status === 'previsto' && l.origem === 'manual' && l.valorCentavos !== 0 && (fatura?.projecao ?? null) === null;
}

/**
 * Se o valor de [l] se confirma pela lista, no botão ao lado do ✓: o que tem o ✓ e ainda pode mudar. A fatura, só depois
 * de fechada: a que ainda recebe compras pode ter o ✓ sem ter o valor final, como na véspera do fechamento.
 *
 * @param fatura como em [podeMudar].
 */
export function podeConfirmar(l: Lancamento, fatura: Fatura | undefined, hoje: Dia): boolean {
  return podeRealizar(l, fatura) && podeMudar(l, fatura) && !(fatura && aberta(fatura, hoje));
}

/**
 * O que confirmar o valor de [l] grava. A fatura vai como está, sem a marca: gravá-la já diz que a soma das compras é o
 * valor do banco.
 */
export function confirmado(l: Lancamento): Lancamento {
  return l.natureza === 'fatura' ? l : { ...l, valorConfirmado: true };
}
