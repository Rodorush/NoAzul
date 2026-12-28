import { expect, test } from 'vitest';
import type { Recorrencia } from '../../regras/modelos.ts';
import { type Campos, CAMPOS_NOVOS, camposDe, diaDigitado, podeSalvar, recorrenciaDe } from './formulario.ts';

const aluguel: Recorrencia = {
  id: 'r1',
  descricao: 'Aluguel',
  valorCentavos: -150000,
  natureza: 'despesa',
  regra: 'fixo',
  dia: 10,
  conta: 'c1',
  categoria: 'casa',
  geradoAte: null,
  arquivada: false,
  valorConfirmado: false,
};
const salario: Recorrencia = {
  ...aluguel,
  descricao: 'Salário',
  valorCentavos: 500050,
  natureza: 'receita',
  regra: 'util',
  dia: 5,
  conta: null,
  categoria: null,
};
const com = (campos: Partial<Campos>): Campos => ({ ...camposDe(aluguel), ...campos });

test('salvar sem mudar nada devolve a recorrência como estava', () => {
  for (const r of [aluguel, salario, { ...aluguel, valorConfirmado: true }]) {
    expect(podeSalvar(camposDe(r))).toBe(true);
    expect(recorrenciaDe(camposDe(r), 'r1')).toEqual(r);
  }
});

test('o sinal segue o tipo, e a descrição vai sem espaço nas pontas', () => {
  expect(recorrenciaDe(com({ natureza: 'receita', valor: '1.234,56', descricao: '  Aluguel ' }), 'r1')).toMatchObject({
    valorCentavos: 123456,
    natureza: 'receita',
    descricao: 'Aluguel',
  });
});

test('o dia digitado vai até o da regra', () => {
  const dias = (regra: Campos['regra'], textos: string[]) => textos.map((dia) => diaDigitado(com({ regra, dia })));
  expect(dias('fixo', ['1', ' 03 ', '31', '32', '0', '', '1,5', '003', 'x'])).toEqual([1, 3, 31, null, null, null, null, null, null]);
  expect(dias('util', ['1', '23', '24'])).toEqual([1, 23, null]);
});

test.each<[Partial<Campos>, boolean]>([
  [{}, true],
  [{ conta: '', categoria: '' }, true],
  [{ valor: '' }, false],
  [{ valor: '0' }, false],
  [{ valor: 'x' }, false],
  [{ descricao: '  ' }, false],
  [{ dia: '' }, false],
  [{ dia: '31' }, true],
  [{ dia: '31', regra: 'util' }, false],
])('com %j, dá para salvar: %s', (campos, pode) => {
  expect(podeSalvar(com(campos))).toBe(pode);
});

test('a nova começa como despesa num dia fixo, com o resto vazio', () => {
  expect(CAMPOS_NOVOS).toMatchObject({ natureza: 'despesa', regra: 'fixo', valor: '', dia: '' });
  expect(podeSalvar(CAMPOS_NOVOS)).toBe(false);
});
