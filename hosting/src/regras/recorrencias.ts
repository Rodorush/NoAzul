import { type Dia, diaNoMes, diasEntre, ehDia, fimDoMes, horizonte, maisDias, maisMeses, type Mes, mesDe, mesesDe } from './dias.ts';
import { enesimoUtil } from './diasUteis.ts';
import type { Casa, Conta, Lancamento, Recorrencia } from './modelos.ts';
import { categoriaExiste, type ErroDaDescricao, erroDaDescricao, iguais, sinalCerto } from './validacao.ts';

/*
 * O previsto que nasce das recorrências. Ele nasce até o fim do mês seguinte ao de hoje, e só com data de hoje em
 * diante: o que já passou está no saldo do banco.
 */

/**
 * O maior dia de cada regra, ou o maior intervalo da de semanas. No mês mais curto, vale o último dia, ou o último dia
 * útil, dele.
 */
export const DIA_MAX: Record<Recorrencia['regra'], number> = { fixo: 31, util: 23, semanas: 4 };

/** Os dias da recorrência [r] no [mes]. A de semanas tem nenhum, um ou mais, contados do começo dela, e as outras, um. */
export function datasEm(r: Recorrencia, mes: Mes): Dia[] {
  if (r.regra === 'fixo') return [diaNoMes(mes, r.dia)];
  if (r.regra === 'util') return [enesimoUtil(mes, r.dia)];
  if (r.inicio === null) return [];
  const intervalo = 7 * r.dia;
  const antes = Math.max(0, Math.ceil(diasEntre(r.inicio, `${mes}-01`) / intervalo));
  const dias: Dia[] = [];
  for (let dia = maisDias(r.inicio, antes * intervalo); dia <= fimDoMes(mes); dia = maisDias(dia, intervalo)) dias.push(dia);
  return dias;
}

/**
 * Os previstos que a recorrência [r] gera no [mes], sem olhar a data de hoje. O id é fixo, para o mesmo previsto nunca
 * nascer duas vezes: o da recorrência com o mês ou, na de semanas, com o dia.
 */
export function ocorrencias(r: Recorrencia, mes: Mes): Lancamento[] {
  return datasEm(r, mes).map((data) => ocorrencia(r, r.regra === 'semanas' ? data : mes, data));
}

function ocorrencia(r: Recorrencia, quando: Mes | Dia, data: Dia): Lancamento {
  return {
    id: `${r.id}-${quando}`,
    data,
    descricao: r.descricao,
    valorCentavos: r.valorCentavos,
    status: 'previsto',
    natureza: r.natureza,
    origem: 'manual',
    conta: r.conta,
    categoria: r.categoria,
    contraConta: r.contraConta,
    recorrencia: r.id,
    cartao: null,
    captura: null,
    valorConfirmado: r.valorConfirmado,
  };
}

/** Se a conta da recorrência [r], quando ela tem uma, está no fluxo de caixa. */
export function contaNoFluxo(r: Recorrencia, contas: readonly Conta[]): boolean {
  return r.conta === null || contas.some((c) => c.id === r.conta && c.fluxoDeCaixa);
}

/** O que a geração grava: os previstos que nascem e o novo último mês gerado. */
export type Geracao = { lancamentos: Lancamento[]; geradoAte: Mes };

/**
 * O que falta gerar da recorrência [r]: os meses depois do último gerado, ou desde o mês de hoje na primeira vez.
 * `null` se nada falta: ela está arquivada ou em dia, ou a conta dela saiu do fluxo de caixa, e a regra do Firestore
 * recusaria o previsto.
 */
export function aGerar(r: Recorrencia, contas: readonly Conta[], hoje: Dia): Geracao | null {
  if (r.arquivada || !contaNoFluxo(r, contas)) return null;
  const ate = horizonte(hoje);
  const meses = mesesDe(r.geradoAte === null ? mesDe(hoje) : maisMeses(r.geradoAte, 1), ate);
  if (meses.length === 0) return null;
  return { lancamentos: meses.flatMap((mes) => ocorrencias(r, mes)).filter((l) => l.data >= hoje), geradoAte: ate };
}

/** Os meses já gerados da recorrência [r] cujo previsto pode seguir uma mudança: do mês de hoje ao último gerado. */
export function mesesGerados(r: Recorrencia, hoje: Dia): Mes[] {
  return r.geradoAte === null ? [] : mesesDe(mesDe(hoje), r.geradoAte);
}

/** O que salvar uma recorrência grava, de uma vez: ela e o previsto já gerado, trocado ou apagado, pelo id. */
export type Salvamento = { recorrencia: Recorrencia; trocar: Lancamento[]; apagar: string[] };

