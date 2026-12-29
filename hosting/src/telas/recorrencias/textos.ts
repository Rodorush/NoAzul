import { nomesDasContas } from '../../regras/cadastros.ts';
import type { Casa, Recorrencia } from '../../regras/modelos.ts';
import { contaNoFluxo } from '../../regras/recorrencias.ts';
import { nomesDasCategorias } from '../comum/opcoes.ts';

/* A lista das recorrências como a tela a mostra, com as palavras do app (`strings.xml`). */

export const TEXTO_DA_REGRA: Record<Recorrencia['regra'], string> = { fixo: 'Dia fixo', util: 'Dia útil' };

export const NENHUMA_ATIVA =
  'Nenhuma recorrência. O salário, o aluguel e as contas de todo mês cadastrados aqui viram previsto sozinhos no fluxo de caixa.';

/** @property foraDoFluxo a conta saiu do fluxo de caixa, e o previsto não nasce. */
export type LinhaDaRecorrencia = { recorrencia: Recorrencia; detalhe: string; foraDoFluxo: boolean };

/** As recorrências da casa, na ordem em que vêm, sem as arquivadas a não ser que [comArquivadas]. */
export function linhasDe(
  { recorrencias, contas, categorias }: Pick<Casa, 'recorrencias' | 'contas' | 'categorias'>,
  comArquivadas: boolean,
): LinhaDaRecorrencia[] {
  const nomes = nomesDasCategorias(categorias);
  const nomeDaConta = nomesDasContas(contas);
  return recorrencias
    .filter((r) => comArquivadas || !r.arquivada)
    .map((r) => ({
      recorrencia: r,
      detalhe: [
        r.arquivada && 'Arquivada',
        r.regra === 'fixo' ? `todo dia ${r.dia}` : `${r.dia}º dia útil`,
        r.valorConfirmado && 'valor confirmado',
        r.conta !== null && nomeDaConta.get(r.conta),
        r.categoria !== null && nomes.get(r.categoria),
      ]
        .filter((parte) => parte)
        .join(' · '),
      foraDoFluxo: !r.arquivada && !contaNoFluxo(r, contas),
    }));
}
