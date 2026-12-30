import type { CasaNoDia } from './casaNoDia.ts';
import { somar } from './centavos.ts';
import type { Mes } from './dias.ts';
import { fluxoDoMes, type FluxoDoMes, type LinhaDoFluxo } from './fluxoDoMes.ts';
import type { Lancamento } from './modelos.ts';
import { podeMudar } from './previsto.ts';

/**
 * O caminho do saldo inicial ao final de um mês, no total do fluxo de caixa: o inicial, mais as receitas, menos as
 * despesas e mais o resto dá o final.
 *
 * @property transferenciasCentavos o que o resgate pôs no fluxo de caixa menos o que o aporte tirou.
 * @property primeiraConferenciaCentavos o que as contas conferidas pela primeira vez no meio do mês já tinham.
 * @property semLancamentoCentavos o que as conferências do mês encontraram e nenhum lançamento explica, positivo se
 * entrou dinheiro. Não é receita nem despesa: diminui conforme se lança o que falta.
 * @property foraDoSaldoCentavos o oposto do que se lançou sem mover o saldo, por não seguir conferência nenhuma: o
 * realizado de conta ainda sem conferência e o sem conta, quando não há a do caixa todo.
 */
export type Fechamento = {
  inicialCentavos: number;
  receitasCentavos: number;
  despesasCentavos: number;
  transferenciasCentavos: number;
  primeiraConferenciaCentavos: number;
  semLancamentoCentavos: number;
  foraDoSaldoCentavos: number;
  finalCentavos: number;
};

/**
 * Como um mês fecha. Cada um dos três soma tudo o que o anterior tem.
 *
 * @property realizado só com o que já aconteceu.
 * @property confirmado também com o previsto de valor confirmado.
 * @property projetado também com o que ainda pode mudar, como a conta de luz e a fatura aberta.
 * @property calculado se o saldo inicial é calculado, por não haver conferência antes do mês.
 */
export type FechamentoDoMes = Record<ColunaDoFechamento, Fechamento> & { calculado: boolean };

/** As colunas do quadro, na ordem em que uma inclui a outra. */
export const COLUNAS = ['realizado', 'confirmado', 'projetado'] as const;

export type ColunaDoFechamento = (typeof COLUNAS)[number];

/** Como o [mes] fecha, ou `null` sem nenhuma conferência até o fim dele. */
export function fechamentoDoMes(noDia: Pick<CasaNoDia, 'faturas' | 'movimento'>, mes: Mes): FechamentoDoMes | null {
  const fluxos = fluxosDoFechamento(noDia, mes);
  const [realizado, confirmado, projetado] = [fechar(fluxos.realizado), fechar(fluxos.confirmado), fechar(fluxos.projetado)];
  if (realizado === null || confirmado === null || projetado === null) return null;
  return { realizado, confirmado, projetado, calculado: fluxos.projetado.calculado };
}

/** O fluxo de caixa do [mes] em cada coluna do quadro, só com os lançamentos que contam nela. */
export function fluxosDoFechamento(
  { faturas, movimento }: Pick<CasaNoDia, 'faturas' | 'movimento'>,
  mes: Mes,
): Record<ColunaDoFechamento, FluxoDoMes> {
  const porId = new Map(faturas.map((f) => [f.id, f]));
  const soCom = (conta: (l: Lancamento) => boolean) => fluxoDoMes({ ...movimento, lancamentos: movimento.lancamentos.filter(conta) }, mes);
  return {
    realizado: soCom((l) => l.status === 'realizado'),
    confirmado: soCom((l) => !podeMudar(l, porId.get(l.id))),
    projetado: fluxoDoMes(movimento, mes),
  };
}

function fechar({ saldoAnterior, saldoFinal, linhas }: FluxoDoMes): Fechamento | null {
  if (saldoAnterior === null || saldoFinal === null) return null;
  const soma = (conta: (linha: LinhaDoFluxo) => boolean) => somar(linhas.filter(conta).map((linha) => linha.valor));
  const receitasCentavos = soma((l) => l.lancamento?.natureza === 'receita');
  const despesasCentavos = 0 - soma((l) => l.lancamento?.natureza === 'despesa' || l.lancamento?.natureza === 'fatura');
  const transferenciasCentavos = soma((l) => l.lancamento?.natureza === 'transferencia' && l.coluna !== 'entreContas');
  const primeiraConferenciaCentavos = soma((l) => l.coluna === 'primeiraConferencia');
  const semLancamentoCentavos = soma((l) => l.coluna === 'semLancamento');
  const noSaldo = receitasCentavos - despesasCentavos + transferenciasCentavos + primeiraConferenciaCentavos + semLancamentoCentavos;
  return {
    inicialCentavos: saldoAnterior,
    receitasCentavos,
    despesasCentavos,
    transferenciasCentavos,
    primeiraConferenciaCentavos,
    semLancamentoCentavos,
    foraDoSaldoCentavos: saldoFinal - saldoAnterior - noSaldo,
    finalCentavos: saldoFinal,
  };
}
