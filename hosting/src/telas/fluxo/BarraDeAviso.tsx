import { useCallback, useEffect, useState } from 'react';
import type { Gravacao, Item, Resultado } from '../../casa/gravacao.ts';
import { type Alvo, textoDaFalha } from './mensagens.ts';

const VISIVEL_MS = 10_000;

/**
 * O que a tela diz fora dos painéis.
 *
 * @property tipo o `feito` some sozinho, o `andamento` espera o servidor, e o `erro` fica até ser fechado.
 */
type Aviso = { tipo: 'feito' | 'andamento' | 'erro'; texto: string; desfazer?: () => void };

/** O que se fez e pode ser desfeito. */
type Desfazivel = {
  alvo: Alvo;
  desfazer: () => Promise<Resultado>;
  /** O que dizer depois de desfeito. Sem ele, a barra some. */
  desfeito?: string;
};

export type Avisos = {
  aviso: Aviso | null;
  avisar: (erro: string) => void;
  /** Diz o [texto] do que foi feito, com o Desfazer se há [volta]. Vale o último: o anterior deixa de ter volta. */
  informar: (texto: string, volta?: Desfazivel) => void;
  /** Diz o [texto] do que foi apagado, com o Desfazer, que recria o [item]. */
  apagou: (item: Item, texto: string) => void;
  fechar: () => void;
};

export function useAvisos(gravacao: Gravacao): Avisos {
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const avisar = useCallback((texto: string) => setAviso({ tipo: 'erro', texto }), []);
  const fechar = useCallback(() => setAviso(null), []);
  const informar = useCallback((texto: string, volta?: Desfazivel) => {
    if (volta === undefined) return setAviso({ tipo: 'feito', texto });
    const { alvo, desfeito } = volta;
    const desfazer = async () => {
      const andamento: Aviso = { tipo: 'andamento', texto: 'Desfazendo…' };
      setAviso(andamento);
      const resultado = await volta.desfazer();
      if (resultado !== 'feito') return setAviso({ tipo: 'erro', texto: textoDaFalha('desfazer', resultado, alvo), desfazer });
      // O aviso que chegou enquanto isso, de outra coisa apagada, continua.
      const depois: Aviso | null = desfeito === undefined ? null : { tipo: 'feito', texto: desfeito };
      setAviso((atual) => (atual === andamento ? depois : atual));
    };
    setAviso({ tipo: 'feito', texto, desfazer });
  }, []);
  const apagou = useCallback(
    (item: Item, texto: string) => informar(texto, { alvo: item, desfazer: () => gravacao.devolver(item) }),
    [gravacao, informar],
  );
  return { aviso, avisar, informar, apagou, fechar };
}

/** A barra embaixo da tela. O que foi feito some em 10 s, menos com o ponteiro ou o foco nela. */
export function BarraDeAviso({ avisos: { aviso, fechar } }: { avisos: Avisos }) {
  const [parada, setParada] = useState(false);

  // O botão que some com o foco nele não avisa que o perdeu.
  useEffect(() => setParada(false), [aviso]);
  useEffect(() => {
    if (aviso?.tipo !== 'feito' || parada) return;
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
