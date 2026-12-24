import type { OutroLado } from './tipos.js';

/**
 * Valor em reais como os bancos escrevem, depois do "R$": "4.321,09", "3210,98", "187" ou "12,5".
 * Os grupos de milhar levam ponto, e os centavos, vírgula.
 */
export const VALOR = String.raw`R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?`;

/** Centavos do valor achado por [VALOR]: os reais em `reais`, e os centavos, se houver, em `centavos`. */
export function centavos(reais: string, centavosTexto?: string): number {
  const inteiro = Number(reais.replace(/\./g, ''));
  const fracao = centavosTexto ? Number(centavosTexto.padEnd(2, '0')) : 0;
  return inteiro * 100 + fracao;
}

/** Se o texto tem um valor em reais. O aviso sem valor não move dinheiro. */
export function temValor(texto: string): boolean {
  return new RegExp(VALOR).test(texto);
}

/** O nome da outra pessoa de um Pix ou transferência, sem o CPF ou o CNPJ que alguns bancos põem no fim. */
export function semDocumento(nome: string): string {
  return nome.replace(/\s+\d{11,14}$/, '').trim();
}

/** O outro lado de um Pix ou transferência com o [nome] do aviso. Com o documento no nome, não é pessoa. */
export function outroLado(nome: string): OutroLado {
  const limpo = semDocumento(nome);
  return limpo === nome.trim() ? { pessoa: limpo } : {};
}

/** O nome sem acento, em maiúsculas e com um espaço só entre as palavras, para comparar o do aviso com o do cadastro. */
export function nomeComparavel(nome: string): string {
  return nome.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().trim().replace(/\s+/g, ' ');
}
