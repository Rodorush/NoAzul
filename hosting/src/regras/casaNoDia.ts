import { type Conferencia, conferenciaDe } from './conferencia.ts';
import type { Dia } from './dias.ts';
import { type Fatura, faturasDe } from './faturas.ts';
import { type MenoresSaldos, menoresSaldos } from './menorSaldo.ts';
import type { Casa } from './modelos.ts';
import { projetarFaturas } from './projecaoDaFatura.ts';
import type { Movimento } from './saldoProjetado.ts';

/**
 * O que as regras dizem da casa num dia, qualquer que seja o mês à vista.
 *
 * @property faturas as dos cartões, de qualquer mês, com a projeção na que está aberta e nas próximas.
 * @property movimento o que move o saldo, com as faturas: é dele que sai o fluxo de um mês.
 */
export type CasaNoDia = { faturas: Fatura[]; movimento: Movimento; conferencia: Conferencia; menores: MenoresSaldos };

/** Junta as regras sobre a [casa], como a tela do fluxo de caixa do app faz, no dia [hoje]. */
export function casaNoDia(casa: Casa, hoje: Dia): CasaNoDia {
  const faturas = projetarFaturas(faturasDe(casa.compras, casa.cartoes, casa.lancamentos), casa.compras, casa.cartoes, hoje);
  const movimento = movimentoDe(casa, faturas);
  return { faturas, movimento, conferencia: conferenciaDe(movimento, hoje), menores: menoresSaldos(movimento, hoje) };
}

/** O que move o saldo da [casa]. A fatura ainda não gravada entra como prevista. A gravada já é um lançamento. */
export function movimentoDe({ ancoras, contas, lancamentos }: Casa, faturas: readonly Fatura[]): Movimento {
  const derivadas = faturas.filter((f) => f.gravada === null).map((f) => f.noFluxo);
  return { ancoras, contas, lancamentos: [...lancamentos, ...derivadas] };
}
