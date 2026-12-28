import type { Leitura } from '../tipos.js';
import { VALOR, centavos, outroLado, semDocumento } from '../valor.js';

const PIX_RECEBIDO = new RegExp(`^Você recebeu um Pix de (.+?), (CPF|CNPJ): [\\d.*/-]+ de ${VALOR}\\.?$`);

/**
 * Os avisos da XP vistos nas capturas reais fora do canal de propaganda: o Pix recebido e o da fatura, sem
 * dinheiro movido. O documento vem num campo só dele, e não no nome: com o CNPJ, quem mandou é uma empresa, e com o
 * CPF, pode ser uma pessoa da casa (`OutroLado`).
 */
export function xp(titulo: string, texto: string): Leitura {
  const m = PIX_RECEBIDO.exec(texto);
  if (m && titulo === 'Pix recebido') {
    const [, nome, documento, reais, resto] = m;
    return {
      tipo: 'entrada', valorCentavos: centavos(reais, resto), descricao: `Pix de ${semDocumento(nome)}`,
      ...(documento === 'CPF' && outroLado(nome)),
    };
  }
  if (/^Sua fatura de /.test(texto)) return 'informativo';
  return null;
}
