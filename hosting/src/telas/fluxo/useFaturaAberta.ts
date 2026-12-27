import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * O id da fatura aberta. Abrir põe um passo no histórico, e fechar o tira: assim o Voltar do celular fecha a
 * fatura, em vez de sair da página. O passo não leva o id nem muda o endereço.
 */
export function useFaturaAberta(): { aberta: string | null; abrir: (id: string) => void; fechar: () => void } {
  const [aberta, setAberta] = useState<string | null>(null);
  const comPasso = useRef(false);

  useEffect(() => {
    const aoVoltar = () => {
      comPasso.current = false;
      setAberta(null);
    };
    window.addEventListener('popstate', aoVoltar);
    return () => window.removeEventListener('popstate', aoVoltar);
  }, []);

  const abrir = useCallback((id: string) => {
    if (!comPasso.current) window.history.pushState({ fatura: true }, '');
    comPasso.current = true;
    setAberta(id);
  }, []);

  const fechar = useCallback(() => {
    // Quem pede duas vezes, como dois toques em Fechar, não pode voltar dois passos e sair da página.
    if (!comPasso.current) return;
    comPasso.current = false;
    window.history.back();
  }, []);

  return { aberta, abrir, fechar };
}
