import type { ContaNaConferencia } from '../../regras/conferencia.ts';
import type { Conta } from '../../regras/modelos.ts';
import { diaEMes } from '../formatos.ts';

/** As contas de cada tipo, na ordem da tela. */
export const GRUPOS: Record<Conta['tipo'], string> = { caixa: 'Contas correntes', investimento: 'Investimentos' };

/** As contas que ainda não têm saldo, ou `null` se todas têm. */
export function textoSemConferencia(quantas: number): string | null {
  if (quantas === 0) return null;
  return quantas === 1 ? '1 conta sem conferência está fora da soma.' : `${quantas} contas sem conferência estão fora da soma.`;
}

/** "no fluxo de caixa · conferida em 05/12", embaixo do nome da conta. */
export function detalheDa({ conta, conferidaEm }: ContaNaConferencia): string {
  const partes = [
    conta.fluxoDeCaixa && 'no fluxo de caixa',
    conta.arquivada && 'arquivada',
    conferidaEm === null ? 'sem conferência' : `conferida em ${diaEMes(conferidaEm)}`,
  ];
  return partes.filter(Boolean).join(' · ');
}
