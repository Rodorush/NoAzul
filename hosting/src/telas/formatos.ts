import type { Dia, Mes } from '../regras/dias.ts';

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const MES = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** O valor em reais, com o sinal: "-R$ 1.234,56". Vai em texto para o formatador, sem virar fração. */
export function reais(centavos: number): string {
  const digitos = String(Math.abs(centavos)).padStart(3, '0');
  const sinal = centavos < 0 ? '-' : '';
  return REAIS.format(`${sinal}${digitos.slice(0, -2)}.${digitos.slice(-2)}` as `${number}`);
}

/** "05/12". */
export function diaEMes(dia: Dia): string {
  return `${dia.slice(8)}/${dia.slice(5, 7)}`;
}

/** "05/12/2026". */
export function diaMesEAno(dia: Dia): string {
  return `${diaEMes(dia)}/${dia.slice(0, 4)}`;
}

/** "dezembro de 2026". */
export function mesPorExtenso(mes: Mes): string {
  return MES.format(new Date(`${mes}-01T00:00:00Z`));
}
