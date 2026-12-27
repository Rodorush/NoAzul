import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { diaNoMes, diasEntre, ehDia, fimDeSemana, fimDoMes, hojeNoAparelho, horizonte, maisDias, maisMeses } from './dias.ts';

// A leste de Greenwich, o dia lido no fuso local já é outro em UTC. A oeste, o lido em UTC é outro no local.
describe.each([
  ['America/Sao_Paulo', 180],
  ['UTC', 0],
  ['Pacific/Auckland', -780],
])('no fuso %s', (fuso, minutos) => {
  const daMaquina = process.env.TZ;

  beforeAll(() => {
    process.env.TZ = fuso;
  });

  afterAll(() => {
    if (daMaquina === undefined) delete process.env.TZ;
    else process.env.TZ = daMaquina;
  });

  test('o fuso trocou', () => {
    expect(new Date(2026, 11, 1).getTimezoneOffset()).toBe(minutos);
  });

  test('a conta de dias passa pelo fim do mês, do ano e pelo 29 de fevereiro', () => {
    expect(maisDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(maisDias('2026-12-01', -1)).toBe('2026-11-30');
    expect(maisDias('2028-02-28', 1)).toBe('2028-02-29');
    expect(maisDias('2027-02-28', 1)).toBe('2027-03-01');
    expect(diasEntre('2026-12-20', '2027-01-20')).toBe(31);
    expect(diasEntre('2026-12-20', '2026-12-20')).toBe(0);
    expect(diasEntre('2026-12-20', '2026-12-19')).toBe(-1);
  });

  test('a troca de horário de verão não tira nem põe um dia', () => {
    // Auckland muda em 27/09/2026 e em 04/04/2027, e o Brasil mudava em 04/11/2018.
    for (const dia of ['2026-09-27', '2027-04-04', '2018-11-04']) {
      expect(maisDias(maisDias(dia, -1), 1)).toBe(dia);
      expect(diasEntre(maisDias(dia, -1), maisDias(dia, 1))).toBe(2);
    }
  });

  test('o fim de semana é o do calendário', () => {
    const semana = ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'];
    expect(semana.map(fimDeSemana)).toEqual([false, true, true, false]);
  });

  test('a conta de meses passa pelo fim do ano nos dois sentidos', () => {
    expect(maisMeses('2026-12', 1)).toBe('2027-01');
    expect(maisMeses('2027-01', -1)).toBe('2026-12');
    expect(maisMeses('2026-11', 14)).toBe('2028-01');
    expect(maisMeses('2026-12', 0)).toBe('2026-12');
  });

  test('o dia que o mês não tem vira o último dele', () => {
    expect(diaNoMes('2027-02', 31)).toBe('2027-02-28');
    expect(diaNoMes('2028-02', 30)).toBe('2028-02-29');
    expect(diaNoMes('2027-04', 31)).toBe('2027-04-30');
    expect(diaNoMes('2027-04', 5)).toBe('2027-04-05');
    expect(fimDoMes('2026-12')).toBe('2026-12-31');
  });

  test('o previsto nasce até o mês seguinte, mesmo no dia 31', () => {
    expect(horizonte('2027-01-31')).toBe('2027-02');
    expect(horizonte('2026-12-01')).toBe('2027-01');
  });

  test('hoje é o dia do relógio do aparelho, do primeiro ao último minuto dele', () => {
    expect(hojeNoAparelho(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
    expect(hojeNoAparelho(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect(hojeNoAparelho(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01');
  });

  test('só é dia o que está no calendário e no formato do Firestore', () => {
    expect(['2026-12-01', '2028-02-29', '0999-01-31'].filter(ehDia)).toHaveLength(3);
    expect(['2026-02-29', '2026-02-30', '2026-04-31', '2026-13-01', '2026-00-10', '2026-12-00', '2026-12-32'].filter(ehDia)).toEqual([]);
    expect(['', '2026-12', '2026-12-1', '2026-12-01T00:00', ' 2026-12-01', '01/12/2026'].filter(ehDia)).toEqual([]);
  });

  test('o dia que não existe é erro, e não outro dia', () => {
    expect(() => maisDias('2026-13-01', 1)).toThrow(RangeError);
  });
});
