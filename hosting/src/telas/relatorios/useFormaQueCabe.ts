import { type RefObject, useLayoutEffect, useRef } from 'react';

/** Da mais larga para a mais estreita: o nome ao lado dos valores, em cima deles, e cada valor na sua linha. */
const FORMAS = ['aoLado', 'emCima', 'empilhado'];

/**
 * Põe no `data-forma` do quadro a primeira das [FORMAS] que cabe nele. A largura vem dos valores e da letra do
 * aparelho, e não só da tela, e por isso é medida.
 *
 * @param conteudo o que o quadro mostra. Outro valor pode deixar de caber sem o quadro mudar de tamanho.
 */
export function useFormaQueCabe(conteudo: unknown): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const quadro = ref.current;
    if (quadro === null) return;
    const medir = () => {
      for (const forma of FORMAS) {
        quadro.dataset.forma = forma;
        if (quadro.scrollWidth <= quadro.clientWidth) return;
      }
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(quadro);
    return () => observador.disconnect();
  }, [conteudo]);
  return ref;
}
