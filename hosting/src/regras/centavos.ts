/**
 * O inteiro de [a] dividido por [b], sem a fração, como a divisão de `Long` do app: −10 por 3 dá −3. Toda
 * divisão de centavos passa por aqui.
 */
export function dividir(a: number, b: number): number {
  // Somar 0 tira o sinal do zero: −1 por 3 daria −0, que a tela mostraria como "-R$ 0,00".
  return Math.trunc(a / b) + 0;
}

/** A soma dos [valores], em centavos. */
export function somar(valores: readonly number[]): number {
  return valores.reduce((soma, valor) => soma + valor, 0);
}
