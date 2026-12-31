import type { Dia, Mes } from '../regras/dias.ts';
import { FUSO } from '../regras/pendente.ts';

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const MES = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const MES_CURTO = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });

const DIA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const DIA_DA_SEMANA = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' });

/** O valor em reais, com o sinal: "-R$ 1.234,56". Vai em texto para o formatador, sem virar fração. */
export function reais(centavos: number): string {
  const digitos = String(Math.abs(centavos)).padStart(3, '0');
  const sinal = centavos < 0 ? '-' : '';
  return REAIS.format(`${sinal}${digitos.slice(0, -2)}.${digitos.slice(-2)}` as `${number}`);
}

/**
 * A classe da cor de um saldo: verde ou vermelho no real, e azul ou laranja na [projecao]. O zero fica na cor do texto
 * em volta.
 */
export function corDoSaldo(centavos: number, projecao: boolean): string | undefined {
  if (!projecao || centavos === 0) return corDoValor(centavos);
  return centavos > 0 ? 'noAzul' : 'noLaranja';
}

/** A classe da cor do valor de um lançamento: verde no que entra e vermelho no que sai. */
export function corDoValor(centavos: number): string | undefined {
  if (centavos === 0) return undefined;
  return centavos > 0 ? 'entra' : 'negativo';
}

/** "05/12". */
export function diaEMes(dia: Dia): string {
  return `${dia.slice(8)}/${dia.slice(5, 7)}`;
}

/** O dia da semana, sem o "-feira": "terça" ou "sábado". */
export function diaDaSemana(dia: Dia): string {
  return DIA_DA_SEMANA.format(Date.parse(dia)).split('-')[0];
}

/** "05/12/2026". */
export function diaMesEAno(dia: Dia): string {
  return `${diaEMes(dia)}/${dia.slice(0, 4)}`;
}

/** "05/12 17:21", em Brasília, para o [instante] em milissegundos. */
export function diaEHora(instante: number): string {
  return DIA_E_HORA.format(instante).replace(',', '');
}

/** "dez". */
export function mesCurto(mes: Mes): string {
  return MES_CURTO.format(new Date(`${mes}-01T00:00:00Z`)).replace('.', '');
}

/** "dezembro de 2026". */
export function mesPorExtenso(mes: Mes): string {
  return MES.format(new Date(`${mes}-01T00:00:00Z`));
}
