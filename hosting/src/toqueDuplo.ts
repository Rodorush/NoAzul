/** Até quando, em ms, e a que distância, em px, um toque ainda é o segundo de um toque duplo. */
const DURACAO = 500;
const DISTANCIA = 40;

/**
 * Ignora o segundo toque de um duplo quando o que foi tocado não está mais ali: a lista subiu, ou um painel se
 * abriu ou se fechou. Sem isto, ele cairia no que ficou debaixo do dedo e poderia gravar o que ninguém escolheu. O
 * toque repetido no mesmo botão, como o do mês anterior, continua valendo.
 *
 * O `detail` do clique não serve para isto: no toque, ele nem sempre conta o segundo.
 */
export function ignorarToqueNoQueMudou(): void {
  let primeiro: { tocado: Element; x: number; y: number; quando: number } | null = null;
  // Quem digitou entre um toque e outro não deu um toque duplo.
  window.addEventListener('keydown', () => (primeiro = null), true);
  window.addEventListener(
    'click',
    (e) => {
      // O clique que vem do teclado não tem dedo.
      if (e.detail === 0) return;
      if (
        primeiro !== null &&
        e.timeStamp - primeiro.quando < DURACAO &&
        Math.hypot(e.clientX - primeiro.x, e.clientY - primeiro.y) < DISTANCIA &&
        !primeiro.tocado.contains(document.elementFromPoint(primeiro.x, primeiro.y))
      ) {
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      // O que está debaixo do dedo, e não o alvo: o toque num rótulo chega também como clique no campo dele.
      const tocado = document.elementFromPoint(e.clientX, e.clientY);
      primeiro = tocado && { tocado, x: e.clientX, y: e.clientY, quando: e.timeStamp };
    },
    true,
  );
}
