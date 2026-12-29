import { useCallback, useEffect, useRef, useState } from 'react';
import { passoAtual, voltar } from './historico.ts';

/**
 * @property trocar põe outro painel no lugar do que está no índice, sem passo novo: o Voltar fecha o novo, em vez de
 * passar pelos trocados.
 * @property fechar fecha o painel do índice e os que estão por cima dele.
 */
export type Paineis<T> = {
  pilha: readonly T[];
  abrir: (painel: T) => void;
  trocar: (indice: number, painel: T) => void;
  fechar: (indice: number) => void;
};

/** Quantos painéis a página tinha abertos no passo do histórico em que o navegador está. */
const abertosNoPasso = (): number => passoAtual().paineis ?? 0;

/**
 * Os painéis abertos, um por cima do outro. Cada um põe um passo no histórico, e fechar o tira: assim o Voltar
 * do celular fecha o painel de cima, em vez de sair da tela. O passo leva só a contagem.
 */
export function usePaineis<T>(): Paineis<T> {
  const [pilha, setPilha] = useState<readonly T[]>([]);
  const abertos = useRef<readonly T[]>([]);
  // Quantos devem ficar abertos. Fica abaixo da pilha enquanto o navegador não chega ao passo pedido.
  const alvo = useRef(0);

  const irAoAlvo = useCallback(() => voltar(abertosNoPasso() - alvo.current), []);

  useEffect(() => {
    const aoMudarOPasso = () => {
      alvo.current = Math.min(alvo.current, abertosNoPasso());
      abertos.current = abertos.current.slice(0, alvo.current);
      setPilha(abertos.current);
      // O Avançar do navegador não reabre o que foi fechado.
      irAoAlvo();
    };
    window.addEventListener('popstate', aoMudarOPasso);
    // A página recarregada com um painel aberto volta sem ele, no passo da tela.
    irAoAlvo();
    return () => window.removeEventListener('popstate', aoMudarOPasso);
  }, [irAoAlvo]);

  const abrir = useCallback((painel: T) => {
    if (alvo.current !== abertos.current.length) return;
    abertos.current = [...abertos.current, painel];
    alvo.current = abertos.current.length;
    window.history.pushState({ ...passoAtual(), paineis: alvo.current }, '');
    setPilha(abertos.current);
  }, []);

  const trocar = useCallback((indice: number, painel: T) => {
    // O que já está fechando não volta.
    if (indice >= alvo.current) return;
    abertos.current = abertos.current.with(indice, painel);
    setPilha(abertos.current);
  }, []);

  const fechar = useCallback(
    (indice: number) => {
      if (indice >= alvo.current) return;
      alvo.current = indice;
      irAoAlvo();
    },
    [irAoAlvo],
  );

  return { pilha, abrir, trocar, fechar };
}
