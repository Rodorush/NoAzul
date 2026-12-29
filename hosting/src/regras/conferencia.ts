import { somar } from './centavos.ts';
import { type Dia, maisDias } from './dias.ts';
import type { Ancora, Conta, Lancamento } from './modelos.ts';
import { ancorasVigentes, contasDoFluxo, efeitosNoCaixa, type Movimento, projetar } from './saldoProjetado.ts';

/**
 * Uma conta do fluxo de caixa na conferência.
 *
 * @property esperadoNoBanco o que se espera no banco hoje nessa conta: a âncora mais recente dela mais os
 * realizados da conta com data depois da âncora, até hoje. `null` antes da primeira conferência.
 * @property conferidaEm o dia da última conferência, o seguinte ao da âncora. `null` antes da primeira.
 * @property movidoHoje o que os realizados com data de hoje movem na conta.
 */
export type ContaNaConferencia = { conta: Conta; esperadoNoBanco: number | null; conferidaEm: Dia | null; movidoHoje: number };

/**
 * A conferência do saldo no dia [hoje], conta a conta: o casal informa o saldo de cada conta no banco, vê a
 * diferença para o que se espera e grava as âncoras, de todas as contas ([novasAncoras]) ou de uma só
 * ([novaAncora]).
 *
 * A âncora vale no fim do dia dela, e o realizado com data até esse dia já está nela. Por isso a conferência a
 * grava no fim de ontem: o saldo informado menos o que os realizados de hoje movem na conta. Assim o realizado
 * de hoje entra no saldo, lançado antes ou depois da conferência.
 *
 * O lançamento sem conta segue a âncora do caixa todo, que só a conferência de todas grava. A de uma conta não
 * diz se ele já está no saldo das outras, e ele segue no [total] até ganhar a conta: são os
 * [realizadosSemConta].
 *
 * @property contas as contas ativas do fluxo de caixa.
 * @property total o que se espera hoje em todas as contas do fluxo de caixa e no que não tem conta: o saldo
 * projetado de hoje sem os previstos. `null` sem nenhuma âncora.
 * @property conferidaEm o dia da conferência mais antiga entre as últimas de cada conta. Sem conta conferida,
 * o da âncora do caixa todo. `null` antes da primeira.
 * @property emDiasDiferentes se as últimas conferências das contas são de dias diferentes. A conta sem
 * conferência não conta.
 * @property contasSemConferencia quantas das [contas] ainda não têm conferência.
 * @property semConta a parte do [total] que segue a âncora do caixa todo, como o realizado sem conta desde a
 * última conferência de todas.
 * @property realizadosSemConta os realizados sem conta, até hoje, que a última conferência de todas não cobriu,
 * em ordem de data. Antes da primeira, só os de hoje: o de até ontem não entra em saldo nenhum. Os do dia dela
 * ficam de fora quando somam o que ela descontou: com a conta, eles deixariam resto no [total].
 * @property movidoHojeSemAncora o que os realizados de hoje movem fora das contas que terão âncora própria
 * depois da conferência de todas.
 */
export type Conferencia = {
  hoje: Dia;
  contas: ContaNaConferencia[];
  total: number | null;
  conferidaEm: Dia | null;
  emDiasDiferentes: boolean;
  contasSemConferencia: number;
  semConta: number;
  realizadosSemConta: Lancamento[];
  movidoHojeSemAncora: number;
};

/**
 * Quanto se pode gastar hoje na conta contando o cheque especial, negativo se ela já passou dele. `null` sem âncora ou sem
 * cheque especial.
 */
export function disponivel({ conta: { chequeEspecialCentavos }, esperadoNoBanco }: ContaNaConferencia): number | null {
  return chequeEspecialCentavos === null || esperadoNoBanco === null ? null : esperadoNoBanco + chequeEspecialCentavos;
}

/** A soma dos cheques especiais das contas da conferência, ou 0 sem nenhum. */
export function chequeEspecialDe({ contas }: Conferencia): number {
  return somar(contas.map(({ conta }) => conta.chequeEspecialCentavos ?? 0));
}

/** O saldo informado no banco em cada conta, pelo id, em centavos, com sinal. */
export type Saldos = ReadonlyMap<string, number>;

/**
 * A conferência de [hoje].
 *
 * @param movimento dos lançamentos, os realizados com data depois das âncoras: os outros não mudam a conta.
 */
