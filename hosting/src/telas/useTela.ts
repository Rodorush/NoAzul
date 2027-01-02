import { useCallback, useEffect, useState } from 'react';
import { passoAtual, voltar } from './comum/historico.ts';

/** As telas da casa, na ordem do menu. */
export const TELAS = {
  fluxo: 'Fluxo de caixa',
  relatorios: 'Relatórios',
  patrimonio: 'Patrimônio',
  recorrencias: 'Recorrências',
  cadastros: 'Cadastros',
} as const;

export type Tela = keyof typeof TELAS;

function telaAtual(): Tela {
  const { tela } = passoAtual();
  return tela !== undefined && tela in TELAS ? (tela as Tela) : 'fluxo';
}

/**
 * A tela aberta. O fluxo de caixa é a primeira, e as outras ficam um passo acima dele no histórico: de qualquer uma, o
 * Voltar do celular leva ao fluxo de caixa. Recarregar a página mantém a tela.
 */
export function useTela(): { tela: Tela; irPara: (tela: Tela) => void } {
  const [tela, setTela] = useState(telaAtual);

  useEffect(() => {
    const aoMudarOPasso = () => setTela(telaAtual());
    window.addEventListener('popstate', aoMudarOPasso);
    return () => window.removeEventListener('popstate', aoMudarOPasso);
  }, []);

  const irPara = useCallback((nova: Tela) => {
    const atual = telaAtual();
    if (nova === atual) return;
    if (nova === 'fluxo') return voltar(1);
    if (atual === 'fluxo') window.history.pushState({ tela: nova }, '');
    else window.history.replaceState({ tela: nova }, '');
    setTela(nova);
    window.scrollTo(0, 0);
  }, []);

  return { tela, irPara };
}
