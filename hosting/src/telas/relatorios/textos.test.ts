import { describe, expect, test } from 'vitest';
import type { Categoria, Compra, Lancamento } from '../../regras/modelos.ts';
import type { ItemDoRelatorio, Relatorio } from '../../regras/relatorio.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { itemNaTela, nomeDaParte, nomeDoGrupo, textoDaMedia, textoMedia, textoReal } from './textos.ts';

const HOJE = '2027-03-10';

/** O texto com o espaço comum no lugar do que não quebra a linha, que o formatador põe depois do "R$". */
const comum = (texto: string | null) => texto?.replaceAll('\u00a0', ' ') ?? null;

const nomes: Nomes = { conta: () => 'Corrente', cartao: () => 'Azul', categoria: () => null };

const lancamento = (resto: Partial<Lancamento>): Lancamento => ({
  id: 'l1',
  data: '2027-03-05',
  descricao: 'Aluguel',
  valorCentavos: -150000,
  status: 'realizado',
  natureza: 'despesa',
  origem: 'manual',
  conta: 'c1',
  categoria: null,
  contraConta: null,
  recorrencia: null,
  cartao: null,
  captura: null,
  valorConfirmado: false,
  ...resto,
});

const compra: Compra = {
  id: 'k1',
  cartao: 'azul',
  data: '2027-02-25',
  descricao: 'Loja',
  valorCentavos: -9000,
  parcelas: 3,
  categoria: null,
  origem: 'captura',
  captura: null,
  estornadaEm: null,
};

describe('um item', () => {
  const comuns = { mes: '2027-03', data: '2027-03-05', valorCentavos: 150000, previsto: false, podeMudar: false };
  const naTela = (item: ItemDoRelatorio) => {
    const { id, nome, detalhe } = itemNaTela(item, nomes);
    return [id, nome, comum(detalhe)];
  };

  test('o lançamento diz o dia, o que falta acontecer, de onde veio e a conta', () => {
    const l = (resto: Partial<Lancamento>, falta = {}) => naTela({ ...comuns, ...falta, tipo: 'lancamento', lancamento: lancamento(resto) });
    expect(l({})).toEqual(['l1', 'Aluguel', '05/03/2027 · Corrente']);
    expect(l({ recorrencia: 'r1' }, { previsto: true })).toEqual(['l1', 'Aluguel', '05/03/2027 · previsto · confirmado · recorrente · Corrente']);
    expect(l({}, { previsto: true, podeMudar: true })).toEqual(['l1', 'Aluguel', '05/03/2027 · previsto · pode mudar · Corrente']);
    expect(l({ origem: 'import', conta: null })).toEqual(['l1', 'Aluguel', '05/03/2027 · planilha']);
    expect(l({ origem: 'captura' })).toEqual(['l1', 'Aluguel', '05/03/2027 · push · Corrente']);
  });

  test('a compra diz a parcela e o cartão', () => {
    const c = (resto: Partial<Compra>, previsto = false) =>
      naTela({ ...comuns, data: compra.data, previsto, tipo: 'compra', compra: { ...compra, ...resto }, parcela: 2 });
    expect(c({}, true)).toEqual(['k1', 'Loja 2/3', '25/02/2027 · prevista · push · Azul']);
    expect(c({ parcelas: 1, origem: 'manual' })).toEqual(['k1', 'Loja', '25/02/2027 · Azul']);
  });

  test('a fatura diz o que o banco cobrou e o que as compras somam, e não se abre', () => {
    const f = (comprasCentavos: number, resto: Partial<Lancamento> = {}) =>
      naTela({
        ...comuns,
        tipo: 'fatura',
        fatura: lancamento({ natureza: 'fatura', descricao: 'Fatura Azul', valorCentavos: -5000, ...resto }),
        comprasCentavos,
      });
    expect(f(-5834)).toEqual([null, 'Fatura Azul', '05/03/2027 · o banco cobrou R$ 50,00, e as compras somam R$ 58,34']);
    expect(f(0, { origem: 'import' })).toEqual([null, 'Fatura Azul', '05/03/2027 · planilha · nenhuma compra lançada']);
  });
});

test('o nome da linha e o da subcategoria', () => {
  const categorias: Categoria[] = [
    { id: 't', nome: 'Transporte', mae: null, arquivada: false },
    { id: 'u', nome: 'Uber', mae: 't', arquivada: false },
  ];
  expect(['t', 'semCategoria', 'semCompra'].map((id) => nomeDoGrupo(id, categorias))).toEqual([
    'Transporte',
    'Sem categoria',
    'Fatura sem compra lançada',
  ]);
  expect(['u', null].map((id) => nomeDaParte(id, categorias))).toEqual(['Uber', 'Sem subcategoria']);
});

test('de que meses é a média, e o que fica fora da soma no mês que não acabou', () => {
  const texto = (mes: string, mesesDaMedia: string[]) => textoDaMedia({ mes, mesesDaMedia } as Relatorio, HOJE);
  const ressalva = ' O previsto está na soma, menos as compras no cartão que ainda vão ser feitas.';
  expect(texto('2027-02', ['2027-01'])).toBe('A média é de 1 mês: janeiro de 2027.');
  expect(texto('2027-03', ['2027-02', '2027-01', '2026-12'])).toBe(
    `A média é de 3 meses: de dezembro de 2026 a fevereiro de 2027.${ressalva}`,
  );
  expect(texto('2027-04', [])).toBe(
    `Sem média ainda: ela precisa de um mês inteiro antes deste, e o primeiro mês da casa não conta.${ressalva}`,
  );
});

test('a média só aparece quando há, e o real, quando não é o projetado', () => {
  expect([textoMedia(null), textoMedia(0), textoMedia(9000)].map(comum)).toEqual([null, 'média R$ 0,00', 'média R$ 90,00']);
  const real = (valorCentavos: number, podeMudarCentavos: number) =>
    comum(textoReal({ valorCentavos, podeMudarCentavos, porMes: [valorCentavos], mediaCentavos: null }));
  expect([real(9000, 0), real(9000, 9000), real(9000, -1000)]).toEqual([null, 'real R$ 0,00', 'real R$ 100,00']);
});
