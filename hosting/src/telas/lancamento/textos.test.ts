import { describe, expect, test } from 'vitest';
import type { LugarConhecido } from '../../regras/lugaresConhecidos.ts';
import type { Cartao, Compra, Conta } from '../../regras/modelos.ts';
import { nomesDe } from '../comum/opcoes.ts';
import { textoDasParcelas, textoDeOndeCaiu, textoDoEstorno, textoDoLugar } from './textos.ts';

const azul: Cartao = {
  id: 'azul',
  nome: 'Azul',
  titular: 'p1',
  banco: null,
  finais: [],
  limiteCentavos: null,
  contaDebito: 'c1',
  diaFechamento: 20,
  diaVencimento: 28,
  arquivada: false,
};

const compra: Compra = {
  id: 'a',
  cartao: 'azul',
  final: null,
  data: '2026-12-10',
  descricao: 'a',
  valorCentavos: -9000,
  parcelas: 1,
  categoria: null,
  origem: 'manual',
  captura: null,
  estornadaEm: null,
  foraDaMedia: false,
  prevista: false,
};

const conta = (id: string, nome: string): Conta => ({
  id,
  nome,
  tipo: 'caixa',
  titular: 'p1',
  banco: null,
  arquivada: false,
  fluxoDeCaixa: true,
  mae: null,
  recebeCashback: false,
  chequeEspecialCentavos: null,
});

const nomes = nomesDe({
  contas: [conta('c1', 'Corrente'), conta('c2', 'Carteira'), conta('r', 'Reserva')],
  cartoes: [azul],
  categorias: [
    { id: 't', nome: 'Transporte', mae: null, arquivada: false },
    { id: 'u', nome: 'Uber', mae: 't', arquivada: false },
  ],
  nomesDosLugares: [],
});

describe('o lugar já usado', () => {
  const texto = (lugar: Partial<LugarConhecido>) =>
    textoDoLugar({ nome: 'x', natureza: null, conta: null, para: null, cartao: null, final: null, categoria: null, ...lugar }, nomes);

  test('diz o tipo, a conta ou o cartão com o final e a categoria', () => {
    expect(texto({ natureza: 'despesa', conta: 'c2', categoria: 'u' })).toBe('Despesa · Carteira · Transporte › Uber');
    expect(texto({ natureza: 'receita', conta: 'c1' })).toBe('Receita · Corrente');
    expect(texto({ cartao: 'azul', categoria: 't' })).toBe('Cartão · Azul · Transporte');
    expect(texto({ cartao: 'azul', final: '1111', categoria: 't' })).toBe('Cartão · Azul · final 1111 · Transporte');
    expect(texto({ natureza: 'transferencia', conta: 'c1', para: 'r' })).toBe('Transferência · Corrente → Reserva');
  });

  test('o que ele não preenche não aparece', () => {
    expect(texto({ natureza: 'despesa' })).toBe('Despesa');
    expect(texto({ categoria: 't' })).toBe('Cartão · Transporte');
    expect(texto({ natureza: 'transferencia' })).toBe('Transferência');
  });
});

describe('no formulário da compra', () => {
  test('a dica diz em que fatura ela cai', () => {
    expect(textoDasParcelas(azul, '2026-12-19', 1)).toBe('Entra na fatura que vence em 28/12/2026.');
    expect(textoDasParcelas(azul, '2026-12-20', 1)).toBe('Entra na fatura que vence em 28/01/2027.');
    // 28/02/2027 é domingo.
    expect(textoDasParcelas(azul, '2026-12-19', 3)).toBe('Uma parcela em cada fatura, de 28/12/2026 a 01/03/2027.');
  });

  test('o estorno risca a compra, ou vira crédito quando a fatura já fechou', () => {
    const estornada = (estornadaEm: string | null) => textoDoEstorno({ ...compra, estornadaEm }, azul)?.replaceAll('\u00a0', ' ') ?? null;
    expect(estornada('2026-12-19')).toBe('A compra fica riscada e sai da soma da fatura.');
    expect(estornada('2026-12-20')).toBe(
      'A fatura da compra já tinha fechado nesse dia: o crédito de R$ 90,00 entra na que vence em 28/01/2027.',
    );
    expect(estornada('2026-12-09')).toBeNull();
    expect(estornada(null)).toBeNull();
  });

  test('a salva fora da fatura aberta diz em qual caiu', () => {
    const caiu = (resto: Partial<Compra>) => textoDeOndeCaiu({ ...compra, ...resto }, azul, '2026-12-18');
    expect(caiu({})).toBeNull();
    // 28/11/2026 é sábado.
    expect(caiu({ data: '2026-11-10' })).toBe('A compra está na fatura Azul que vence em 30/11/2026.');
    expect(caiu({ data: '2026-12-20', prevista: true })).toBe('A compra prevista está na fatura Azul que vence em 28/01/2027.');
    expect(caiu({ data: '2026-12-20', prevista: true, parcelas: 3 })).toBe('A primeira parcela está na fatura Azul que vence em 28/01/2027.');
    // A prevista atrasada conta hoje, e está na aberta.
    expect(caiu({ data: '2026-11-10', prevista: true })).toBeNull();
  });
});
