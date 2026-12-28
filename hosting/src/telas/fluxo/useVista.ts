import { type Dispatch, type SetStateAction, useState } from 'react';
import { hojeNoAparelho, type Mes, mesDe } from '../../regras/dias.ts';

/**
 * O que o fluxo de caixa mostra: um mês, no total ou na conta escolhida. O mês é também o dos relatórios. Começa no mês
 * de hoje e no total. Fica só na memória: no endereço, iria para o histórico do navegador.
 */
export type Vista = {
  mes: Mes;
  mudarMes: Dispatch<SetStateAction<Mes>>;
  escolhida: string | null;
  escolher: Dispatch<SetStateAction<string | null>>;
};

export function useVista(): Vista {
  const [mes, mudarMes] = useState(() => mesDe(hojeNoAparelho()));
  const [escolhida, escolher] = useState<string | null>(null);
  return { mes, mudarMes, escolhida, escolher };
}
