import type { Cartao } from './modelos.ts';

/* O final do cartão no formulário da compra. A fatura, o limite e a estimativa são do cartão, e não de cada final. */

/** A escolha de quem põe a compra fora dos finais, como o IOF e a anuidade. */
export const SEM_FINAL = 'semFinal';

/** Os finais que a compra pode ter: os do [cartao] e o [atual] dela, se já saiu do cadastro. */
export function finaisPossiveis(cartao: Cartao, atual: string | null): string[] {
  return atual === null || cartao.finais.includes(atual) ? [...cartao.finais] : [...cartao.finais, atual];
}

/**
 * O final que a compra grava: o [escolhido] ou, sem escolha no cartão que só tem um, esse. `null` com a compra sem final,
 * também a que foi gravada assim antes de o cartão ficar com um só, e enquanto falta escolher.
 *
 * @param escolhido o do campo: um final, [SEM_FINAL] ou `''`, sem escolha.
 */
export function finalDaCompra(cartao: Cartao, escolhido: string, atual: string | null): string | null {
  const finais = finaisPossiveis(cartao, atual);
  if (escolhido === SEM_FINAL) return null;
  if (finais.length <= 1) return finais[0] ?? null;
  return finais.includes(escolhido) ? escolhido : null;
}

/** Se o [cartao] tem mais de um final e o casal ainda não disse de qual deles é a compra, nem que é de nenhum. */
export function faltaOFinal(cartao: Cartao, escolhido: string, atual: string | null): boolean {
  const finais = finaisPossiveis(cartao, atual);
  return finais.length > 1 && escolhido !== SEM_FINAL && !finais.includes(escolhido);
}
