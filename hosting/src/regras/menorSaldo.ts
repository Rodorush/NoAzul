import { type Dia, fimDoMes, horizonte } from './dias.ts';
import { type Movimento, projetar, type SaldoDoDia } from './saldoProjetado.ts';

/**
 * O menor saldo projetado do total das contas do fluxo de caixa, de hoje até o fim do mês seguinte, que é até
 * onde o previsto nasce. É do total, e não de cada conta, porque o dinheiro circula entre elas: a que fica
 * negativa num dia se cobre com o saldo de outra.
 *
 * @property ate o último dia do período.
 * @property menor o menor saldo e o dia dele. No empate, vale o primeiro dia.
 * @property primeiroNegativo o primeiro dia em que o saldo fecha abaixo de zero, ou `null` se ele não fica
 * negativo. Vem antes do dia do [menor] quando o saldo entra no vermelho e ainda piora.
 */
export type MenorSaldo = { ate: Dia; menor: SaldoDoDia; primeiroNegativo: Dia | null };

/**
 * As formas do aviso do saldo que fica no vermelho.
 * - `jaEsta`: o banco já mostra saldo negativo, e ele não piora.
 * - `jaEstaEPiora`: o banco já mostra saldo negativo, e ele ainda piora.
 * - `ficaHoje`: o banco mostra saldo, e o que falta pagar até hoje o deixa negativo.
 * - `fica`: o primeiro dia no vermelho é o do menor saldo.
 * - `entraEPiora`: entra no vermelho num dia e piora depois.
 */
export type AvisoNoVermelho = 'jaEsta' | 'jaEstaEPiora' | 'ficaHoje' | 'fica' | 'entraEPiora';

/**
 * O menor saldo a partir de [hoje], ou `null` sem nenhuma conferência, porque falta o saldo de onde partir. O
 * previsto atrasado já entra no saldo de hoje, porque ainda vai sair da conta.
 *
 * @param movimento dos lançamentos, os realizados com data depois das âncoras e os previstos de qualquer data.
 */
export function menorSaldo(movimento: Movimento, hoje: Dia): MenorSaldo | null {
  const ate = fimDoMes(horizonte(hoje));
  const projecao = projetar(movimento, hoje, ate, null);
  if (projecao === null) return null;
  const primeiroNegativo = projecao.dias.find((dia) => dia.saldoCentavos < 0)?.data ?? null;
  return { ate, menor: projecao.menor, primeiroNegativo };
}

/**
 * O que o aviso diz do saldo que fica no vermelho, ou `null` se ele não fica. O saldo de [hoje] já desconta o
 * previsto do dia e o atrasado, que o banco ainda não cobrou: o saldo só "já está" no vermelho quando o banco
 * mostra isso.
 *
 * @param noBanco o que se espera no banco hoje, em centavos, ou `null` se não se sabe.
 */
export function avisoNoVermelho({ menor, primeiroNegativo }: MenorSaldo, hoje: Dia, noBanco: number | null): AvisoNoVermelho | null {
  if (primeiroNegativo === null) return null;
  if (noBanco !== null && noBanco < 0 && primeiroNegativo === hoje) {
    return menor.saldoCentavos < noBanco ? 'jaEstaEPiora' : 'jaEsta';
  }
  if (menor.data === hoje) return 'ficaHoje';
  return primeiroNegativo === menor.data ? 'fica' : 'entraEPiora';
}

/**
 * Quanto o saldo do aviso passa do cheque especial, ou 0 quando cabe nele. `null` quando o saldo não fica no vermelho ou
 * não há cheque especial.
 *
 * @param chequeEspecial a soma dos das contas, porque o dinheiro circula entre elas.
 */
export function foraDoChequeEspecial(m: MenorSaldo, hoje: Dia, noBanco: number | null, chequeEspecial: number): number | null {
  const aviso = avisoNoVermelho(m, hoje, noBanco);
  if (aviso === null || chequeEspecial <= 0) return null;
  const pior = aviso === 'jaEsta' && noBanco !== null ? noBanco : m.menor.saldoCentavos;
  return Math.max(0 - pior - chequeEspecial, 0);
}
