import { useCallback, useEffect, useState } from 'react';
import type { Gravacao, Item } from '../../casa/gravacao.ts';
import { textoDaFalha } from './mensagens.ts';

const VISIVEL_MS = 10_000;

/**
 * O que a tela diz fora dos painéis.
 *
 * @property tipo o `apagado` some sozinho, o `andamento` espera o servidor, e o `erro` fica até ser fechado.
 */
type Aviso = { tipo: 'apagado' | 'andamento' | 'erro'; texto: string; desfazer?: () => void };

export type Avisos = {
  aviso: Aviso | null;
  avisar: (erro: string) => void;
  /** Diz o [texto] do que foi apagado, com o Desfazer. Vale o último: o anterior deixa de ter volta. */
  apagou: (item: Item, texto: string) => void;
  fechar: () => void;
};

export function useAvisos(gravacao: Gravacao): Avisos {
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const avisar = useCallback((texto: string) => setAviso({ tipo: 'erro', texto }), []);
  const fechar = useCallback(() => setAviso(null), []);
  const apagou = useCallback(
    (item: Item, texto: string) => {
      const desfazer = async () => {
        const andamento: Aviso = { tipo: 'andamento', texto: 'Desfazendo…' };
        setAviso(andamento);
        const resultado = await gravacao.devolver(item);
        // O aviso que chegou enquanto isso, de outra coisa apagada, continua.
        if (resultado === 'feito') setAviso((atual) => (atual === andamento ? null : atual));
        else setAviso({ tipo: 'erro', texto: textoDaFalha('desfazer', resultado, item), desfazer });
      };
      setAviso({ tipo: 'apagado', texto, desfazer });
    },
    [gravacao],
  );
  return { aviso, avisar, apagou, fechar };
}

/** A barra embaixo da tela. O apagado some em 10 s, menos com o ponteiro ou o foco nela. */
export function BarraDeAviso({ avisos: { aviso, fechar } }: { avisos: Avisos }) {
  const [parada, setParada] = useState(false);

  // O botão que some com o foco nele não avisa que o perdeu.
  useEffect(() => setParada(false), [aviso]);
  useEffect(() => {
    if (aviso?.tipo !== 'apagado' || parada) return;
    const prazo = setTimeout(fechar, VISIVEL_MS);
    return () => clearTimeout(prazo);
  }, [aviso, parada, fechar]);

  return (
    <div role="status" className="barra">
      {aviso && (
        <div
          className={aviso.tipo === 'erro' ? 'negativo' : undefined}
          // O React não dá o "enter" quando o que estava sob o ponteiro era o painel que se fechou.
          onPointerOver={() => setParada(true)}
          onPointerLeave={() => setParada(false)}
          onFocus={() => setParada(true)}
          onBlur={() => setParada(false)}
        >
          <span>{aviso.texto}</span>
          {aviso.desfazer && (
            <button type="button" className="discreto" onClick={aviso.desfazer}>
              Desfazer
            </button>
          )}
          {aviso.tipo === 'erro' && (
            <button type="button" className="discreto" onClick={fechar}>
              Fechar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
