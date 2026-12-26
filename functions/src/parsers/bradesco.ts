import type { Leitura } from '../tipos.js';
import { VALOR, centavos, outroLado, semDocumento } from '../valor.js';

const DEBITO = new RegExp(`^Você fez uma compra com seu cartão de débito final (\\d{4}), de ${VALOR}, em: (.+?)\\.?$`);
const SAQUE = new RegExp(`^Você fez um saque com o cartão de débito final \\d{4} de ${VALOR} no caixa eletrônico `);
const PIX_RECEBIDO = new RegExp(`^Você recebeu um Pix de ${VALOR} de (.+?)\\.?$`);
const PIX_ENVIADO = new RegExp(`^Você enviou um Pix de ${VALOR} pra (.+?)\\.?$`);
const TED = new RegExp(`^Você recebeu uma transferência \\(TED\\) de ${VALOR} do banco (\\d+)`);

/**
 * Os avisos do Bradesco vistos nas capturas reais: compra no débito, saque, Pix recebido e enviado e TED
 * recebida. Da TED fica só o banco de origem, sem agência nem conta.
 */
export function bradesco(titulo: string, texto: string): Leitura {
  let m = DEBITO.exec(texto);
  if (m) return { tipo: 'debito', valorCentavos: centavos(m[2], m[3]), estabelecimento: m[4], final: m[1] };
  m = SAQUE.exec(texto);
  if (m) return { tipo: 'saque', valorCentavos: centavos(m[1], m[2]) };
  m = PIX_RECEBIDO.exec(texto);
  if (m && titulo === 'Pix recebido') {
    return { tipo: 'entrada', valorCentavos: centavos(m[1], m[2]), descricao: `Pix de ${semDocumento(m[3])}`, ...outroLado(m[3]) };
  }
  m = PIX_ENVIADO.exec(texto);
  if (m && titulo === 'Pix enviado') {
    return { tipo: 'saida', valorCentavos: centavos(m[1], m[2]), descricao: `Pix para ${semDocumento(m[3])}`, ...outroLado(m[3]) };
  }
  m = TED.exec(texto);
  if (m) return { tipo: 'entrada', valorCentavos: centavos(m[1], m[2]), descricao: `TED do banco ${m[3]}` };
  return null;
}
