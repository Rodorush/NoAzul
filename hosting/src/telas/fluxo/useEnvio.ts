import { useEffect, useRef, useState } from 'react';
import type { Item, Resultado } from '../../casa/gravacao.ts';
import { type Acao, textoDaFalha } from './mensagens.ts';

export type Envio = {
  /** O que está indo ao servidor agora, ou `null`. */
  enviando: Acao | null;
  /** O que impediu a última tentativa, ou `null`. */
  erro: string | null;
  /** Se alguma tentativa ficou sem resposta: o item pode já estar gravado. */
  incerto: boolean;
  recusar: (erro: string) => void;
  /**
   * Faz a [acao] no [item], espera o servidor e fecha o painel. Enquanto espera, outro pedido não faz nada.
   *
   * @param aoFeito chamado quando o servidor confirma, mesmo com o painel já fechado.
   */
  enviar: (acao: Acao, item: Item, fazer: () => Promise<Resultado>, aoFeito?: () => void) => Promise<void>;
};

/**
 * O envio de um painel ao servidor. O painel fechado no meio dele, como pelo Voltar do celular, não o
 * interrompe, e a falha vai para [avisar].
 */
export function useEnvio(avisar: (erro: string) => void, aoFechar: () => void): Envio {
  const [enviando, setEnviando] = useState<Acao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [incerto, setIncerto] = useState(false);
  const ocupado = useRef(false);
  const aberto = useRef(true);

  useEffect(() => {
    aberto.current = true;
    return () => {
      aberto.current = false;
    };
  }, []);

  const enviar: Envio['enviar'] = async (acao, item, fazer, aoFeito) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setEnviando(acao);
    setErro(null);
    const resultado = await fazer();
    if (resultado === 'feito') {
      aoFeito?.();
      // Quem já fechou este painel pode ter aberto outro no lugar dele.
      if (aberto.current) aoFechar();
      return;
    }
    const falha = textoDaFalha(acao, resultado, item);
    if (!aberto.current) return avisar(falha);
    ocupado.current = false;
    setEnviando(null);
    setErro(falha);
    if (resultado === 'semResposta') setIncerto(true);
  };

  return { enviando, erro, incerto, recusar: setErro, enviar };
}
