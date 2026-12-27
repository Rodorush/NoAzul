import { type Dia, maisDias } from './dias.ts';
import type { Conta } from './modelos.ts';
import { ancorasVigentes, contasDoFluxo, type Movimento, projetar } from './saldoProjetado.ts';

/**
 * Uma conta do fluxo de caixa na conferência.
 *
 * @property esperadoNoBanco o que se espera no banco hoje nessa conta: a âncora mais recente dela mais os
 * realizados da conta com data depois da âncora, até hoje. `null` antes da primeira conferência.
 * @property conferidaEm o dia da última conferência, o seguinte ao da âncora. `null` antes da primeira.
 */
export type ContaNaConferencia = { conta: Conta; esperadoNoBanco: number | null; conferidaEm: Dia | null };

/**
 * O saldo que se espera no banco hoje, conta a conta e no total. É o saldo projetado de hoje sem os previstos.
 *
 * @property contas as contas ativas do fluxo de caixa.
 * @property total o de todas as contas do fluxo de caixa e do que não tem conta, ou `null` sem nenhuma âncora.
 * @property conferidaEm o dia da conferência mais antiga entre as últimas de cada conta. Sem conta conferida,
 * o da âncora do caixa todo. `null` antes da primeira.
 * @property emDiasDiferentes se as últimas conferências das contas são de dias diferentes. A conta sem
 * conferência não conta.
 * @property contasSemConferencia quantas das [contas] ainda não têm conferência.
 */
export type Conferencia = {
  contas: ContaNaConferencia[];
  total: number | null;
  conferidaEm: Dia | null;
  emDiasDiferentes: boolean;
  contasSemConferencia: number;
};

/**
 * A conferência de [hoje].
 *
 * @param movimento dos lançamentos, os realizados com data depois das âncoras: os outros não mudam a conta.
 */
export function conferenciaDe(movimento: Movimento, hoje: Dia): Conferencia {
  const realizados = { ...movimento, lancamentos: movimento.lancamentos.filter((l) => l.status === 'realizado') };
  const esperado = (conta: string | null) => projetar(realizados, hoje, hoje, conta)?.final.saldoCentavos ?? null;
  const vigentes = ancorasVigentes(movimento.ancoras, contasDoFluxo(movimento.contas));
  const conferida = (conta: string | null): Dia | null => {
    const ancora = vigentes.get(conta);
    return ancora === undefined ? null : maisDias(ancora.data, 1);
  };

  const contas = movimento.contas
    .filter((c) => c.fluxoDeCaixa && !c.arquivada)
    .map((conta) => ({ conta, esperadoNoBanco: esperado(conta.id), conferidaEm: conferida(conta.id) }));
  const dias = [...new Set(contas.map((c) => c.conferidaEm).filter((dia) => dia !== null))].sort();
  return {
    contas,
    total: esperado(null),
    conferidaEm: dias[0] ?? conferida(null),
    emDiasDiferentes: dias.length > 1,
    contasSemConferencia: contas.filter((c) => c.conferidaEm === null).length,
  };
}

/** O que se espera no banco hoje na [conta], pelo id, ou no total, com `null`. `null` também sem conferência. */
export function noBanco(conferencia: Conferencia, conta: string | null): number | null {
  if (conta === null) return conferencia.total;
  return conferencia.contas.find((c) => c.conta.id === conta)?.esperadoNoBanco ?? null;
}
