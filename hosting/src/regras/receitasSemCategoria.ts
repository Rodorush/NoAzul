import type { Conta, Lancamento } from './modelos.ts';
import { contasDoFluxo, mexeNoFluxo } from './saldoProjetado.ts';
import { recentesPrimeiro } from './sugestaoDeCategoria.ts';

/**
 * As receitas que esperam uma categoria na caixa de entrada, de qualquer data e origem, a mais nova primeiro. Elas já
 * estão lançadas: o que falta é só dizer de onde o dinheiro veio.
 *
 * Só entra a que aconteceu e que o relatório soma: a prevista ainda se muda na recorrência, e a de uma conta fora do
 * fluxo de caixa, como o cashback numa subconta, não aparece em relatório nenhum.
 */
export function receitasSemCategoria(lancamentos: readonly Lancamento[], contas: readonly Conta[]): Lancamento[] {
  const caixa = contasDoFluxo(contas);
  return lancamentos
    .filter((l) => l.natureza === 'receita' && l.status === 'realizado' && l.categoria === null && mexeNoFluxo(l, caixa))
    .sort(recentesPrimeiro);
}
