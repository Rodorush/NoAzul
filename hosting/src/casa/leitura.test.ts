import { Timestamp } from 'firebase/firestore';
import { describe, expect, test } from 'vitest';
import {
  ancoraDe,
  type Campos,
  cartaoDe,
  categoriaDe,
  compraDe,
  contaDe,
  lancamentoDe,
  pendenteDe,
  pessoaDe,
  recorrenciaDe,
} from './leitura.ts';

const CONTA = { nome: 'Corrente', tipo: 'caixa', titular: 'p1', arquivada: false, fluxoDeCaixa: true };
const CARTAO = { nome: 'Azul', titular: 'p1', contaDebito: 'c1', diaFechamento: 20, diaVencimento: 28, arquivada: false };
const LANCAMENTO = {
  data: '2026-12-10',
  descricao: 'Mercado',
  valorCentavos: -8000,
  status: 'realizado',
  natureza: 'despesa',
  origem: 'manual',
};
const COMPRA = { cartao: 'k1', data: '2026-12-10', descricao: 'Loja', valorCentavos: -5000, parcelas: 1, origem: 'captura' };
const RECORRENCIA = { descricao: 'Aluguel', valorCentavos: -150000, natureza: 'despesa', regra: 'fixo', dia: 10 };
const ANCORA = { data: '2026-12-09', valorCentavos: 200000 };
const AVISO = { pacote: 'com.itau', texto: 'Compra aprovada', postedAt: new Timestamp(1_797_000_000, 123_456_000), status: 'naoEntendida' };

describe('o documento completo', () => {
  test('da pessoa, o uid só diz que ela entrou no app', () => {
    expect(pessoaDe('p1', { nome: 'Ana', nomeCompleto: 'Ana Exemplo', uid: 'x', arquivada: true })).toEqual({
      id: 'p1',
      nome: 'Ana',
      nomeCompleto: 'Ana Exemplo',
      entrouNoApp: true,
      arquivada: true,
    });
    const vazios = { nomeCompleto: null, entrouNoApp: false, arquivada: false };
    expect(pessoaDe('p2', { nome: 'Bia' })).toEqual({ id: 'p2', nome: 'Bia', ...vazios });
  });

  test('o banco que a página não conhece vira null, e os finais saem do texto', () => {
    expect(contaDe('c1', { ...CONTA, banco: 'inter' })).toEqual({ id: 'c1', ...CONTA, banco: 'inter', mae: null, recebeCashback: false, chequeEspecialCentavos: null });
    expect(contaDe('c1', { ...CONTA, mae: 'c0', recebeCashback: true })).toMatchObject({ mae: 'c0', recebeCashback: true });
    expect(contaDe('c1', { ...CONTA, banco: 'outro' })).toEqual({ id: 'c1', ...CONTA, banco: null, mae: null, recebeCashback: false, chequeEspecialCentavos: null });
    expect(cartaoDe('k1', { ...CARTAO, banco: 'bb', finais: '0001,5678' })).toEqual({ id: 'k1', ...CARTAO, banco: 'bb', finais: ['0001', '5678'], limiteCentavos: null });
    expect(cartaoDe('k1', CARTAO)).toEqual({ id: 'k1', ...CARTAO, banco: null, finais: [], limiteCentavos: null });
  });

  test('o que falta e não é obrigatório vira null', () => {
    const vazios = { conta: null, categoria: null, contraConta: null, recorrencia: null, cartao: null, captura: null, valorConfirmado: false };
    expect(lancamentoDe('l1', LANCAMENTO)).toEqual({ id: 'l1', ...LANCAMENTO, ...vazios });
    expect(compraDe('a1', COMPRA)).toEqual({ id: 'a1', ...COMPRA, final: null, categoria: null, captura: null, estornadaEm: null, foraDaMedia: false, prevista: false });
    expect(ancoraDe('caixa-2026-12-09', ANCORA)).toEqual({ conta: null, ...ANCORA });
    const semMes = { inicio: null, conta: null, contraConta: null, categoria: null, geradoAte: null, arquivada: false, valorConfirmado: false };
    expect(recorrenciaDe('r1', RECORRENCIA)).toEqual({ id: 'r1', ...RECORRENCIA, ...semMes });
    expect(categoriaDe('t', { nome: 'Transporte' })).toEqual({ id: 't', nome: 'Transporte', mae: null, arquivada: false });
  });

  test('o que não falta passa inteiro', () => {
    const cheio = { conta: 'c1', categoria: 'u', contraConta: 'c2', recorrencia: 'r1', cartao: 'k1', captura: 'x', valorConfirmado: true };
    expect(lancamentoDe('l1', { ...LANCAMENTO, ...cheio })).toEqual({ id: 'l1', ...LANCAMENTO, ...cheio });
    const estornada = { ...COMPRA, final: '0001', categoria: 'u', captura: 'x', estornadaEm: '2026-12-12', foraDaMedia: true, prevista: true };
    expect(compraDe('a1', estornada)).toEqual({ id: 'a1', ...estornada });
    const salario = { ...RECORRENCIA, natureza: 'receita', regra: 'util', conta: 'c1', categoria: 'u', geradoAte: '2027-01', arquivada: true, valorConfirmado: true };
    expect(recorrenciaDe('r1', salario)).toEqual({ id: 'r1', inicio: null, contraConta: null, ...salario });
    const guardar = { ...salario, regra: 'semanas', dia: 2, inicio: '2027-01-05', natureza: 'transferencia', contraConta: 'c2' };
    expect(recorrenciaDe('r1', guardar)).toEqual({ id: 'r1', ...guardar });
    expect(ancoraDe('conta-c1-2026-12-09', { ...ANCORA, conta: 'c1' })).toEqual({ ...ANCORA, conta: 'c1' });
    expect(categoriaDe('u', { nome: 'Uber', mae: 't', arquivada: true })).toEqual({ id: 'u', nome: 'Uber', mae: 't', arquivada: true });
  });
});

