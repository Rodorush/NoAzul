import type { Leitura } from '../tipos.js';
import { VALOR, centavos } from '../valor.js';

const PIX_RECEBIDO = new RegExp(`^Você recebeu um Pix de (.+?), (?:CPF|CNPJ): [\\d.*/-]+ de ${VALOR}\\.?$`);

/**
 * Os avisos da XP vistos nas capturas reais fora do canal de propaganda: o Pix recebido e o da fatura, sem
 * dinheiro movido. O nome do Pix vem com o documento, e por isso não diz se é de uma pessoa da casa (`OutroLado`).
 */
export function xp(titulo: string, texto: string): Leitura {
  const m = PIX_RECEBIDO.exec(texto);
  if (m && titulo === 'Pix recebido') {
    return { tipo: 'entrada', valorCentavos: centavos(m[2], m[3]), descricao: `Pix de ${m[1]}` };
  }
  if (/^Sua fatura de /.test(texto)) return 'informativo';
  return null;
}
