import type { Firestore } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Compra, Lancamento } from '../regras/modelos.ts';
import { gravacaoDaCasa, type Item } from './gravacao.ts';

/** O servidor de mentira: os documentos, e o que a leitura e o envio de cada tentativa fazem. */
const servidor = vi.hoisted(() => ({
  documentos: new Map<string, object>(),
  ler: async () => {},
  enviar: async () => {},
}));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...caminho: string[]) => caminho.join('/'),
  doc: (colecao: string, id = 'sorteado') => ({ id, caminho: `${colecao}/${id}` }),
  deleteField: () => 'APAGAR',
  // Como o Firestore: junta as escritas, envia no fim e repete só a falha que tem código de rede.
  runTransaction: async (_db: unknown, corpo: (t: object) => Promise<unknown>) => {
    for (let restam = 4; ; restam--) {
      const escritas: (() => void)[] = [];
      const escrever = (acao: () => void) => void escritas.push(acao);
      const { documentos } = servidor;
      type Ref = { caminho: string };
      try {
        const r = await corpo({
          get: async (ref: Ref) => {
            await servidor.ler();
            return { exists: () => documentos.has(ref.caminho) };
          },
          set: (ref: Ref, campos: object) => escrever(() => documentos.set(ref.caminho, campos)),
          update: (ref: Ref, campos: object) => escrever(() => documentos.set(ref.caminho, { ...documentos.get(ref.caminho), ...campos })),
          delete: (ref: Ref) => escrever(() => documentos.delete(ref.caminho)),
        });
        await servidor.enviar();
        for (const acao of escritas) acao();
        return r;
      } catch (e) {
        if ((e as { code?: string }).code !== 'unavailable' || restam === 0) throw e;
      }
    }
  },
}));

const erro = (code: string) => Object.assign(new Error(code), { code });
const nunca = () => new Promise<void>(() => {});

const mercado: Lancamento = {
  id: 'm1',
  data: '2026-12-10',
  descricao: 'Mercado',
  valorCentavos: -5000,
  status: 'realizado',
  natureza: 'despesa',
  origem: 'manual',
  conta: 'c1',
  categoria: null,
  contraConta: null,
  recorrencia: null,
  cartao: null,
  captura: null,
};
const loja: Compra = {
  id: 'k1',
  cartao: 'azul',
  data: '2026-12-10',
  descricao: 'Loja',
  valorCentavos: -9000,
  parcelas: 3,
  categoria: 'casa',
  origem: 'manual',
  captura: null,
  estornadaEm: null,
};
const lancamento = (resto: Partial<Lancamento> = {}): Item => ({ parte: 'lancamentos', valor: { ...mercado, ...resto } });
const compra = (resto: Partial<Compra> = {}): Item => ({ parte: 'compras', valor: { ...loja, ...resto } });
const DOC = { data: '2026-12-10', descricao: 'Mercado', valorCentavos: -5000, status: 'realizado', natureza: 'despesa', origem: 'manual', conta: 'c1' };
const M1 = 'households/casa1/transactions/m1';
const K1 = 'households/casa1/purchases/k1';

const gravacao = gravacaoDaCasa({} as Firestore, 'casa1');
const { documentos } = servidor;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('navigator', { onLine: true });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  documentos.clear();
  servidor.ler = async () => {};
  servidor.enviar = async () => {};
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('salvar', () => {
  test('o novo vai inteiro, sem os campos vazios, e salvar de novo deixa um só', async () => {
    expect(await gravacao.salvar(lancamento(), true)).toBe('feito');
    expect(await gravacao.salvar(lancamento(), true)).toBe('feito');
    expect(await gravacao.salvar(compra(), true)).toBe('feito');
    const { id: _, captura: __, estornadaEm: ___, ...camposDaLoja } = loja;
    expect([...documentos]).toEqual([[M1, DOC], [K1, camposDaLoja]]);
  });

  test('o editado troca o documento inteiro, e o campo tirado sai dele', async () => {
    documentos.set(M1, { ...DOC, categoria: 'casa' });
    expect(await gravacao.salvar(lancamento({ conta: null }), false)).toBe('feito');
    const { conta: _, ...semConta } = DOC;
    expect(documentos.get(M1)).toEqual(semConta);
  });

  test('o que foi apagado em outro aparelho não volta', async () => {
    expect(await gravacao.salvar(lancamento(), false)).toBe('sumiu');
    expect(await gravacao.salvar(compra({ origem: 'captura' }), false)).toBe('sumiu');
    expect(documentos.size).toBe(0);
  });

  test('no que veio da planilha e do push, vai só o que o casal muda', async () => {
    documentos.set(M1, { intocado: true });
    documentos.set(K1, { intocado: true });
    await gravacao.salvar(lancamento({ origem: 'import', categoria: 'casa' }), false);
    expect(documentos.get(M1)).toEqual({ intocado: true, categoria: 'casa' });
    await gravacao.salvar(lancamento({ origem: 'captura' }), false);
    expect(documentos.get(M1)).toEqual({ intocado: true, categoria: 'APAGAR' });
    await gravacao.salvar(compra({ origem: 'captura', estornadaEm: '2026-12-11' }), false);
    expect(documentos.get(K1)).toEqual({ intocado: true, categoria: 'casa', estornadaEm: '2026-12-11' });
    await gravacao.salvar(compra({ origem: 'captura', categoria: null }), false);
    expect(documentos.get(K1)).toEqual({ intocado: true, categoria: 'APAGAR', estornadaEm: 'APAGAR' });
  });
});

