/** Dígitos de reais aceitos, folgados para qualquer valor da casa. */
const REAIS = /^[0-9]{1,13}$/;
const CENTAVOS = /^[0-9]{0,2}$/;
const MILHAR = /^[0-9]{1,3}(\.[0-9]{3})+$/;

/**
 * Centavos do valor digitado, sem sinal: "1.234,56", "1234,56", "1234.56" e "12" valem. O ponto é separador
 * de milhar, menos quando é o único e tem um ou dois dígitos depois, como em "12.5". O sinal vem da natureza
 * do lançamento, não do texto. A conta é toda em inteiros, sem passar pela fração.
 *
 * @returns os centavos, ou `null` se o texto não é um valor.
 */
export function centavosDe(texto: string): number | null {
  const limpo = texto.replaceAll('R$', '').replaceAll(/\s/g, '');
  if (limpo === '') return null;
  const [reais, centavos] = separar(limpo);
  const inteiro = reais === '' ? '0' : MILHAR.test(reais) ? reais.replaceAll('.', '') : reais;
  if (!REAIS.test(inteiro) || !CENTAVOS.test(centavos)) return null;
  return Number(inteiro) * 100 + Number(centavos.padEnd(2, '0'));
}

/** O que vem antes e depois da vírgula ou do ponto decimal. */
function separar(limpo: string): [reais: string, centavos: string] {
  const virgula = limpo.lastIndexOf(',');
  if (virgula >= 0) return [limpo.slice(0, virgula), limpo.slice(virgula + 1)];
  const partes = limpo.split('.');
  if (partes.length === 2 && (partes[1].length === 1 || partes[1].length === 2)) return [partes[0], partes[1]];
  return [limpo, ''];
}

/** O valor sem sinal e sem milhar, para editar: "1234,56". */
export function paraEditar(centavos: number): string {
  const digitos = String(Math.abs(centavos)).padStart(3, '0');
  return `${digitos.slice(0, -2)},${digitos.slice(-2)}`;
}
