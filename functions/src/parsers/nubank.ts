import type { Leitura } from '../tipos.js';
import { VALOR, centavos, outroLado, semDocumento } from '../valor.js';

const CREDITO = new RegExp(`^Compra de ${VALOR} APROVADA em (.+?) para o cartão com final (\\d{4})\\.?$`);
const DEBITO = new RegExp(`^Compra de ${VALOR} em (.+?)\\.?$`);
const RECEBIDA = new RegExp(`^Você recebeu uma transferência de ${VALOR} de (.+?)\\.?$`);
const RECEBIDA_SUA = new RegExp(`^Recebemos sua transferência de ${VALOR}\\.?$`);

/** Os avisos do Nubank vistos nas capturas reais: compra no crédito e no débito e transferência recebida. */
export function nubank(titulo: string, texto: string): Leitura {
  let m = CREDITO.exec(texto);
  if (m) return { tipo: 'credito', valorCentavos: centavos(m[1], m[2]), estabelecimento: m[3], final: m[4] };
  m = DEBITO.exec(texto);
  if (m && titulo === 'Compra no débito aprovada') {
    return { tipo: 'debito', valorCentavos: centavos(m[1], m[2]), estabelecimento: m[3] };
  }
  m = RECEBIDA.exec(texto);
  if (m) {
    return { tipo: 'entrada', valorCentavos: centavos(m[1], m[2]), descricao: `Transferência de ${semDocumento(m[3])}`, ...outroLado(m[3]) };
  }
  m = RECEBIDA_SUA.exec(texto);
  if (m) return { tipo: 'entrada', valorCentavos: centavos(m[1], m[2]), descricao: 'Transferência recebida', propria: true };
  return null;
}