test('apagar tira o documento, e o que já não existe conta como apagado', async () => {
  documentos.set(M1, DOC);
  expect(await gravacao.apagar(lancamento())).toBe('feito');
  expect(documentos.size).toBe(0);
  expect(await gravacao.apagar(lancamento())).toBe('feito');
});

test('devolver recria com o mesmo id, até o do push, e não mexe no que já voltou', async () => {
  expect(await gravacao.devolver(lancamento({ origem: 'captura', captura: 'x1' }))).toBe('feito');
  expect(documentos.get(M1)).toEqual({ ...DOC, origem: 'captura', captura: 'x1' });
  documentos.set(K1, { outro: 'aparelho' });
  expect(await gravacao.devolver(compra())).toBe('feito');
  expect(documentos.get(K1)).toEqual({ outro: 'aparelho' });
});

describe('sem a resposta do servidor', () => {
  test('sem internet, não salvou, e não espera as repetições', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const ler = vi.fn(async () => Promise.reject(erro('unavailable')));
    servidor.ler = ler;
    expect(await gravacao.salvar(lancamento(), true)).toBe('semConexao');
    expect(ler).toHaveBeenCalledTimes(1);
  });

  test('a credencial que não se renova por falta de rede também é falta de conexão', async () => {
    servidor.ler = () => Promise.reject(erro('auth/network-request-failed'));
    expect(await gravacao.apagar(lancamento())).toBe('semConexao');
  });

  test('a leitura que trava passa do prazo, e a que responde depois não grava mais', async () => {
    let responder = () => {};
    servidor.ler = () => new Promise((r) => (responder = r));
    const terminou = gravacao.salvar(lancamento(), true);
    await vi.advanceTimersByTimeAsync(9_999);
    responder();
    await vi.advanceTimersByTimeAsync(0);
    expect(await terminou).toBe('feito');

    documentos.clear();
    const atrasada = gravacao.salvar(lancamento(), true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await atrasada).toBe('semConexao');
    responder();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(documentos.size).toBe(0);
  });

  test('o envio sem resposta não diz que salvou nem que não salvou', async () => {
    servidor.enviar = nunca;
    const terminou = gravacao.salvar(lancamento(), true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await terminou).toBe('semResposta');
  });

  test('a queda no envio, com a repetição sem rede, também não', async () => {
    servidor.enviar = async () => {
      servidor.ler = () => Promise.reject(erro('unavailable'));
      throw erro('unavailable');
    };
    expect(await gravacao.salvar(lancamento(), true)).toBe('semResposta');
  });

  test('a falha passageira se repete sozinha', async () => {
    let falhas = 1;
    servidor.enviar = async () => {
      if (falhas-- > 0) throw erro('unavailable');
    };
    expect(await gravacao.salvar(lancamento(), true)).toBe('feito');
  });
});

test('a recusa do servidor é recusa, e o console diz só o código', async () => {
  servidor.enviar = () => Promise.reject(erro('permission-denied'));
  expect(await gravacao.salvar(lancamento(), true)).toBe('recusado');
  expect(vi.mocked(console.warn).mock.calls).toEqual([['gravar: permission-denied']]);
});

test('o id do item novo vem do Firestore', () => {
  expect(gravacao.novoId()).toBe('sorteado');
});
