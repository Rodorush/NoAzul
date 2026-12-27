import { useCallback, useEffect, useRef, useState } from 'react';

/** @property fechar fecha o painel do índice e os que estão por cima dele. */
export type Paineis<T> = { pilha: readonly T[]; abrir: (painel: T) => void; fechar: (indice: number) => void };

/** Quantos painéis a página tinha abertos no passo do histórico em que o navegador está. */
const passoAtual = (): number => (window.history.state as { paineis?: number } | null)?.paineis ?? 0;

/**
 * Os painéis abertos, um por cima do outro. Cada um põe um passo no histórico, e fechar o tira: assim o Voltar
 * do celular fecha o painel de cima, em vez de sair da página. O passo leva só a contagem, e não muda o
 * endereço.
 */
export function usePaineis<T>(): Paineis<T> {
  const [pilha, setPilha] = useState<readonly T[]>([]);
  const abertos = useRef<readonly T[]>([]);
  // Quantos devem ficar abertos. Fica abaixo da pilha enquanto o navegador não chega ao passo pedido.
  const alvo = useRef(0);
  const voltando = useRef(false);

  // Um pedido por vez: dois seguidos poderiam voltar mais do que se quer e sair da página.
  const irAoAlvo = useCallback(() => {
    const passos = passoAtual() - alvo.current;
    if (voltando.current || passos <= 0) return;
    voltando.current = true;
    window.history.go(-passos);
  }, []);

  useEffect(() => {
    // A página recarregada com um painel aberto volta sem ele.
    if (passoAtual() > 0) window.history.replaceState(null, '');
    const aoMudarOPasso = () => {
      voltando.current = false;
      alvo.current = Math.min(alvo.current, passoAtual());
      abertos.current = abertos.current.slice(0, alvo.current);
      setPilha(abertos.current);
      // O Avançar do navegador não reabre o que foi fechado.
      irAoAlvo();
    };
    window.addEventListener('popstate', aoMudarOPasso);
    return () => window.removeEventListener('popstate', aoMudarOPasso);
  }, [irAoAlvo]);

  const abrir = useCallback((painel: T) => {
    if (alvo.current !== abertos.current.length) return;
    abertos.current = [...abertos.current, painel];
    alvo.current = abertos.current.length;
    window.history.pushState({ paineis: alvo.current }, '');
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

  return { pilha, abrir, fechar };
}
