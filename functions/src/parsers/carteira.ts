import { VALOR, centavos } from '../valor.js';

const COMPRA = new RegExp(`^${VALOR} com .+$`);
const RECUSADA = new RegExp(`^RECUSADA: ${VALOR} com .+$`);
const PIX = new RegExp(`^Seu Pix de ${VALOR} foi concluído$`);
const PIX_PAGO = /^Você pagou .+$/;

/**
 * O valor, em centavos, dos avisos da Carteira do Google vistos nas capturas reais: a compra por
 * aproximação, com a loja no título e "R$ <valor> com <cartão>" no texto, e o Pix por aproximação,
 * "Seu Pix de R$ <valor> foi concluído". Só o valor importa: o aviso não diz se a compra foi no
 * crédito ou no débito, e ele serve para achar o aviso do banco da mesma operação. A compra recusada, com
 * "RECUSADA:" antes do valor, é `'informativo'`. `null` para o formato que não é um desses.
 */
export function lerCarteira(titulo: string, texto: string): number | 'informativo' | null {
  let m = COMPRA.exec(texto);
  if (m && titulo) return centavos(m[1], m[2]);
  m = PIX.exec(titulo);
  if (m && PIX_PAGO.test(texto)) return centavos(m[1], m[2]);
  if (RECUSADA.test(texto)) return 'informativo';
  return null;
}
