/**
 * Um dia sem hora, em "AAAA-MM-DD", como o Firestore guarda. A ordem do texto é a do calendário. Nunca vira
 * um `Date` no fuso do navegador, em que o dia 1º começa no dia anterior: a conta é toda em UTC.
 */
export type Dia = string;

/** Um mês, em "AAAA-MM". */
export type Mes = string;

const MS_POR_DIA = 86_400_000;

const emMs = (dia: Dia): number => Date.parse(`${dia}T00:00:00Z`);
const doisDigitos = (n: number): string => String(n).padStart(2, '0');

/** Se o [texto] é um mês que existe, em "AAAA-MM". */
export function ehMes(texto: string): boolean {
  return /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(texto);
}

/** Se o [texto] é um dia que existe. "2026-02-30" não é. */
export function ehDia(texto: string): boolean {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(texto)) return false;
  const ms = emMs(texto);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === texto;
}

/**
 * O dia de hoje no relógio do aparelho, como no app. É o único dia que sai do fuso do navegador: os outros vêm
 * do Firestore, em texto.
 */
export function hojeNoAparelho(agora: Date = new Date()): Dia {
  return `${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`;
}

export function maisDias(dia: Dia, dias: number): Dia {
  return new Date(emMs(dia) + dias * MS_POR_DIA).toISOString().slice(0, 10);
}

/** Quantos dias vão de [de] até [ate]. O mesmo dia dá 0. */
export function diasEntre(de: Dia, ate: Dia): number {
  return (emMs(ate) - emMs(de)) / MS_POR_DIA;
}

/** Se o [dia] é sábado ou domingo. */
export function fimDeSemana(dia: Dia): boolean {
  const semana = new Date(emMs(dia)).getUTCDay();
  return semana === 0 || semana === 6;
}

export function mesDe(dia: Dia): Mes {
  return dia.slice(0, 7);
}

export function maisMeses(mes: Mes, meses: number): Mes {
  const [ano, m] = mes.split('-').map(Number);
  const total = ano * 12 + (m - 1) + meses;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${doisDigitos((total % 12) + 1)}`;
}

/** Os meses de [de] a [ate], com os dois. Vazio quando [de] vem depois. */
export function mesesDe(de: Mes, ate: Mes): Mes[] {
  const meses: Mes[] = [];
  for (let mes = de; mes <= ate; mes = maisMeses(mes, 1)) meses.push(mes);
  return meses;
}

/** O dia [n] do [mes], ou o último dia do mês, se ele for mais curto. */
export function diaNoMes(mes: Mes, n: number): Dia {
  const [ano, m] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return `${mes}-${doisDigitos(Math.min(n, ultimo))}`;
}

export function fimDoMes(mes: Mes): Dia {
  return diaNoMes(mes, 31);
}

/** O último mês em que o previsto nasce: o seguinte ao de [hoje]. É o `Recorrencias.horizonte` do app. */
export function horizonte(hoje: Dia): Mes {
  return maisMeses(mesDe(hoje), 1);
}
