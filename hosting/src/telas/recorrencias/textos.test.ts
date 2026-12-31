import { expect, test } from 'vitest';
import type { Conta, Recorrencia } from '../../regras/modelos.ts';
import { linhasDe } from './textos.ts';

const recorrencia = (descricao: string, resto: Partial<Recorrencia> = {}): Recorrencia => ({
  id: descricao,
  descricao,
  valorCentavos: -100,
  natureza: 'despesa',
  regra: 'fixo',
  dia: 10,
  inicio: null,
  conta: null,
  contraConta: null,
  categoria: null,
  geradoAte: null,
  arquivada: false,
  valorConfirmado: false,
  ...resto,
});
const conta = (id: string, nome: string, fluxoDeCaixa: boolean): Conta => ({
  id,
  nome,
  tipo: 'caixa',
  titular: 'ana',
  banco: null,
  arquivada: false,
  fluxoDeCaixa,
  mae: null,
  recebeCashback: false,
  chequeEspecialCentavos: null,
});
const CASA = {
  contas: [conta('c1', 'Corrente', true), conta('c2', 'Paralela', false), { ...conta('c3', 'Cofre', true), tipo: 'investimento' as const, mae: 'c1' }],
  categorias: [
    { id: 'm', nome: 'Moradia', mae: null, arquivada: false },
    { id: 'a', nome: 'Aluguel', mae: 'm', arquivada: false },
  ],
  recorrencias: [
    recorrencia('Aluguel', { conta: 'c1', categoria: 'a', valorConfirmado: true }),
    recorrencia('Antiga', { conta: 'c2', arquivada: true }),
    recorrencia('Academia', { conta: 'c2' }),
    recorrencia('Salário', { regra: 'util', dia: 5, conta: 'c3' }),
    recorrencia('Guardar', { natureza: 'transferencia', dia: 1, conta: 'c1', contraConta: 'c3' }),
    recorrencia('Resgatar', { natureza: 'transferencia', dia: 2, valorCentavos: 100, conta: 'c1', contraConta: 'c2' }),
    recorrencia('Faxina', { regra: 'semanas', dia: 2, inicio: '2027-01-05' }),
    recorrencia('Feira', { regra: 'semanas', dia: 1, inicio: '2027-01-05' }),
    recorrencia('Padaria', { regra: 'semanas', dia: 1, inicio: '2027-01-09' }),
    recorrencia('Almoço', { regra: 'semanas', dia: 1, inicio: '2027-01-10' }),
  ],
};

const linhas = (comArquivadas: boolean) =>
  linhasDe(CASA, comArquivadas).map((l) => `${l.recorrencia.descricao}: ${l.detalhe}${l.foraDoFluxo ? ' !' : ''}`);

test('a linha diz o dia, a conta e a categoria, e se a conta saiu do fluxo de caixa', () => {
  expect(linhas(false)).toEqual([
    'Aluguel: todo dia 10 · valor confirmado · Corrente · Moradia › Aluguel',
    'Academia: todo dia 10 · Paralela !',
    'Salário: 5º dia útil · Corrente › Cofre',
    'Guardar: todo dia 1 · Corrente → Corrente › Cofre',
    'Resgatar: todo dia 2 · Paralela → Corrente',
    'Faxina: terça, a cada 2 semanas',
    'Feira: toda terça',
    'Padaria: todo sábado',
    'Almoço: todo domingo',
  ]);
});

test('a arquivada só aparece quando pedida, e sem o aviso da conta', () => {
  expect(linhas(true)[1]).toBe('Antiga: Arquivada · todo dia 10 · Paralela');
});
