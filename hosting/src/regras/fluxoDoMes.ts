import { somar } from './centavos.ts';
import { type Dia, fimDoMes, maisDias, type Mes, mesDe } from './dias.ts';
import type { Ancora, Conta, Lancamento } from './modelos.ts';
import { ancorasVigentes, contasDoFluxo, efeitosNoCaixa, type Movimento, moveNoSaldo, projetar, type SaldoDoDia } from './saldoProjetado.ts';

/**
 * A coluna em que a linha cai: as quatro da planilha, pelo status e pelo sinal do valor, e a da transferência
 * entre contas do fluxo de caixa, que no total nem entra nem sai.
 */
export type Coluna = 'aReceber' | 'recebido' | 'aPagar' | 'pago' | 'entreContas';

/**
 * Um lançamento no fluxo de caixa do mês.
 *
 * @property valor o que a linha mostra: no total, o que o lançamento põe no fluxo de caixa ou tira dele, e numa
 * conta, o que ele move nela. Na `entreContas`, é o valor sem sinal.
 * @property saldo o saldo projetado depois da linha, ou `null` sem âncora de onde partir.
 * @property temPrevisto se há algum previsto dentro do [saldo], mesmo o atrasado: ele ainda é uma projeção.
 */
export type LinhaDeLancamento = { lancamento: Lancamento; valor: number; saldo: number | null; coluna: Coluna; temPrevisto: boolean };

/**
 * O que a conferência do dia [data] mudou no saldo, depois dos lançamentos do dia:
 *
 * - `semLancamento`, a diferença entre o conferido e o que os lançamentos explicam. Lançar o que falta, com data de
 *   até a conferência, a diminui.
 * - `primeiraConferencia`, o que as contas ainda sem conferência já tinham.
 */
export type LinhaDeConferencia = {
  lancamento: null;
  data: Dia;
  valor: number;
  saldo: number;
  coluna: 'semLancamento' | 'primeiraConferencia';
  temPrevisto: boolean;
};

export type LinhaDoFluxo = LinhaDeLancamento | LinhaDeConferencia;

/**
 * O fluxo de caixa de um mês, linha a linha, como a aba da planilha.
 *
 * O saldo parte do [saldoAnterior] e anda pelo que cada linha move. Da primeira conferência em diante, a última de
 * cada dia tem o saldo projetado do dia. Só não mudam o saldo a transferência entre contas do fluxo, no total, e o
 * realizado que não segue conferência nenhuma, como o sem conta quando não há a do caixa todo.
 *
 * A conferência de um mês seguinte não muda o saldo de um mês que já acabou, e o mês que acabou antes da primeira
 * fica sem saldo.
 *
 * @property conta a conta à vista, ou `null` para o total.
 * @property saldoAnterior o saldo final do mês anterior ou, no mês da primeira conferência, o que se calcula dela para
 * trás.
 * @property calculado se o [saldoAnterior] é calculado: o que faltou lançar até a primeira conferência fica dentro dele.
 * @property anteriorTemPrevisto se há um previsto de antes do mês dentro do [saldoAnterior].
 * @property linhas as que mexem no fluxo de caixa ou, numa conta, nela, em ordem de data. No mesmo dia, os créditos e
 * depois os débitos, para o saldo do meio do dia não ficar negativo à toa, cada grupo do menor valor para o maior. O
 * que vai de uma conta do fluxo para outra fica entre os dois, e a conferência, por último.
 */
