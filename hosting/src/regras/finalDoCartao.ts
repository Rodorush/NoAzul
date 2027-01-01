import type { Cartao } from './modelos.ts';

/* O final do cartão no formulário da compra. A fatura, o limite e a estimativa são do cartão, e não de cada final.
 *
 * O [atual] é o que a compra tem gravado no cartão escolhido: um final, [SEM_FINAL] ou `null`, na compra nova e na que
 * está trocando de cartão. O [escolhido] é o do campo: um final, [SEM_FINAL] ou `''`, sem escolha. */

/** A escolha de quem põe a compra fora dos finais, como o IOF e a anuidade. */
export const SEM_FINAL = 'semFinal';

/** Os finais do [cartao] e o [atual], se já saiu do cadastro. */
function possiveis(cartao: Cartao, atual: string | null): string[] {
  return atual === null || atual === SEM_FINAL || cartao.finais.includes(atual) ? [...cartao.finais] : [...cartao.finais, atual];
}

/**
 * Os finais que o campo oferece. Vazio quando ele não aparece: no cartão sem final e, na compra nova, também no que só tem
 * um, que entra sozinho. A compra já gravada sempre escolhe de novo.
 */
export function finaisParaEscolher(cartao: Cartao, atual: string | null): string[] {
  const finais = possiveis(cartao, atual);
  return finais.length > 1 || atual !== null ? finais : [];
}

/** O final que a compra grava, ou `null` na que fica sem um e enquanto falta escolher. */
export function finalDaCompra(cartao: Cartao, escolhido: string, atual: string | null): string | null {
  const finais = possiveis(cartao, atual);
  if (escolhido === '' && finaisParaEscolher(cartao, atual).length === 0) return finais[0] ?? null;
  return finais.includes(escolhido) ? escolhido : null;
}

/** Se o campo aparece e o casal ainda não disse de qual final é a compra, nem que é de nenhum. */
export function faltaOFinal(cartao: Cartao, escolhido: string, atual: string | null): boolean {
  const finais = finaisParaEscolher(cartao, atual);
  return finais.length > 0 && escolhido !== SEM_FINAL && !finais.includes(escolhido);
}
