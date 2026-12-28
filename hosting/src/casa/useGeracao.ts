import { useEffect, useMemo } from 'react';
import type { Dia } from '../regras/dias.ts';
import { aGerar } from '../regras/recorrencias.ts';
import type { Gravacao } from './gravacao.ts';
import type { CasaLida } from './observarCasa.ts';
import { useHoje } from './useHoje.ts';

/**
 * O previsto das recorrências nasce com a página aberta, em qualquer tela. A virada do mês com ela aberta também o
 * gera.
 */
export function useGeracao(lida: CasaLida | null, gravacao: Gravacao): void {
  const hoje = useHoje();
  const gerar = useMemo(() => geradorDoPrevisto(gravacao), [gravacao]);

  useEffect(() => {
    if (lida !== null) gerar(lida, hoje);
  }, [lida, gerar, hoje]);
}

/**
 * Pede a geração de cada recorrência com previsto por nascer. A mesma não vai duas vezes ao mesmo tempo, e a que
 * falhou é pedida de novo na próxima mudança da casa.
 */
export function geradorDoPrevisto(gravacao: Pick<Gravacao, 'gerarPrevisto'>): (lida: CasaLida, hoje: Dia) => void {
  const gerando = new Set<string>();
  return ({ casa: { recorrencias, contas }, aoVivo }, hoje) => {
    // Sem conexão, a casa é a de antes, e a gravação só falharia.
    if (!aoVivo) return;
    for (const r of recorrencias) {
      if (gerando.has(r.id) || aGerar(r, contas, hoje) === null) continue;
      gerando.add(r.id);
      void gravacao.gerarPrevisto(r.id, contas, hoje).finally(() => gerando.delete(r.id));
    }
  };
}
