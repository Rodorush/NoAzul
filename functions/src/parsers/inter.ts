import type { Leitura } from '../tipos.js';
import { VALOR, centavos } from '../valor.js';

const CREDITO = new RegExp(`Você acaba de comprar ${VALOR} em (.+?)\\. A compra foi no crédito[^,]*, com o cartão final (\\d{4})\\.?$`);

const TENTATIVA = new RegExp(`^Houve uma tentativa de compra no valor de ${VALOR} em `);

/**
 * Os avisos do Inter vistos nas capturas reais: a compra no crédito. A tentativa de compra, que o banco
 * pede para reconhecer, não move dinheiro.
 */
export function inter(_titulo: string, texto: string): Leitura {
  const m = CREDITO.exec(texto);
  if (m) return { tipo: 'credito', valorCentavos: centavos(m[1], m[2]), estabelecimento: m[3], final: m[4] };
  if (TENTATIVA.test(texto)) return 'informativo';
  return null;
}
