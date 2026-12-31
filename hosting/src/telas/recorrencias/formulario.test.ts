import { expect, test } from 'vitest';
import type { Conta, Recorrencia } from '../../regras/modelos.ts';
import { type Campos, CAMPOS_NOVOS, camposDe, comNatureza, diaDigitado, podeSalvar, recorrenciaDe } from './formulario.ts';

const conta = (id: string, fluxoDeCaixa: boolean): Conta => ({
  id,
  nome: id,
  tipo: 'caixa',
  titular: 'ana',
  banco: null,
  arquivada: false,
  fluxoDeCaixa,
  mae: null,
  recebeCashback: false,
  chequeEspecialCentavos: null,
});
const CONTAS = [conta('c1', true), conta('fora', false)];

const aluguel: Recorrencia = {
  id: 'r1',
  descricao: 'Aluguel',
  valorCentavos: -150000,
  natureza: 'despesa',
  regra: 'fixo',
  dia: 10,
  inicio: null,
  conta: 'c1',
  contraConta: null,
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
const guardar: Recorrencia = { ...aluguel, descricao: 'Guardar', natureza: 'transferencia', contraConta: 'fora', categoria: null };
const faxina: Recorrencia = { ...aluguel, descricao: 'Faxina', regra: 'semanas', dia: 2, inicio: '2027-01-05' };
const com = (campos: Partial<Campos>): Campos => ({ ...camposDe(aluguel), ...campos });

test('salvar sem mudar nada devolve a recorrência como estava', () => {
  for (const r of [aluguel, salario, { ...aluguel, valorConfirmado: true }, guardar, { ...guardar, valorCentavos: 2000 }, faxina]) {
    expect(podeSalvar(camposDe(r))).toBe(true);
    expect(recorrenciaDe(camposDe(r), 'r1', CONTAS, null)).toEqual(r);
  }
});

test('o sinal segue o tipo, e a descrição vai sem espaço nas pontas', () => {
  expect(recorrenciaDe(com({ natureza: 'receita', valor: '1.234,56', descricao: '  Aluguel ' }), 'r1', CONTAS, null)).toMatchObject({
    valorCentavos: 123456,
    natureza: 'receita',
    descricao: 'Aluguel',
  });
});

test('a transferência vai de uma conta para outra, sem categoria, e a conta é a do fluxo de caixa', () => {
  const de = (de: string, para: string) => recorrenciaDe(com({ natureza: 'transferencia', valor: '20', de, para }), 'r1', CONTAS, null);
  expect(de('c1', 'fora')).toMatchObject({ valorCentavos: -2000, conta: 'c1', contraConta: 'fora', categoria: null });
  expect(de('fora', 'c1')).toMatchObject({ valorCentavos: 2000, conta: 'c1', contraConta: 'fora', categoria: null });
});

test('a conta que saiu do fluxo dá lugar à outra ponta, se ela está nele, e com as duas fora a gravada fica', () => {
  const resgatar: Recorrencia = { ...guardar, valorCentavos: 2000 };
  const salvar = (r: Recorrencia, contas: Conta[]) => recorrenciaDe(camposDe(r), 'r1', contas, r);
  const soAOutra = [conta('c1', false), conta('fora', true)];
  expect(salvar(guardar, soAOutra)).toMatchObject({ valorCentavos: 150000, conta: 'fora', contraConta: 'c1' });
  expect(salvar(resgatar, soAOutra)).toMatchObject({ valorCentavos: -2000, conta: 'fora', contraConta: 'c1' });
  const nenhuma = [conta('c1', false), conta('fora', false)];
  expect(salvar(guardar, nenhuma)).toEqual(guardar);
  expect(salvar(resgatar, nenhuma)).toEqual(resgatar);
});

test('trocar o tipo põe a conta escolhida em De, e voltar não a perde', () => {
  const transferencia = comNatureza(camposDe(aluguel), 'transferencia');
  expect(transferencia).toMatchObject({ de: 'c1', para: '' });
  expect(comNatureza({ ...transferencia, de: 'fora' }, 'transferencia').de).toBe('fora');
  expect(recorrenciaDe(comNatureza(transferencia, 'despesa'), 'r1', CONTAS, null)).toEqual(aluguel);
});

test('o dia digitado vai até o da regra', () => {
  const dias = (regra: Campos['regra'], textos: string[]) => textos.map((dia) => diaDigitado(com({ regra, dia })));
  expect(dias('fixo', ['1', ' 03 ', '31', '32', '0', '', '1,5', '003', 'x'])).toEqual([1, 3, 31, null, null, null, null, null, null]);
  expect(dias('util', ['1', '23', '24'])).toEqual([1, 23, null]);
  expect(dias('semanas', ['1', '4', '5'])).toEqual([1, 4, null]);
});

test('só a de semanas grava o começo, mesmo com ele escolhido', () => {
  const campos = com({ dia: '2', inicio: '2027-01-05' });
  expect(recorrenciaDe(campos, 'r1', CONTAS, null)).toMatchObject({ regra: 'fixo', inicio: null });
  expect(recorrenciaDe({ ...campos, regra: 'semanas' }, 'r1', CONTAS, null)).toMatchObject({ regra: 'semanas', dia: 2, inicio: '2027-01-05' });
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
  [{ dia: '2', regra: 'semanas', inicio: '2027-01-05' }, true],
  [{ dia: '5', regra: 'semanas', inicio: '2027-01-05' }, false],
  [{ dia: '2', regra: 'semanas', inicio: '' }, false],
  [{ dia: '2', regra: 'semanas', inicio: '0202-01-05' }, false],
  [{ natureza: 'transferencia', de: 'c1', para: 'fora' }, true],
  [{ natureza: 'transferencia', de: 'c1', para: '' }, false],
  [{ natureza: 'transferencia', de: '', para: 'fora' }, false],
  [{ natureza: 'transferencia', de: 'c1', para: 'c1' }, false],
])('com %j, dá para salvar: %s', (campos, pode) => {
  expect(podeSalvar(com(campos))).toBe(pode);
});

test('a nova começa como despesa num dia fixo, com o resto vazio', () => {
  expect(CAMPOS_NOVOS).toMatchObject({ natureza: 'despesa', regra: 'fixo', valor: '', dia: '' });
  expect(podeSalvar(CAMPOS_NOVOS)).toBe(false);
});
