import type { Leitura } from '../tipos.js';

/** Os avisos da XP vistos nas capturas reais fora do canal de propaganda: o da fatura, sem dinheiro movido. */
export function xp(_titulo: string, texto: string): Leitura {
  if (/^Sua fatura de /.test(texto)) return 'informativo';
  return null;
}
