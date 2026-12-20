import type { Leitura } from '../tipos.js';
import { VALOR, centavos } from '../valor.js';

const PAGOU = new RegExp(`^Você pagou ${VALOR} a (.+)$`);
const CASHBACK = new RegExp(`^Você ganhou ${VALOR} de cashback$`);
// No canal Gerais, o Mercado Pago mistura transação e propaganda, que às vezes traz valor.
const PROPAGANDA = /empréstimo|prêmio|Promoção|raspe|cofrinho|parcelar em até|retrospectiva|A partir de R\$/i;

/**
 * Os avisos do Mercado Pago vistos nas capturas reais: a compra no cartão de crédito, que vem sem o
 * final, e o cashback, que entra na conta.
 */
export function mercadoPago(titulo: string, texto: string): Leitura {
  let m = PAGOU.exec(titulo);
  if (m && texto.includes('próxima fatura do seu Cartão Mercado Pago')) {
    return { tipo: 'credito', valorCentavos: centavos(m[1], m[2]), estabelecimento: m[3] };
  }
  m = CASHBACK.exec(titulo);
  if (m) return { tipo: 'entrada', valorCentavos: centavos(m[1], m[2]), descricao: 'Cashback Mercado Pago' };
  if (/A fatura fechou/.test(texto) || PROPAGANDA.test(`${titulo} ${texto}`)) return 'informativo';
  return null;
}
