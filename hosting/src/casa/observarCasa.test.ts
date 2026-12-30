import { type Firestore, Timestamp } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Casa } from '../regras/modelos.ts';
import { FalhaDeRede } from '../sessao/rede.ts';
import type { Campos } from './leitura.ts';
import { type CasaLida, montarCasa, observarCasa } from './observarCasa.ts';

type Lidos = { docs: { id: string; data: () => object }[]; metadata: { fromCache: boolean } };
type Escuta = { aoLer: (lidos: Lidos) => void; aoFalhar: (erro: unknown) => void; parou: boolean };

/** As escutas abertas, pela coleção, no lugar das do Firestore. */
const escutas = vi.hoisted(() => new Map<string, unknown>()) as Map<string, Escuta>;

vi.mock('firebase/firestore', async (original) => ({
  Timestamp: (await original<typeof import('firebase/firestore')>()).Timestamp,
  collection: (_db: unknown, ...caminho: string[]) => caminho.join('/'),
  where: (campo: string, comparacao: string, valor: string[]) => `${campo} ${comparacao} ${valor}`,
  query: (colecao: string, filtro: string) => `${colecao}?${filtro}`,
  onSnapshot: (colecao: string, _opcoes: unknown, aoLer: Escuta['aoLer'], aoFalhar: Escuta['aoFalhar']) => {
    const escuta: Escuta = { aoLer, aoFalhar, parou: false };
    escutas.set(colecao, escuta);
    return () => {
      escuta.parou = true;
    };
  },
}));

const conta = (id: string, nome: string) => ({ id, campos: { nome, tipo: 'caixa', titular: 'p1' } });

test('os cadastros vêm em ordem de nome, sem diferença de caixa nem de acento, e o que não serve fica de fora', () => {
  const nomeados = (campos: object) =>
    ['Zebra', 'água', 'Banco'].map((nome, i) => ({ id: String(i), campos: { nome, titular: 'p1', ...campos } }));
  const documentos: Partial<Record<keyof Casa, { id: string; campos: Campos }[]>> = {
    pessoas: nomeados({}),
    contas: [...nomeados({ tipo: 'caixa' }), { id: '4', campos: {} }],
    cartoes: nomeados({ contaDebito: '1', diaFechamento: 20, diaVencimento: 28 }),
    categorias: nomeados({}),
    nomesDosLugares: [{ id: 'a', campos: { lugar: 'JOTASILVA', nome: 'Lava Rápido' } }, { id: 'b', campos: { lugar: 'SEM NOME' } }],
    recorrencias: ['Zebra', 'água', 'Banco'].map((descricao, i) => ({
      id: String(i),
      campos: { descricao, valorCentavos: -100, natureza: 'despesa', regra: 'fixo', dia: 1 },
    })),
  };
  const casa = montarCasa((parte) => documentos[parte] ?? []);
  for (const cadastros of [casa.pessoas, casa.contas, casa.cartoes, casa.categorias]) {
    expect(cadastros.map((c) => c.nome)).toEqual(['água', 'Banco', 'Zebra']);
  }
  expect(casa.recorrencias.map((r) => r.descricao)).toEqual(['água', 'Banco', 'Zebra']);
  expect(casa).toMatchObject({ nomesDosLugares: [{ lugar: 'JOTASILVA', nome: 'Lava Rápido' }], lancamentos: [], compras: [], ancoras: [] });
});

describe('observarCasa', () => {
  // Das capturas, só as da caixa de entrada: as outras são centenas, e a página não as usa.
  const CAIXA = 'captures?status in naoEntendida,semCadastro';
  const COLECOES = ['people', 'accounts', 'cards', 'categories', 'places', 'transactions', 'purchases', 'recurrences', 'anchors', CAIXA];
  let lidas: CasaLida[];
  let falhas: unknown[];
  let parar: () => void;

  const escuta = (colecao: string) => escutas.get(`households/casa1/${colecao}`)!;
  const responder = (colecao: string, documentos: { id: string; campos: object }[] = [], fromCache = false) =>
    escuta(colecao).aoLer({ docs: documentos.map((d) => ({ id: d.id, data: () => d.campos })), metadata: { fromCache } });

  beforeEach(() => {
    vi.useFakeTimers();
    escutas.clear();
    [lidas, falhas] = [[], []];
    parar = observarCasa({} as Firestore, 'casa1', (l) => lidas.push(l), (e) => falhas.push(e));
  });
  afterEach(() => void vi.useRealTimers());

  test('escuta as coleções da casa, e só mostra depois de o servidor responder por todas', () => {
    expect([...escutas.keys()].sort()).toEqual(COLECOES.map((c) => `households/casa1/${c}`).sort());
    responder('accounts', [conta('1', 'Banco')]);
    for (const c of ['people', 'cards', 'categories', 'places', 'transactions', 'purchases', 'recurrences', CAIXA]) responder(c);
    // A lista vazia da memória, sem rede, não é resposta.
    responder('anchors', [], true);
    expect(lidas).toEqual([]);
    responder('anchors');
    expect(lidas).toHaveLength(1);
    expect(lidas[0]).toMatchObject({ aoVivo: true, casa: { contas: [{ id: '1', nome: 'Banco' }] }, pendentes: [] });
  });

  test('os avisos da caixa de entrada vêm do mais novo para o mais antigo, sem o que não serve', () => {
    const aviso = (id: string, segundos: number) => ({
      id,
      campos: { pacote: 'com.itau', texto: 'Compra', postedAt: new Timestamp(segundos, 0), status: 'naoEntendida' },
    });
    for (const c of COLECOES.slice(0, -1)) responder(c);
    responder(CAIXA, [aviso('velho', 10), aviso('novo', 30), { id: 'ruim', campos: {} }, aviso('meio', 20)]);
    expect(lidas[0].pendentes.map((p) => p.id)).toEqual(['novo', 'meio', 'velho']);
  });

  test('cada mudança chega com a casa inteira, e a conexão perdida mantém o que já veio', () => {
    for (const c of COLECOES) responder(c);
    responder('accounts', [conta('1', 'Banco')]);
    expect(lidas[1].casa.contas).toHaveLength(1);
    responder('anchors', [], true);
    expect(lidas[2]).toMatchObject({ aoVivo: false, casa: { contas: [{ nome: 'Banco' }] } });
    responder('anchors');
    expect(lidas[3].aoVivo).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(falhas).toEqual([]);
  });

  test('sem a resposta de uma das coleções em 10 s, é falta de conexão, e a escuta para', () => {
    for (const c of COLECOES.slice(1)) responder(c);
    vi.advanceTimersByTime(9_999);
    expect(falhas).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(falhas).toEqual([expect.any(FalhaDeRede)]);
    expect(COLECOES.every((c) => escuta(c).parou)).toBe(true);
    responder('accounts');
    expect(lidas).toEqual([]);
  });

  test('a recusa do servidor é avisada uma vez só, mesmo com todas as coleções recusadas', () => {
    const recusa = new Error('negado');
    for (const c of COLECOES) escuta(c).aoFalhar(recusa);
    vi.advanceTimersByTime(60_000);
    expect(falhas).toEqual([recusa]);
    expect(COLECOES.every((c) => escuta(c).parou)).toBe(true);
  });

  test('quem para de observar não recebe mais nada', () => {
    parar();
    for (const c of COLECOES) responder(c);
    vi.advanceTimersByTime(60_000);
    expect([lidas, falhas]).toEqual([[], []]);
    expect(COLECOES.every((c) => escuta(c).parou)).toBe(true);
  });
});
