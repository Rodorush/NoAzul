/** A maior distância entre o dia do previsto e o do aviso. O app e a página usam a mesma (`Baixa.kt` e `baixa.ts`). */
const DIAS_MAX = 10;
const DIA_MS = 24 * 60 * 60 * 1000;

/** O lançamento previsto da casa, com os campos que a baixa usa. */
export interface Previsto {
  id: string;
  /** O dia, como "AAAA-MM-DD". */
  data: string;
  natureza: string;
  origem: string;
  conta?: string;
}

/**
 * O previsto que o aviso do banco paga: o da mesma [conta] e da mesma [natureza], até 10 dias antes ou depois do
 * [dia] dele. Vale o mais próximo. `null` sem nenhum e também com dois à mesma distância: aí o aviso lança, e o casal
 * escolhe no app. O previsto da planilha fica como ela diz.
 *
 * @param previstos os previstos com o valor do aviso, com sinal.
 */
export function previstoDoAviso(previstos: Previsto[], conta: string, natureza: string, dia: string): Previsto | null {
  const distancia = (p: Previsto) => Math.abs(Date.parse(p.data) - Date.parse(dia)) / DIA_MS;
  const servem = previstos.filter((p) =>
    p.conta === conta && p.natureza === natureza && p.origem !== 'import' && distancia(p) <= DIAS_MAX);
  const menor = Math.min(...servem.map(distancia));
  const maisPerto = servem.filter((p) => distancia(p) === menor);
  return maisPerto.length === 1 ? maisPerto[0] : null;
}
