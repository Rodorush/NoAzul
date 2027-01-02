import { somar } from './centavos.ts';
import { type ContaNaConferencia, conferenciaDaConta, conferenciaDe } from './conferencia.ts';
import type { Dia } from './dias.ts';
import type { Movimento } from './saldoProjetado.ts';

/**
 * O patrimônio da casa num dia: o saldo de todas as contas, dentro e fora do fluxo de caixa, só com o que já foi
 * realizado. A fatura do cartão e o cheque especial não entram.
 *
 * O saldo de cada conta é o da conferência dela. A conta que ainda não tem conferência não tem saldo, e o [total] não a
 * conta.
 *
 * @property contas as ativas, com ou sem saldo, e a arquivada que ainda tem algum, na ordem em que vieram.
 * @property semConta a parte do [noFluxo] que não está em conta nenhuma, como na conferência.
 * @property noFluxo o saldo das contas do fluxo de caixa, com o [semConta]. `null` sem nenhuma conferência dele.
 * @property foraDoFluxo o saldo das outras. `null` sem nenhuma conferida.
 * @property total a soma das [contas] com o [semConta]. `null` sem nenhuma conferência.
 * @property semConferencia quantas das [contas] ainda não têm conferência.
 */
export type Patrimonio = {
  contas: ContaNaConferencia[];
  semConta: number;
  noFluxo: number | null;
  foraDoFluxo: number | null;
  total: number | null;
  semConferencia: number;
};

/** O patrimônio de [hoje]. */
export function patrimonioDe(movimento: Movimento, hoje: Dia): Patrimonio {
  const { total: noFluxo, semConta } = conferenciaDe(movimento, hoje);
  const contas = movimento.contas
    .flatMap((conta) => conferenciaDaConta(movimento, conta, hoje).contas)
    .filter(({ conta, esperadoNoBanco }) => !conta.arquivada || (esperadoNoBanco ?? 0) !== 0);
  const foraDoFluxo = somaDosSaldos(contas.filter(({ conta }) => !conta.fluxoDeCaixa));
  return {
    contas,
    semConta,
    noFluxo,
    foraDoFluxo,
    total: noFluxo === null && foraDoFluxo === null ? null : somar([noFluxo ?? 0, foraDoFluxo ?? 0]),
    semConferencia: contas.filter((c) => c.conferidaEm === null).length,
  };
}

/** A soma dos saldos das [contas], ou `null` se nenhuma tem um. */
export function somaDosSaldos(contas: readonly ContaNaConferencia[]): number | null {
  const saldos = contas.flatMap(({ esperadoNoBanco }) => esperadoNoBanco ?? []);
  return saldos.length === 0 ? null : somar(saldos);
}