export type FluxoDoMes = {
  mes: Mes;
  conta: string | null;
  saldoAnterior: number | null;
  calculado: boolean;
  anteriorTemPrevisto: boolean;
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
  const caixa = contasDoFluxo(movimento.contas);
  const doMes = linhasDoMes(movimento.lancamentos, mes, caixa, conta);
  const vigentesAte = (dia: Dia) => ancorasVigentes(ate(movimento.ancoras, dia), caixa, conta);
  const saldoEm = (dia: Dia) => projetar({ ...movimento, ancoras: ate(movimento.ancoras, dia) }, dia, dia, conta)?.final.saldoCentavos ?? 0;

  const conferidas = ate(movimento.ancoras, fimDoMes(mes)).filter((a) => ancorasVigentes([a], caixa, conta).size > 0);
  const dias = [...new Set(conferidas.map((a) => a.data))].sort();
  if (dias.length === 0) {
    const linhas = doMes.map((linha) => ({ ...linha, saldo: null, temPrevisto: false }));
    return { mes, conta, saldoAnterior: null, calculado: false, anteriorTemPrevisto: false, linhas, saldoFinal: null };
  }

  const [primeira] = dias;
  const daPrimeira = vigentesAte(primeira);
  /** Quanto [l] muda o saldo de antes dele. O que tem data de até a primeira conferência já está no saldo dela. */
  const move = (l: Lancamento) =>
    l.data > primeira ? moveNoSaldo(l, vigentesAte(maisDias(l.data, -1)), caixa, conta) : jaConferido(l, daPrimeira, caixa, conta);

  const vespera = maisDias(`${mes}-01`, -1);
  const calculado = primeira > vespera;
  const ateAPrimeira = doMes.filter((linha) => linha.lancamento.data <= primeira);
  const saldoAnterior = calculado
    ? saldoEm(primeira) - somar(ateAPrimeira.map((linha) => move(linha.lancamento)))
    : saldoEm(vespera);

  const anteriorTemPrevisto = temPrevistoAte(movimento, vespera, conta);

  let saldo = saldoAnterior;
  let temPrevisto = anteriorTemPrevisto;
  const linhas: LinhaDoFluxo[] = [];
  const acertar = (data: Dia, valor: number, coluna: LinhaDeConferencia['coluna']) => {
    if (valor === 0) return;
    saldo += valor;
    linhas.push({ lancamento: null, data, valor, saldo, coluna, temPrevisto });
  };
  const aConferir = dias.filter((dia) => dia > vespera && dia > primeira);
  for (const dia of [...new Set([...doMes.map((linha) => linha.lancamento.data), ...aConferir])].sort()) {
    for (const linha of doMes.filter((l) => l.lancamento.data === dia)) {
      const movido = move(linha.lancamento);
      saldo += movido;
      temPrevisto ||= linha.lancamento.status === 'previsto' && movido !== 0;
      linhas.push({ ...linha, saldo, temPrevisto });
    }
    if (!aConferir.includes(dia)) continue;
    const antes = vigentesAte(maisDias(dia, -1));
    const novas = conferidas.filter((a) => a.data === dia && ehPrimeira(a, antes, conferidas));
    acertar(dia, somar(novas.map((a) => trazido(a, jaMovido(movimento.lancamentos, a, antes, caixa)))), 'primeiraConferencia');
    acertar(dia, saldoEm(dia) - saldo, 'semLancamento');
  }
  return { mes, conta, saldoAnterior, calculado, anteriorTemPrevisto, linhas, saldoFinal: saldo };
}

/**
 * O saldo no fim do dia [data].
 *
 * @property temPrevisto se há algum previsto dentro dele, mesmo o atrasado.
 */
export type SaldoNoFim = SaldoDoDia & { temPrevisto: boolean };

/**
 * O saldo no fim do [mes], sem as linhas: o mesmo `saldoFinal` do [fluxoDoMes], com os mesmos parâmetros. `null` sem
 * âncora até lá.
 */
export function saldoNoFim(movimento: Movimento, mes: Mes, conta: string | null = null): SaldoNoFim | null {
  const fim = fimDoMes(mes);
  const projecao = projetar({ ...movimento, ancoras: ate(movimento.ancoras, fim) }, fim, fim, conta);
  return projecao && { ...projecao.final, temPrevisto: temPrevistoAte(movimento, fim, conta) };
}

/** O saldo do fim do mês anterior, de onde o [fluxo] parte, ou `null` sem âncora até o fim do mês. */
export function anteriorDe({ mes, saldoAnterior, anteriorTemPrevisto }: FluxoDoMes): SaldoNoFim | null {
  if (saldoAnterior === null) return null;
  return { data: maisDias(`${mes}-01`, -1), saldoCentavos: saldoAnterior, temPrevisto: anteriorTemPrevisto };
}

/** Se o saldo do fim do dia [data] é uma projeção: tem previsto dentro, ou é de um dia que ainda não acabou. */
export function ehProjecao({ data, temPrevisto }: SaldoNoFim, hoje: Dia): boolean {
  return temPrevisto || data >= hoje;
}

/**
 * Se o saldo do fim do mês só repete o de hoje no banco: é o mesmo valor, sem previsto dentro. Com previsto, o valor
 * igual é de entradas e saídas que se anulam, e o saldo ainda vai mudar.
 */
export function repeteOHoje({ saldoCentavos, temPrevisto }: SaldoNoFim, hojeNoBanco: number): boolean {
  return !temPrevisto && saldoCentavos === hojeNoBanco;
}

/** Se algum previsto com data de até [dia] move o saldo, no total ou na [conta]. */
function temPrevistoAte({ lancamentos, contas }: Movimento, dia: Dia, conta: string | null): boolean {
  const caixa = contasDoFluxo(contas);
  // O previsto move o saldo com qualquer data, e por isso não precisa das âncoras.
  return lancamentos.some((l) => l.status === 'previsto' && l.data <= dia && moveNoSaldo(l, new Map(), caixa, conta) !== 0);
}

/** Os lançamentos do [mes] que mexem no fluxo de caixa ou na [conta], na ordem das linhas e ainda sem o saldo. */
function linhasDoMes(lancamentos: readonly Lancamento[], mes: Mes, caixa: ReadonlySet<string>, conta: string | null) {
  return lancamentos
    .filter((l) => mesDe(l.data) === mes)
    .flatMap((lancamento) => {
      const vista = conta === null ? noTotal(lancamento, caixa) : naConta(lancamento, conta);
      return vista === null ? [] : [{ lancamento, ...vista }];
    })
    .sort((a, b) => {
      if (a.lancamento.data !== b.lancamento.data) return a.lancamento.data < b.lancamento.data ? -1 : 1;
      return grupoNoDia(a) - grupoNoDia(b) || Math.abs(a.valor) - Math.abs(b.valor);
    });
}

