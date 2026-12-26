import type { Leitura } from '../tipos.js';
import { VALOR, centavos, outroLado, semDocumento } from '../valor.js';

const CREDITO = new RegExp(`^Compra de ${VALOR} APROVADA em (.+?) para o cartão com final (\\d{4})\\.?$`);
const NEGADA = new RegExp(`^Compra de ${VALOR} NEGADA em `);
const DEBITO = new RegExp(`^Compra de ${VALOR} em (.+?)\\.?$`);
const RECEBIDA = new RegExp(`^Você recebeu uma transferência de ${VALOR} de (.+?)\\.?$`);
const RECEBIDA_DE_EMPRESA = new RegExp(`^Você recebeu uma transferência de (.+?), CNPJ: [\\d.*/-]+ no valor: ${VALOR}\\.?$`);
const RECEBIDA_SUA = new RegExp(`^Recebemos sua transferência de ${VALOR}\\.?$`);

/**
 * Os avisos do Nubank vistos nas capturas reais: compra no crédito e no débito e transferência recebida. A
 * compra negada não move dinheiro.
 */
export function nubank(titulo: string, texto: string): Leitura {
  let m = CREDITO.exec(texto);
  if (m) return { tipo: 'credito', valorCentavos: centavos(m[1], m[2]), estabelecimento: m[3], final: m[4] };
  if (NEGADA.test(texto)) return 'informativo';
  m = DEBITO.exec(texto);
  if (m && titulo === 'Compra no débito aprovada') {
    return { tipo: 'debito', valorCentavos: centavos(m[1], m[2]), estabelecimento: m[3] };
  }
  m = RECEBIDA.exec(texto);
  if (m) {
    return { tipo: 'entrada', valorCentavos: centavos(m[1], m[2]), descricao: `Transferência de ${semDocumento(m[3])}`, ...outroLado(m[3]) };
  }
  m = RECEBIDA_DE_EMPRESA.exec(texto);
  // Com o CNPJ, é a conta de uma empresa, que não está no app: a pessoa fica de fora, mesmo que seja da casa.
  if (m) return { tipo: 'entrada', valorCentavos: centavos(m[2], m[3]), descricao: `Transferência de ${semDocumento(m[1])}` };
  m = RECEBIDA_SUA.exec(texto);
  if (m) return { tipo: 'entrada', valorCentavos: centavos(m[1], m[2]), descricao: 'Transferência recebida', propria: true };
  return null;
}
