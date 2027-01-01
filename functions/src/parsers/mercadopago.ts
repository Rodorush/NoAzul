import type { Leitura } from '../tipos.js';
import { VALOR, centavos, outroLado, semDocumento } from '../valor.js';

const PAGOU = new RegExp(`^Você pagou ${VALOR} a (.+)$`);
const ESTORNO = new RegExp(`^(.+) te devolveu ${VALOR}$`);
const CASHBACK = new RegExp(`^Você ganhou ${VALOR} de cashback$`);
const RECEBEU = new RegExp(`^Você recebeu ${VALOR}$`);
// O texto exigido é o do Pix: o mesmo canal traz propaganda, que também pode começar por "Você recebeu".
const PIX_RECEBIDO = /^O valor que (.+?) te transferiu via Pix(?=\s|\.|$)/;
// No canal Gerais, o Mercado Pago mistura transação e propaganda, que às vezes traz valor.
const PROPAGANDA = /empréstimo|prêmio|Promoção|raspe|cofrinho|parcelar em até|retrospectiva|A partir de R\$|Concorra a R\$|número\(s\) da sorte|Financie o seu/i;
// As ofertas de parcelar, pelo começo do texto delas: um aviso de dinheiro ainda sem parser pode citar o Mercado Parcelado.
const OFERTA_DE_PARCELAR = /^(?:[^,]+, você tem \d+ compras elegíveis somando R\$|Aproveite o Mercado Parcelado para comprar|Aproveite e parcele suas compras|Aproveite antes que expire, use já para comprar)/;

/**
 * Os avisos do Mercado Pago vistos nas capturas reais: a compra no cartão de crédito, que vem sem o
 * final, o estorno dela, o cashback e o Pix recebido.
 */
export function mercadoPago(titulo: string, texto: string): Leitura {
  let m = PAGOU.exec(titulo);
  if (m) {
    // Pagamento nunca é propaganda, ainda que o nome da loja pareça: o que não é do cartão vai para o casal ver.
    if (!texto.includes('próxima fatura do seu Cartão Mercado Pago')) return null;
    return { tipo: 'credito', valorCentavos: centavos(m[1], m[2]), estabelecimento: m[3] };
  }
  m = ESTORNO.exec(titulo);
  if (m) return { tipo: 'estorno', valorCentavos: centavos(m[2], m[3]), estabelecimento: m[1] };
  m = CASHBACK.exec(titulo);
  if (m) return { tipo: 'cashback', valorCentavos: centavos(m[1], m[2]), descricao: 'Cashback Mercado Pago' };
  m = RECEBEU.exec(titulo);
  const pix = m && PIX_RECEBIDO.exec(texto);
  if (m && pix) {
    return { tipo: 'entrada', valorCentavos: centavos(m[1], m[2]), descricao: `Pix de ${semDocumento(pix[1])}`, ...outroLado(pix[1]) };
  }
  if (/A fatura fechou/.test(texto) || PROPAGANDA.test(`${titulo} ${texto}`) || OFERTA_DE_PARCELAR.test(texto)) return 'informativo';
  return null;
}
