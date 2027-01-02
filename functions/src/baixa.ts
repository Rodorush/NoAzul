/** A maior distância entre o dia do previsto e o do aviso. O app e a página usam a mesma (`Baixa.kt` e `baixa.ts`). */
const DIAS_MAX = 10;
/**
 * A do dia da compra prevista, menor porque o cartão tem muito mais compras, e duas de lojas diferentes podem ter o mesmo
 * valor. Daí até 10 dias, o app e a página perguntam (`CompraPrevista.kt` e `compraPrevista.ts`).
 */
const DIAS_DA_COMPRA_MAX = 3;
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
  const servem = previstos.filter((p) => p.conta === conta && p.natureza === natureza && p.origem !== 'import');
  return maisPerto(servem, dia, DIAS_MAX);
}

/** A compra no cartão que o casal espera, com os campos que a confirmação usa. */
export interface CompraPrevista {
  id: string;
  /** O dia, como "AAAA-MM-DD". */
  data: string;
  parcelas: number;
  /** O final do cartão. Falta na que está "Sem final". */
  final?: string;
  categoria?: string;
  foraDaMedia?: boolean;
}

/**
 * A compra prevista que o aviso do banco confirma: a do mesmo [final], até 3 dias antes ou depois do [dia] dele. A que
 * está sem final, ou o aviso que não o diz, serve a qualquer um. Vale a mais próxima. `null` sem nenhuma e também com duas
 * à mesma distância, como em [previstoDoAviso]. A parcelada fica de fora, porque o aviso não diz as parcelas.
 *
 * @param previstas as previstas do cartão com o valor do aviso.
 */
export function previstaDoAviso(previstas: CompraPrevista[], final: string | undefined, dia: string): CompraPrevista | null {
  const servem = previstas.filter((p) => p.parcelas === 1 && (!p.final || !final || p.final === final));
  return maisPerto(servem, dia, DIAS_DA_COMPRA_MAX);
}

/** O único dos [previstos] que está mais perto do [dia], até [diasMax] dias antes ou depois, ou `null` sem nenhum ou com dois. */
function maisPerto<T extends { data: string }>(previstos: T[], dia: string, diasMax: number): T | null {
  const distancia = (p: T) => Math.abs(Date.parse(p.data) - Date.parse(dia)) / DIA_MS;
  const perto = previstos.filter((p) => distancia(p) <= diasMax);
  const menor = Math.min(...perto.map(distancia));
  const achados = perto.filter((p) => distancia(p) === menor);
  return achados.length === 1 ? achados[0] : null;
}