describe('o documento que não serve fica de fora', () => {
  const sem = (d: Campos, campo: string) => Object.fromEntries(Object.entries(d).filter(([nome]) => nome !== campo));

  test.each([
    ['pessoa', pessoaDe, { nome: 'Ana' }, ['nome']],
    ['conta', contaDe, CONTA, ['nome', 'tipo', 'titular']],
    ['cartão', cartaoDe, CARTAO, ['nome', 'titular', 'contaDebito', 'diaFechamento', 'diaVencimento']],
    ['categoria', categoriaDe, { nome: 'Transporte' }, ['nome']],
    ['lançamento', lancamentoDe, LANCAMENTO, Object.keys(LANCAMENTO)],
    ['compra', compraDe, COMPRA, Object.keys(COMPRA)],
    ['recorrência', recorrenciaDe, RECORRENCIA, Object.keys(RECORRENCIA)],
    ['âncora', ancoraDe, ANCORA, Object.keys(ANCORA)],
    ['aviso', pendenteDe, AVISO, Object.keys(AVISO)],
  ] as const)('%s sem um campo obrigatório, ou com ele de outro tipo', (_, ler, documento, obrigatorios) => {
    for (const campo of obrigatorios) {
      expect(ler('x', sem(documento, campo)), `sem ${campo}`).toBeNull();
      expect(ler('x', { ...documento, [campo]: null }), `${campo} null`).toBeNull();
      expect(ler('x', { ...documento, [campo]: ['x'] }), `${campo} de outro tipo`).toBeNull();
    }
  });

  test('o valor que a página não conhece, o dia que não existe e os centavos com fração', () => {
    expect(contaDe('c1', { ...CONTA, tipo: 'poupanca' })).toBeNull();
    expect(lancamentoDe('l1', { ...LANCAMENTO, status: 'cancelado' })).toBeNull();
    expect(lancamentoDe('l1', { ...LANCAMENTO, data: '2026-02-30' })).toBeNull();
    expect(lancamentoDe('l1', { ...LANCAMENTO, valorCentavos: -80.5 })).toBeNull();
    expect(ancoraDe('x', { ...ANCORA, data: '2026-12-9' })).toBeNull();
    expect(recorrenciaDe('r1', { ...RECORRENCIA, regra: 'semanal' })).toBeNull();
    // A de semanas sem o começo ou o intervalo não tem dia nenhum.
    for (const campos of [{}, { inicio: '2027-02-30' }, { inicio: 20270105 }, { inicio: '2027-01-05', dia: 0 }]) {
      expect(recorrenciaDe('r1', { ...RECORRENCIA, regra: 'semanas', ...campos }), JSON.stringify(campos)).toBeNull();
    }
    // Sem o último mês gerado, o previsto apagado renasceria.
    for (const geradoAte of ['2026-13', '2026-1', '2026-12-01', 202612]) {
      expect(recorrenciaDe('r1', { ...RECORRENCIA, geradoAte }), `${geradoAte}`).toBeNull();
    }
  });
});

test('o aviso espera na caixa só nos dois status, e o motivo é só do que faltou cadastro', () => {
  const lido = { id: 'a1', pacote: 'com.itau', titulo: null, texto: 'Compra aprovada', postedAt: 1_797_000_000_123.456 };
  expect(pendenteDe('a1', { ...AVISO, userId: 'ana', canal: 'x' })).toEqual({ ...lido, status: 'naoEntendida', motivo: null });
  const semCadastro = { ...AVISO, titulo: 'Loja', status: 'semCadastro' };
  const { id, ...resto } = { ...lido, titulo: 'Loja', status: 'semCadastro' };
  expect(pendenteDe(id, { ...semCadastro, motivo: 'semCartao' })).toEqual({ id, ...resto, motivo: 'semCartao' });
  expect(pendenteDe(id, { ...semCadastro, motivo: 'motivoNovo' })?.motivo).toBeNull();
  expect(pendenteDe(id, { ...AVISO, motivo: 'semCartao' })?.motivo).toBeNull();
  for (const status of ['nova', 'lancada', 'ignorada', 'duplicada']) expect(pendenteDe('a1', { ...AVISO, status })).toBeNull();
});

test('a conta sem a marca do fluxo de caixa segue o tipo', () => {
  const { fluxoDeCaixa: _, ...antiga } = CONTA;
  expect(contaDe('c1', antiga)?.fluxoDeCaixa).toBe(true);
  expect(contaDe('c1', { ...antiga, tipo: 'investimento' })?.fluxoDeCaixa).toBe(false);
  expect(contaDe('c1', { ...CONTA, tipo: 'investimento' })?.fluxoDeCaixa).toBe(true);
  expect(contaDe('c1', CONTA)?.mae).toBeNull();
  expect(contaDe('c1', { ...CONTA, tipo: 'investimento', mae: 'c2' })?.mae).toBe('c2');
});

test('o estorno com um dia que não existe não estorna a compra', () => {
  expect(compraDe('a1', { ...COMPRA, estornadaEm: '2026-02-30' })?.estornadaEm).toBeNull();
});