/** O lugar da linha entre as do mesmo dia: o crédito, o que vai de uma conta do fluxo para outra e o débito. */
function grupoNoDia({ valor, coluna }: Vista): number {
  if (coluna === 'entreContas') return 1;
  return valor > 0 ? 0 : 2;
}

/**
 * Quanto [l], com data de até a primeira conferência, pesa no saldo dela. A do que não tem conta não se sabe, e ele
 * conta: o dinheiro saiu de alguma das conferidas.
 */
function jaConferido(l: Lancamento, vigentes: ReturnType<typeof ancorasVigentes>, caixa: ReadonlySet<string>, conta: string | null): number {
  const pesam = efeitosNoCaixa(l, caixa)
    .filter((efeito) => conta === null || efeito.conta === conta)
    .filter((efeito) => l.status === 'previsto' || efeito.conta === null || vigentes.has(efeito.conta) || vigentes.has(null));
  return somar(pesam.map((efeito) => efeito.valor));
}

/**
 * Se [ancora] é a primeira de uma conta. Não é quando a do caixa todo veio de uma conferência de campo único, sem a de
 * conta nenhuma no mesmo dia: o saldo das contas já estava nela.
 */
function ehPrimeira({ conta }: Ancora, antes: ReturnType<typeof ancorasVigentes>, conferidas: readonly Ancora[]): boolean {
  if (conta === null || antes.has(conta)) return false;
  const doCaixaTodo = antes.get(null);
  return doCaixaTodo === undefined || conferidas.some((a) => a.conta !== null && a.data === doCaixaTodo.data);
}

/**
 * O que a conta já tinha antes da primeira conferência dela, fora o [movido] pelos lançamentos. A que tem menos do que
 * eles puseram nela não trouxe nada: o resto é o que falta lançar.
 */
function trazido({ valorCentavos }: Ancora, movido: number): number {
  return movido === 0 ? valorCentavos : Math.max(0, valorCentavos - movido);
}

/** O que os realizados já moveram na conta de [ancora] até o dia dela, seguindo a do caixa todo. */
function jaMovido(
  lancamentos: readonly Lancamento[],
  { conta, data }: Ancora,
  antes: ReturnType<typeof ancorasVigentes>,
  caixa: ReadonlySet<string>,
): number {
  const doCaixaTodo = antes.get(null);
  if (doCaixaTodo === undefined) return 0;
  const realizados = lancamentos.filter((l) => l.status === 'realizado' && l.data > doCaixaTodo.data && l.data <= data);
  const nela = realizados.flatMap((l) => efeitosNoCaixa(l, caixa)).filter((efeito) => efeito.conta === conta);
  return somar(nela.map((efeito) => efeito.valor));
}

/**
 * O dia depois do qual o fluxo do [mes] precisa dos realizados, além dos do mês: o da âncora mais antiga entre as que
 * o saldo do fim do mês anterior usa ou, sem nenhuma, entre as do [mes]. `null` sem âncora até o fim dele.
 */
export function desde(ancoras: readonly Ancora[], contas: readonly Conta[], mes: Mes): Dia | null {
  const caixa = contasDoFluxo(contas);
  const maisAntiga = (fim: Dia) => [...ancorasVigentes(ate(ancoras, fim), caixa).values()].map((a) => a.data).sort()[0];
  return maisAntiga(maisDias(`${mes}-01`, -1)) ?? maisAntiga(fimDoMes(mes)) ?? null;
}

const ate = (ancoras: readonly Ancora[], dia: Dia): Ancora[] => ancoras.filter((a) => a.data <= dia);

type Vista = Pick<LinhaDeLancamento, 'valor' | 'coluna'>;

/**
 * O que [l] mostra no total, ou `null` se ele não mexe em conta do fluxo. As duas pontas no fluxo se anulam, e o valor
 * vai sem sinal.
 */
function noTotal(l: Lancamento, caixa: ReadonlySet<string>): Vista | null {
  const efeitos = efeitosNoCaixa(l, caixa);
  if (efeitos.length === 2) return { valor: Math.abs(l.valorCentavos), coluna: 'entreContas' };
  if (efeitos.length === 0) return null;
  const { valor } = efeitos[0];
  return { valor, coluna: colunaDe(l, valor) };
}

/** O que [l] mostra na [conta]: o que ele move nela. `null` se ele não mexe nela. */
function naConta(l: Lancamento, conta: string): Vista | null {
  const sai = l.conta === conta;
  const chega = l.natureza === 'transferencia' && l.contraConta === conta;
  if (!sai && !chega) return null;
  const valor = (sai ? l.valorCentavos : 0) - (chega ? l.valorCentavos : 0);
  return { valor, coluna: colunaDe(l, valor) };
}

/** Só a fatura que os estornos zeraram tem valor zero, e ela continua entre as saídas. */
function colunaDe(l: Lancamento, valor: number): Coluna {
  if (l.status === 'previsto') return valor <= 0 ? 'aPagar' : 'aReceber';
  return valor <= 0 ? 'pago' : 'recebido';
}