export function conferenciaDe(movimento: Movimento, hoje: Dia): Conferencia {
  const realizados = movimento.lancamentos.filter((l) => l.status === 'realizado' && l.data <= hoje);
  const caixa = contasDoFluxo(movimento.contas);
  const vigentes = ancorasVigentes(movimento.ancoras, caixa);
  const esperado = (conta: string | null) =>
    projetar({ ...movimento, lancamentos: realizados }, hoje, hoje, conta)?.final.saldoCentavos ?? null;
  const conferida = (conta: string | null): Dia | null => {
    const ancora = vigentes.get(conta);
    return ancora === undefined ? null : maisDias(ancora.data, 1);
  };
  const efeitos = realizados.flatMap((l) => efeitosNoCaixa(l, caixa).map((efeito) => ({ ...efeito, data: l.data })));
  const movido = (dia: Dia, vale: (conta: string | null) => boolean) =>
    somar(efeitos.filter((e) => e.data === dia && vale(e.conta)).map((e) => e.valor));

  const contas = movimento.contas
    .filter((c) => c.fluxoDeCaixa && !c.arquivada)
    .map((conta) => ({
      conta,
      esperadoNoBanco: esperado(conta.id),
      conferidaEm: conferida(conta.id),
      movidoHoje: movido(hoje, (c) => c === conta.id),
    }));
  const dias = [...new Set(contas.map((c) => c.conferidaEm).filter((dia) => dia !== null))].sort();
  const total = esperado(null);
  const conferidas = [...vigentes.keys()].filter((conta) => conta !== null);
  // Depois de gravar, terão âncora própria as contas ativas e as que já tinham.
  const comAncora = new Set<string | null>([...contas.map((c) => c.conta.id), ...conferidas]);

  const doCaixaTodo = vigentes.get(null);
  const jaCoberto = doCaixaTodo?.data ?? maisDias(hoje, -1);
  // O dia da última conferência de todas, se os sem conta dele são os que ela já descontou.
  const diaDela = conferida(null);
  const descontado = doCaixaTodo?.valorCentavos ?? 0;
  const descontou = diaDela !== null && descontado !== 0 && movido(diaDela, (c) => c === null) + descontado === 0;

  return {
    hoje,
    contas,
    total,
    conferidaEm: dias[0] ?? diaDela,
    emDiasDiferentes: dias.length > 1,
    contasSemConferencia: contas.filter((c) => c.conferidaEm === null).length,
    semConta: total === null ? 0 : total - somar(conferidas.map((conta) => esperado(conta) ?? 0)),
    realizadosSemConta: realizados
      .filter((l) => l.conta === null && l.data > jaCoberto && !(descontou && l.data === diaDela))
      .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0)),
    movidoHojeSemAncora: movido(hoje, (c) => !comAncora.has(c)),
  };
}

/**
 * A conferência só da [conta], esteja ou não no fluxo de caixa: para ela, é como se fosse a única da casa. É assim que se
 * confere a conta fora do fluxo, que não entra na de todas ([conferenciaDe]).
 */
export function conferenciaDaConta({ ancoras, lancamentos }: Pick<Movimento, 'ancoras' | 'lancamentos'>, conta: Conta, hoje: Dia): Conferencia {
  const sozinha = conferenciaDe(
    {
      contas: [{ ...conta, fluxoDeCaixa: true, arquivada: false }],
      ancoras: ancoras.filter((a) => a.conta === conta.id),
      lancamentos: lancamentos.filter((l) => l.conta === conta.id || l.contraConta === conta.id),
    },
    hoje,
  );
  return { ...sozinha, contas: sozinha.contas.map((c) => ({ ...c, conta })) };
}

/** O [saldo] informado menos o que se espera na conta: o que falta lançar ou marcar com ✓. `null` sem âncora. */
export function diferenca({ esperadoNoBanco }: ContaNaConferencia, saldo: number): number | null {
  return esperadoNoBanco === null ? null : saldo - esperadoNoBanco;
}

/**
 * A soma dos [saldos] informados menos o total. `null` se falta o saldo de alguma conta, se alguma ainda não tem
 * âncora, porque o total não tem o saldo dela, ou sem total.
 */
export function diferencaTotal({ total, contas, contasSemConferencia }: Conferencia, saldos: Saldos): number | null {
  const informados = contas.map((c) => saldos.get(c.conta.id)).filter((saldo) => saldo !== undefined);
  if (total === null || contasSemConferencia > 0 || informados.length < contas.length) return null;
  return somar(informados) - total;
}

/**
 * A âncora que a conferência só da [conta] grava, para o [saldo] informado hoje. As das outras contas e a do
 * caixa todo ficam como estão.
 */
export function novaAncora({ hoje }: Conferencia, { conta, movidoHoje }: ContaNaConferencia, saldo: number): Ancora {
  return { conta: conta.id, data: maisDias(hoje, -1), valorCentavos: saldo - movidoHoje };
}

/**
 * As âncoras que a conferência de todas as contas grava: uma por conta e a do caixa todo, que guarda o oposto
 * do que os realizados de hoje sem âncora própria movem. O sem conta de até ontem já está nos saldos informados,
 * e o de hoje em diante entra no total.
 *
 * @returns `null` se falta o saldo de alguma conta.
 */
export function novasAncoras(conferencia: Conferencia, saldos: Saldos): Ancora[] | null {
  const novas: Ancora[] = [];
  for (const conta of conferencia.contas) {
    const saldo = saldos.get(conta.conta.id);
    if (saldo === undefined) return null;
    novas.push(novaAncora(conferencia, conta, saldo));
  }
  // Pela subtração, porque o oposto do zero seria −0, que o Firestore grava como fração e a regra dele recusa.
  return [...novas, { conta: null, data: maisDias(conferencia.hoje, -1), valorCentavos: 0 - conferencia.movidoHojeSemAncora }];
}
