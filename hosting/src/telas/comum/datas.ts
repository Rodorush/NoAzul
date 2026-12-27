import { type Dia, ehDia } from '../../regras/dias.ts';

export const DATA_MIN: Dia = '2000-01-01';
export const DATA_MAX: Dia = '2099-12-31';

/** Se o [texto] do campo de data é um dia de verdade. O ano digitado pela metade, como "0202", não é. */
export function dataValida(texto: string): boolean {
  return ehDia(texto) && texto >= DATA_MIN && texto <= DATA_MAX;
}
