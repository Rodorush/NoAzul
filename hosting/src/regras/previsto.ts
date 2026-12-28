import type { CasaNoDia } from './casaNoDia.ts';
import type { Mes } from './dias.ts';
import type { Fatura } from './faturas.ts';
import { fluxoDoMes } from './fluxoDoMes.ts';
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
 * O saldo das contas do fluxo de caixa no fim de um mês.
 *
 * @property realCentavos só com o que já aconteceu e o previsto de valor confirmado.
 * @property projetadoCentavos também com o que ainda pode mudar, como a conta de luz e a fatura aberta.
 */
export type SaldoDoMes = { realCentavos: number; projetadoCentavos: number };

/** O saldo no fim do [mes], ou `null` sem nenhuma conferência até lá. */
export function saldoDoMes({ faturas, movimento }: Pick<CasaNoDia, 'faturas' | 'movimento'>, mes: Mes): SaldoDoMes | null {
  const porId = new Map(faturas.map((f) => [f.id, f]));
  const certos = movimento.lancamentos.filter((l) => !podeMudar(l, porId.get(l.id)));
  const realCentavos = fluxoDoMes({ ...movimento, lancamentos: certos }, mes).saldoFinal;
  const projetadoCentavos = fluxoDoMes(movimento, mes).saldoFinal;
  return realCentavos === null || projetadoCentavos === null ? null : { realCentavos, projetadoCentavos };
}
