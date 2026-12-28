import { type Dia, fimDoMes, maisDias, type Mes, mesDe } from './dias.ts';
import type { Ancora, Conta, Lancamento } from './modelos.ts';
import { ancorasVigentes, contasDoFluxo, type Movimento, moveNoSaldo, projetar } from './saldoProjetado.ts';

/** A coluna da planilha em que a linha cai, pelo status e pelo sinal do valor. */
export type Coluna = 'aReceber' | 'recebido' | 'aPagar' | 'pago';

/**
 * Uma linha do fluxo de caixa do mês.
 *
 * @property valor o que a linha mostra: no total, o valor do lançamento, e numa conta, o que ele move nela.
 * Na transferência que chega à conta, é o contrário do valor do lançamento.
 * @property saldo o saldo projetado depois da linha, ou `null` sem âncora de onde partir.
 */
export type LinhaDoFluxo = { lancamento: Lancamento; valor: number; saldo: number | null; coluna: Coluna };

/**
 * O fluxo de caixa de um mês, linha a linha, como a aba da planilha.
 *
 * O saldo parte do [saldoAnterior] e anda pelo que cada linha move no saldo projetado. Por isso algumas linhas
 * mostram o valor e não mudam o saldo: o realizado com data até a âncora, a transferência entre contas do
 * fluxo, no total, e a linha de conta fora do fluxo de caixa. A última linha de cada dia tem o saldo projetado
 * do dia.
 *
 * O mês parte das âncoras de até o fim dele: a conferência de um mês seguinte não muda o saldo de um mês que
 * já acabou, e o mês que acabou antes da primeira conferência fica sem saldo.
 *
 * @property conta a conta à vista, ou `null` para o total.
 * @property linhas em ordem de data. No mesmo dia, as entradas vêm antes das saídas, para o saldo do meio do
 * dia não ficar negativo à toa.
 */
export type FluxoDoMes = {
  mes: Mes;
  conta: string | null;
  saldoAnterior: number | null;
  linhas: LinhaDoFluxo[];
  saldoFinal: number | null;
};

/**
 * O fluxo de caixa do [mes].
 *
 * @param movimento as âncoras de qualquer data e, dos lançamentos, os do [mes] e todos os que movem o saldo
 * antes dele: os realizados com data depois do [desde] e os previstos de qualquer data.
 * @param conta o id de uma conta do fluxo de caixa, ou `null` para o total delas.
 */
export function fluxoDoMes(movimento: Movimento, mes: Mes, conta: string | null = null): FluxoDoMes {
  const doMes = { ...movimento, ancoras: ateOFim(movimento.ancoras, mes) };
  const caixa = contasDoFluxo(movimento.contas);
  const vigentes = ancorasVigentes(doMes.ancoras, caixa, conta);
  const vespera = maisDias(`${mes}-01`, -1);
  const saldoAnterior = projetar(doMes, vespera, vespera, conta)?.final.saldoCentavos ?? null;

  let saldo = saldoAnterior;
  const linhas = movimento.lancamentos
    .filter((l) => mesDe(l.data) === mes)
    .flatMap((lancamento) => {
      const valor = valorNaVista(lancamento, conta);
      return valor === null ? [] : [{ lancamento, valor }];
    })
    .sort((a, b) => {
      if (a.lancamento.data !== b.lancamento.data) return a.lancamento.data < b.lancamento.data ? -1 : 1;
      return Number(a.valor <= 0) - Number(b.valor <= 0);
    })
    .map(({ lancamento, valor }) => {
      if (saldo !== null) saldo += moveNoSaldo(lancamento, vigentes, caixa, conta);
      return { lancamento, valor, saldo, coluna: colunaDe(lancamento, valor) };
    });
  return { mes, conta, saldoAnterior, linhas, saldoFinal: saldo };
}

/**
 * O dia depois do qual o fluxo do [mes] precisa dos realizados: o da âncora mais antiga entre as que ele usa.
 * `null` sem âncora até o fim do [mes].
 */
export function desde(ancoras: readonly Ancora[], contas: readonly Conta[], mes: Mes): Dia | null {
  const datas = [...ancorasVigentes(ateOFim(ancoras, mes), contasDoFluxo(contas)).values()].map((a) => a.data);
  return datas.sort()[0] ?? null;
}

function ateOFim(ancoras: readonly Ancora[], mes: Mes): Ancora[] {
  const fim = fimDoMes(mes);
  return ancoras.filter((a) => a.data <= fim);
}

/** O valor que [l] mostra: no total, o dele, e na [conta], o que ele move nela. `null` se ele não mexe nela. */
function valorNaVista(l: Lancamento, conta: string | null): number | null {
  if (conta === null) return l.valorCentavos;
  const naConta = l.conta === conta;
  const chega = l.natureza === 'transferencia' && l.contraConta === conta;
  if (!naConta && !chega) return null;
  return (naConta ? l.valorCentavos : 0) - (chega ? l.valorCentavos : 0);
}

/** Só a fatura que os estornos zeraram tem valor zero, e ela continua entre as saídas. */
function colunaDe(l: Lancamento, valor: number): Coluna {
  if (l.status === 'previsto') return valor <= 0 ? 'aPagar' : 'aReceber';
  return valor <= 0 ? 'pago' : 'recebido';
}
