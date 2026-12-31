import { nomesDasContas } from '../../regras/cadastros.ts';
import { fimDeSemana } from '../../regras/dias.ts';
import type { Casa, Recorrencia } from '../../regras/modelos.ts';
import { contaNoFluxo } from '../../regras/recorrencias.ts';
import { deEPara } from '../../regras/transferencia.ts';
import { DESCONHECIDO, nomesDasCategorias } from '../comum/opcoes.ts';
import { diaDaSemana } from '../formatos.ts';

/* A lista das recorrências como a tela a mostra, com as palavras do app (`strings.xml`). */

export const TEXTO_DA_REGRA: Record<Recorrencia['regra'], string> = { fixo: 'Dia fixo', util: 'Dia útil', semanas: 'Semanas' };

export const NENHUMA_ATIVA =
  'Nenhuma recorrência. O salário, o aluguel e as contas de todo mês cadastrados aqui viram previsto sozinhos no fluxo de caixa.';

/** @property foraDoFluxo a conta saiu do fluxo de caixa, e o previsto não nasce. */
export type LinhaDaRecorrencia = { recorrencia: Recorrencia; detalhe: string; foraDoFluxo: boolean };

/** "todo dia 10", "5º dia útil", "toda terça" ou "terça, a cada 2 semanas". */
function quando({ regra, dia, inicio }: Recorrencia): string {
  if (regra === 'fixo') return `todo dia ${dia}`;
  if (regra === 'util') return `${dia}º dia útil`;
  if (inicio === null) return '';
  const semana = diaDaSemana(inicio);
  if (dia > 1) return `${semana}, a cada ${dia} semanas`;
  return `${fimDeSemana(inicio) ? 'todo' : 'toda'} ${semana}`;
}

/** As recorrências da casa, na ordem em que vêm, sem as arquivadas a não ser que [comArquivadas]. */
export function linhasDe(
  { recorrencias, contas, categorias }: Pick<Casa, 'recorrencias' | 'contas' | 'categorias'>,
  comArquivadas: boolean,
): LinhaDaRecorrencia[] {
  const nomes = nomesDasCategorias(categorias);
  const nomeDaConta = nomesDasContas(contas);
  const conta = (id: string | null) => (id === null ? DESCONHECIDO : (nomeDaConta.get(id) ?? DESCONHECIDO));
  const contasDe = (r: Recorrencia) => {
    if (r.natureza !== 'transferencia') return r.conta !== null && nomeDaConta.get(r.conta);
    const { de, para } = deEPara(r);
    return `${conta(de)} → ${conta(para)}`;
  };
  return recorrencias
    .filter((r) => comArquivadas || !r.arquivada)
    .map((r) => ({
      recorrencia: r,
      detalhe: [
        r.arquivada && 'Arquivada',
        quando(r),
        r.valorConfirmado && 'valor confirmado',
        contasDe(r),
        r.categoria !== null && nomes.get(r.categoria),
      ]
        .filter((parte) => parte)
        .join(' · '),
      foraDoFluxo: !r.arquivada && !contaNoFluxo(r, contas),
    }));
}
