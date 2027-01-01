import { type Dia, diaNoMes, fimDeSemana, fimDoMes, maisDias, type Mes } from './dias.ts';

/** Os feriados nacionais de data fixa, das Leis 662/1949 e 6.802/1980. */
const FIXOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '12-25'];

/** O Dia Nacional de Zumbi e da Consciência Negra, feriado nacional desde 2024 (Lei 14.759/2023). */
const CONSCIENCIA_NEGRA = '11-20';
const CONSCIENCIA_NEGRA_DESDE = 2024;

/** O domingo de Páscoa do [ano], pelo algoritmo de Meeus/Jones/Butcher, do calendário gregoriano. */
function pascoa(ano: number): Dia {
  const inteiro = (a: number, b: number) => Math.floor(a / b);
  const a = ano % 19;
  const b = inteiro(ano, 100);
  const c = ano % 100;
  const g = inteiro(b - inteiro(b + 8, 25) + 1, 3);
  const h = (19 * a + b - inteiro(b, 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * inteiro(c, 4) - h - (c % 4)) % 7;
  const m = inteiro(a + 11 * h + 22 * l, 451);
  const n = h + l - 7 * m + 114;
  return `${ano}-0${inteiro(n, 31)}-${String((n % 31) + 1).padStart(2, '0')}`;
}

/**
 * Os dias sem expediente bancário do [ano], em ordem, como no calendário da ANBIMA: os feriados nacionais, a
 * segunda e a terça de Carnaval, a Sexta-feira Santa e Corpus Christi. Feriado municipal não entra.
 */
export function feriados(ano: number): Dia[] {
  const domingo = pascoa(ano);
  const fixos = ano >= CONSCIENCIA_NEGRA_DESDE ? [...FIXOS, CONSCIENCIA_NEGRA] : FIXOS;
  const dias = [...fixos.map((dia) => `${ano}-${dia}`), ...[-48, -47, -2, 60].map((n) => maisDias(domingo, n))];
  return [...new Set(dias)].sort();
}

function ehDiaUtil(dia: Dia): boolean {
  return !fimDeSemana(dia) && !feriados(Number(dia.slice(0, 4))).includes(dia);
}

/** O [dia], se ele é dia útil, ou o primeiro dia útil depois dele. */
export function proximoUtil(dia: Dia): Dia {
  let util = dia;
  while (!ehDiaUtil(util)) util = maisDias(util, 1);
  return util;
}

/** O [dia], se ele é dia útil, ou o dia útil mais perto dele, antes ou depois. Na mesma distância, o de antes. */
export function utilMaisProximo(dia: Dia): Dia {
  for (let n = 0; ; n++) {
    const util = [maisDias(dia, -n), maisDias(dia, n)].find(ehDiaUtil);
    if (util !== undefined) return util;
  }
}

/** O [n]-ésimo dia útil do [mes], a partir de 1. Se o mês tem menos, vale o último dele. */
export function enesimoUtil(mes: Mes, n: number): Dia {
  const uteis: Dia[] = [];
  for (let dia = diaNoMes(mes, 1); dia <= fimDoMes(mes) && uteis.length < n; dia = maisDias(dia, 1)) {
    if (ehDiaUtil(dia)) uteis.push(dia);
  }
  return uteis[uteis.length - 1];
}
