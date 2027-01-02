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
 * Se o previsto [l] se marca como realizado pela lista, com o ✓: o lançado à mão, o da recorrência ou a fatura. A
 * fatura, só depois de fechada: paga antes, ela ficaria com a soma parcial, e a compra que ainda entra no ciclo não a
 * mudaria mais. A que os estornos zeraram não tem o que pagar. A que fecha com a tela aberta desde um dia anterior ainda
 * traz a projeção ou a compra prevista, e espera a leitura nova: nenhuma das duas é gravada nela.
 *
 * @param fatura como em [podeMudar].
 */
export function podeRealizar(l: Lancamento, fatura: Fatura | undefined, hoje: Dia): boolean {
  const comPrevista = fatura !== undefined && fatura.gravada === null && fatura.previstas.length > 0;
  const semValorFinal = fatura !== undefined && (aberta(fatura, hoje) || fatura.projecao !== null || comPrevista);
  return l.status === 'previsto' && l.origem === 'manual' && l.valorCentavos !== 0 && !semValorFinal;
}

/**
 * Se o valor de [l] se confirma pela lista, no botão ao lado do ✓: o que tem o ✓ e ainda pode mudar.
 *
 * @param fatura como em [podeMudar].
 */
export function podeConfirmar(l: Lancamento, fatura: Fatura | undefined, hoje: Dia): boolean {
  return podeRealizar(l, fatura, hoje) && podeMudar(l, fatura);
}

/**
 * O que confirmar o valor de [l] grava. A fatura vai como está, sem a marca: gravá-la já diz que a soma das compras é o
 * valor do banco.
 */
export function confirmado(l: Lancamento): Lancamento {
  return l.natureza === 'fatura' ? l : { ...l, valorConfirmado: true };
}