/**
 * O que salvar a [nova] versão da recorrência grava.
 *
 * - A nova nasce sem mês gerado, e a existente guarda o último mês gerado da [antiga]. A reativada volta ao mês
 *   anterior ao de hoje, para o previsto apagado no arquivamento renascer. A geração não troca o que existe, e o
 *   editado e o realizado ficam.
 * - O previsto que ninguém editou, igual ao que a [antiga] gera, de hoje em diante, segue a mudança: com a [nova]
 *   arquivada, ele é apagado; senão, vira o que a [nova] gera no lugar dele. Se o dia novo já passou no mês, ele fica
 *   no dia dele e recebe o resto da mudança.
 * - Com outro intervalo ou outro começo, ou na troca entre o mês e as semanas, os dias não se correspondem: o previsto
 *   que ninguém editou é apagado, e o último mês gerado volta como na reativada, para o novo nascer.
 *
 * @param antiga a recorrência como está gravada, ou `null` numa nova.
 * @param previstos o previsto dos [mesesGerados] da [antiga] como está gravado, sozinho ou entre outros lançamentos.
 */
export function aoSalvar(antiga: Recorrencia | null, nova: Recorrencia, previstos: readonly Lancamento[], hoje: Dia): Salvamento {
  if (antiga === null) return { recorrencia: { ...nova, geradoAte: null }, trocar: [], apagar: [] };
  const outrosDias = !mesmosDias(antiga, nova);
  const trocar: Lancamento[] = [];
  const apagar: string[] = [];
  for (const mes of mesesGerados(antiga, hoje)) {
    const novos = ocorrencias(nova, mes);
    for (const [i, gerado] of ocorrencias(antiga, mes).entries()) {
      const atual = previstos.find((l) => l.id === gerado.id);
      if (atual === undefined || !iguais(atual, gerado) || atual.data < hoje) continue;
      if (nova.arquivada || outrosDias) {
        apagar.push(atual.id);
        continue;
      }
      const novo = novos[i].data < hoje ? { ...novos[i], data: atual.data } : novos[i];
      if (!iguais(novo, atual)) trocar.push(novo);
    }
  }
  const renasce = outrosDias || (antiga.arquivada && !nova.arquivada);
  return { recorrencia: { ...nova, geradoAte: renasce ? antesDe(hoje, antiga.geradoAte) : antiga.geradoAte }, trocar, apagar };
}

/** Se cada previsto da [antiga] tem um da [nova] no lugar dele. As do mês têm sempre um por mês, em qualquer dia. */
function mesmosDias(antiga: Recorrencia, nova: Recorrencia): boolean {
  if (antiga.regra !== 'semanas' && nova.regra !== 'semanas') return true;
  return antiga.regra === nova.regra && antiga.dia === nova.dia && antiga.inicio === nova.inicio;
}

/** O [geradoAte], sem passar do mês anterior ao de [hoje]. */
function antesDe(hoje: Dia, geradoAte: Mes | null): Mes | null {
  const anterior = maisMeses(mesDe(hoje), -1);
  return geradoAte !== null && geradoAte > anterior ? anterior : geradoAte;
}

/**
 * O que impede uma recorrência de ser salva.
 *
 * - `valorInvalido`: zero, ou com o sinal contrário ao da natureza.
 * - `naturezaInvalida`: a fatura não se repete, e só a transferência tem a outra conta.
 * - `diaInvalido`: fora de 1 a [DIA_MAX] da regra.
 * - `inicioInvalido`: a de semanas sem o começo, ou outra com ele.
 * - `contaInvalida`: a conta não é do fluxo de caixa, ou falta na transferência.
 * - `contraContaInvalida`: a outra conta da transferência falta, é a mesma ou não é da casa.
 */
export type ErroDaRecorrencia =
  | ErroDaDescricao
  | 'valorInvalido'
  | 'naturezaInvalida'
  | 'diaInvalido'
  | 'inicioInvalido'
  | 'contaInvalida'
  | 'contraContaInvalida'
  | 'categoriaInvalida';

/**
 * Primeiro erro da recorrência [r] diante dos cadastros da casa, ou `null` se ela pode ser salva, com as mesmas regras
 * de `firestore.rules`. A conta que já estava gravada e a categoria arquivada continuam valendo, como no lançamento.
 *
 * @param original a recorrência como está gravada, ou `null` numa nova.
 */
export function validarRecorrencia(
  r: Recorrencia,
  base: Pick<Casa, 'contas' | 'categorias'>,
  original: Recorrencia | null,
): ErroDaRecorrencia | null {
  const daTransferencia = r.natureza === 'transferencia';
  if (r.natureza === 'fatura' || (r.contraConta !== null && !daTransferencia)) return 'naturezaInvalida';
  const daDescricao = erroDaDescricao(r.descricao);
  if (daDescricao !== null) return daDescricao;
  if (!sinalCerto(r)) return 'valorInvalido';
  if (!diaValido(r.regra, r.dia)) return 'diaInvalido';
  if (r.regra === 'semanas' ? r.inicio === null || !ehDia(r.inicio) : r.inicio !== null) return 'inicioInvalido';
  if (daTransferencia && r.conta === null) return 'contaInvalida';
  if (r.conta !== original?.conta && !contaNoFluxo(r, base.contas)) return 'contaInvalida';
  if (daTransferencia && (r.contraConta === r.conta || !base.contas.some((c) => c.id === r.contraConta))) {
    return 'contraContaInvalida';
  }
  return categoriaExiste(r.categoria, base) ? null : 'categoriaInvalida';
}

export function diaValido(regra: Recorrencia['regra'], dia: number): boolean {
  return Number.isInteger(dia) && dia >= 1 && dia <= DIA_MAX[regra];
}
