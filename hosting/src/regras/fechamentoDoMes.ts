import type { CasaNoDia } from './casaNoDia.ts';
import { somar } from './centavos.ts';
import type { Mes } from './dias.ts';
import { fluxoDoMes, type FluxoDoMes, type LinhaDoFluxo } from './fluxoDoMes.ts';
import { podeMudar } from './previsto.ts';

/**
 * O caminho do saldo inicial ao final de um mês, no total do fluxo de caixa: o inicial, mais as receitas, menos as
 * despesas e mais o resto dá o final.
 *
 * @property transferenciasCentavos o que o resgate pôs no fluxo de caixa menos o que o aporte tirou.
 * @property primeiraConferenciaCentavos o saldo das contas conferidas pela primeira vez no meio do mês.
 * @property semLancamentoCentavos o que as conferências do mês encontraram e nenhum lançamento explica, positivo se
 * entrou dinheiro. Não é receita nem despesa: diminui conforme se lança o que falta.
 */
export type Fechamento = {
  inicialCentavos: number;
  receitasCentavos: number;
  despesasCentavos: number;
  transferenciasCentavos: number;
  primeiraConferenciaCentavos: number;
  semLancamentoCentavos: number;
  finalCentavos: number;
};

/**
 * Como um mês fecha.
 *
 * @property real só com o que já aconteceu e o previsto de valor confirmado.
 * @property projetado também com o que ainda pode mudar, como a conta de luz e a fatura aberta.
 * @property calculado se o saldo inicial é calculado, por não haver conferência antes do mês.
 */
export type FechamentoDoMes = { real: Fechamento; projetado: Fechamento; calculado: boolean };

/** Como o [mes] fecha, ou `null` sem nenhuma conferência até o fim dele. */
export function fechamentoDoMes({ faturas, movimento }: Pick<CasaNoDia, 'faturas' | 'movimento'>, mes: Mes): FechamentoDoMes | null {
  const porId = new Map(faturas.map((f) => [f.id, f]));
  const certos = movimento.lancamentos.filter((l) => !podeMudar(l, porId.get(l.id)));
  const fluxo = fluxoDoMes(movimento, mes);
  const real = fechar(fluxoDoMes({ ...movimento, lancamentos: certos }, mes));
  const projetado = fechar(fluxo);
  return real === null || projetado === null ? null : { real, projetado, calculado: fluxo.calculado };
}

function fechar({ saldoAnterior, saldoFinal, linhas }: FluxoDoMes): Fechamento | null {
  if (saldoAnterior === null || saldoFinal === null) return null;
  const soma = (conta: (linha: LinhaDoFluxo) => boolean) => somar(linhas.filter(conta).map((linha) => linha.valor));
  const receitasCentavos = soma((l) => l.lancamento?.natureza === 'receita');
  const despesasCentavos = 0 - soma((l) => l.lancamento?.natureza === 'despesa' || l.lancamento?.natureza === 'fatura');
  const transferenciasCentavos = soma((l) => l.lancamento?.natureza === 'transferencia' && l.coluna !== 'entreContas');
  const primeiraConferenciaCentavos = soma((l) => l.coluna === 'primeiraConferencia');
  const explicado = receitasCentavos - despesasCentavos + transferenciasCentavos + primeiraConferenciaCentavos;
  return {
    inicialCentavos: saldoAnterior,
    receitasCentavos,
    despesasCentavos,
    transferenciasCentavos,
    primeiraConferenciaCentavos,
    // O resto, e não a soma das linhas dela: o realizado que não segue conferência nenhuma também fica sem explicação.
    semLancamentoCentavos: saldoFinal - saldoAnterior - explicado,
    finalCentavos: saldoFinal,
  };
}
