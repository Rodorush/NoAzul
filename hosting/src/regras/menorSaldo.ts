import { type Dia, fimDoMes, horizonte } from './dias.ts';
import type { Conta } from './modelos.ts';
import { type Movimento, projetar, type SaldoDoDia } from './saldoProjetado.ts';

/**
 * O menor saldo projetado de uma conta no período dos [MenoresSaldos].
 *
 * @property conta a conta, ou `null` para o total das contas do fluxo de caixa.
 * @property menor o menor saldo e o dia dele. No empate, vale o primeiro dia.
 * @property primeiroNegativo o primeiro dia em que o saldo fecha abaixo de zero, ou `null` se ele não fica
 * negativo. Vem antes do dia do [menor] quando a conta entra no vermelho e ainda piora.
 */
export type MenorSaldo = { conta: Conta | null; menor: SaldoDoDia; primeiroNegativo: Dia | null };

/**
 * O menor saldo de cada conta, de hoje até o fim do mês seguinte, que é até onde o previsto nasce.
 *
 * @property ate o último dia do período.
 * @property contas o de cada conta ativa do fluxo de caixa que já tem conferência.
 * @property total o de todas as contas do fluxo, com o que não tem conta, ou `null` sem nenhuma conferência.
 * @property noVermelho o que avisar: as contas que ficam no vermelho, a que entra primeiro antes. O total só
 * avisa quando nenhuma conta avisa, como no caso do lançamento sem conta, que não aparece em nenhuma delas.
 */
export type MenoresSaldos = { ate: Dia; contas: MenorSaldo[]; total: MenorSaldo | null; noVermelho: MenorSaldo[] };

/**
 * As formas do aviso da conta que fica no vermelho.
 * - `jaEsta`: o banco já mostra saldo negativo, e ele não piora.
 * - `jaEstaEPiora`: o banco já mostra saldo negativo, e ele ainda piora.
 * - `ficaHoje`: o banco mostra saldo, e o que falta pagar até hoje o deixa negativo.
 * - `fica`: o primeiro dia no vermelho é o do menor saldo.
 * - `entraEPiora`: entra no vermelho num dia e piora depois.
 */
export type AvisoNoVermelho = 'jaEsta' | 'jaEstaEPiora' | 'ficaHoje' | 'fica' | 'entraEPiora';

/**
 * Os menores saldos a partir de [hoje]. O previsto atrasado já entra no saldo de hoje, porque ainda vai sair
 * da conta.
 *
 * @param movimento dos lançamentos, os realizados com data depois das âncoras e os previstos de qualquer data.
 */
export function menoresSaldos(movimento: Movimento, hoje: Dia): MenoresSaldos {
  const ate = fimDoMes(horizonte(hoje));
  const menorDe = (conta: Conta | null): MenorSaldo | null => {
    const projecao = projetar(movimento, hoje, ate, conta?.id ?? null);
    if (projecao === null) return null;
    const primeiroNegativo = projecao.dias.find((dia) => dia.saldoCentavos < 0)?.data ?? null;
    return { conta, menor: projecao.menor, primeiroNegativo };
  };

  const contas = movimento.contas
    .filter((c) => c.fluxoDeCaixa && !c.arquivada)
    .map(menorDe)
    .filter((m) => m !== null);
  const total = menorDe(null);
  const negativas = contas
    .flatMap((m) => (m.primeiroNegativo === null ? [] : [{ m, dia: m.primeiroNegativo }]))
    .sort((a, b) => (a.dia === b.dia ? 0 : a.dia < b.dia ? -1 : 1))
    .map(({ m }) => m);
  const doTotal = total !== null && total.primeiroNegativo !== null ? [total] : [];
  return { ate, contas, total, noVermelho: negativas.length > 0 ? negativas : doTotal };
}

/**
 * O que o aviso diz da conta que fica no vermelho. O saldo de [hoje] já desconta o previsto do dia e o
 * atrasado, que o banco ainda não cobrou: a conta só "já está" no vermelho quando o banco mostra isso.
 *
 * @param noBanco o que se espera no banco hoje, em centavos, ou `null` se não se sabe.
 */
export function avisoNoVermelho({ menor, primeiroNegativo }: MenorSaldo, hoje: Dia, noBanco: number | null): AvisoNoVermelho {
  if (noBanco !== null && noBanco < 0 && primeiroNegativo === hoje) {
    return menor.saldoCentavos < noBanco ? 'jaEstaEPiora' : 'jaEsta';
  }
  if (menor.data === hoje) return 'ficaHoje';
  return primeiroNegativo === null || primeiroNegativo === menor.data ? 'fica' : 'entraEPiora';
}
