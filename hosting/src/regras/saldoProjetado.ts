import { somar } from './centavos.ts';
import { type Dia, maisDias } from './dias.ts';
import type { Ancora, Conta, Lancamento } from './modelos.ts';

/** O saldo projetado ao fim do dia [data]. */
export type SaldoDoDia = { data: Dia; saldoCentavos: number };

/**
 * O saldo projetado de cada dia de um período, em ordem de data.
 *
 * @property final o do último dia.
 * @property menor o menor do período. No empate, vale o primeiro dia: é quando o dinheiro aperta.
 */
export type Projecao = { dias: SaldoDoDia[]; final: SaldoDoDia; menor: SaldoDoDia };

/**
 * O que move o saldo da casa.
 *
 * @property lancamentos os da casa e as faturas ainda não gravadas, sem id repetido.
 * @property contas as da casa, arquivadas incluídas: é por elas que se sabe o que está no fluxo de caixa.
 */
export type Movimento = {
  ancoras: readonly Ancora[];
  lancamentos: readonly Lancamento[];
  contas: readonly Conta[];
};

/** As âncoras que valem, pelo id da conta. A do caixa todo fica na chave `null`. */
type Vigentes = ReadonlyMap<string | null, Ancora>;

/**
 * Projeta o saldo do fim de cada dia, de [inicio] a [fim]. O que tem data antes de [inicio] já entra no saldo
 * do primeiro dia.
 *
 * Vale a âncora mais recente de cada conta do fluxo e a mais recente do caixa todo. O lançamento segue a
 * âncora da conta dele. Sem conta, ou numa conta sem âncora própria, ele segue a do caixa todo.
 * - O previsto entra na data dele, mesmo o atrasado, de antes da âncora.
 * - O realizado entra só com data depois da âncora que ele segue, porque até ela ele já está no saldo
 *   conferido. Sem âncora a seguir, fica de fora.
 * - A transferência move o valor na conta dela e o contrário na contraConta, quando esta é do fluxo.
 *
 * Com uma [conta], o saldo é só o dela: a âncora do caixa todo e o lançamento sem conta ficam de fora.
 *
 * @param conta o id de uma conta do fluxo de caixa, ou `null` para o total delas.
 * @returns `null` sem âncora de onde partir: no total, sem nenhuma, e numa conta, sem a dela ou com ela fora
 * do fluxo de caixa.
 */
export function projetar(movimento: Movimento, inicio: Dia, fim: Dia, conta: string | null = null): Projecao | null {
  if (fim < inicio) throw new RangeError('o fim vem antes do início');
  const caixa = contasDoFluxo(movimento.contas);
  const vigentes = ancorasVigentes(movimento.ancoras, caixa, conta);
  if (vigentes.size === 0) return null;

  let saldoCentavos = somar([...vigentes.values()].map((a) => a.valorCentavos));
  const porDia = new Map<Dia, number>();
  for (const l of movimento.lancamentos) {
    const valor = moveNoSaldo(l, vigentes, caixa, conta);
    if (l.data < inicio) saldoCentavos += valor;
    else porDia.set(l.data, (porDia.get(l.data) ?? 0) + valor);
  }

  const dias: SaldoDoDia[] = [];
  for (let data = inicio; data <= fim; data = maisDias(data, 1)) {
    saldoCentavos += porDia.get(data) ?? 0;
    dias.push({ data, saldoCentavos });
  }
  return {
    dias,
    final: dias[dias.length - 1],
    menor: dias.reduce((menor, dia) => (dia.saldoCentavos < menor.saldoCentavos ? dia : menor)),
  };
}

/** Os ids das contas marcadas com "Fluxo de caixa", de qualquer tipo: só elas entram no saldo. */
export function contasDoFluxo(contas: readonly Conta[]): Set<string> {
  return new Set(contas.filter((c) => c.fluxoDeCaixa).map((c) => c.id));
}

/**
 * A âncora mais recente de cada conta de [caixa] e a do caixa todo. A de conta fora de [caixa] não vale.
 *
 * @param conta o id de uma conta, para ficar só com a âncora dela, ou `null` para todas.
 */
export function ancorasVigentes(ancoras: readonly Ancora[], caixa: ReadonlySet<string>, conta: string | null = null): Vigentes {
  const vigentes = new Map<string | null, Ancora>();
  for (const a of ancoras) {
    if (conta !== null && a.conta !== conta) continue;
    if (a.conta !== null && !caixa.has(a.conta)) continue;
    const outra = vigentes.get(a.conta);
    if (outra === undefined || a.data > outra.data) vigentes.set(a.conta, a);
  }
  return vigentes;
}

/**
 * Quanto [l] move em cada conta do fluxo de caixa: o valor na conta dele e, na transferência, o contrário na
 * contraConta. A conta `null` é o caixa todo. A conta fora de [caixa] não entra.
 */
export function efeitosNoCaixa(l: Lancamento, caixa: ReadonlySet<string>): { conta: string | null; valor: number }[] {
  const efeitos = [];
  if (l.conta === null || caixa.has(l.conta)) efeitos.push({ conta: l.conta, valor: l.valorCentavos });
  if (l.natureza === 'transferencia' && l.contraConta !== null && caixa.has(l.contraConta)) {
    efeitos.push({ conta: l.contraConta, valor: -l.valorCentavos });
  }
  return efeitos;
}

/** Se [l] mexe em alguma conta do fluxo de caixa. A receita e a despesa de uma conta de fora só mexem no saldo dela. */
export function mexeNoFluxo(l: Lancamento, caixa: ReadonlySet<string>): boolean {
  return efeitosNoCaixa(l, caixa).length > 0;
}

/**
 * Quanto [l] move no saldo projetado: no total, ou só na [conta], quando ela vem. O realizado só move depois
 * da âncora que ele segue, a da conta dele ou, sem ela, a do caixa todo.
 *
 * @param vigentes as que [ancorasVigentes] devolve para a mesma [conta].
 */
export function moveNoSaldo(l: Lancamento, vigentes: Vigentes, caixa: ReadonlySet<string>, conta: string | null): number {
  const movidos = efeitosNoCaixa(l, caixa)
    .filter((efeito) => conta === null || efeito.conta === conta)
    .filter((efeito) => {
      if (l.status === 'previsto') return true;
      const ancora = vigentes.get(efeito.conta) ?? vigentes.get(null);
      return ancora !== undefined && l.data > ancora.data;
    });
  return somar(movidos.map((efeito) => efeito.valor));
}
