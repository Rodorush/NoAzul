// A leitura que falha: repete dentro do prazo e, depois dele, vai para a caixa de entrada.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Firestore } from 'firebase-admin/firestore';
import { deixarNaCaixaDeEntrada, type Resultado } from '../processar.js';
import { PRAZO_DAS_TENTATIVAS_MS, lerComPrazo } from '../tentativa.js';

const DB = {} as Firestore;
const GRAVADA = 1_000_000;

/** Um Firestore com uma captura só, para ver o que a transação grava nela. */
function comCaptura(status: string | null, lancamento?: string) {
  const gravado: Record<string, unknown>[] = [];
  const ref = { collection: () => ({ doc: () => ref }) };
  const db = {
    collection: () => ({ doc: () => ref }),
    runTransaction: (f: (tx: unknown) => unknown) => f({
      get: async () => ({ exists: status !== null, get: (campo: string) => (campo === 'status' ? status : lancamento) }),
      update: (_: unknown, campos: Record<string, unknown>) => gravado.push(campos),
    }),
  } as unknown as Firestore;
  return { db, gravado };
}

describe('lerComPrazo', () => {
  const tentar = async (depoisMs: number, ler: () => Promise<Resultado | null>, limiteMs = 1000) => {
    const falhas: [string, boolean][] = [];
    let desistiu = 0;
    const desistir = async () => { desistiu++; return { status: 'semCadastro' }; };
    let resultado: Resultado | null | undefined;
    let erro: unknown;
    try {
      resultado = await lerComPrazo(DB, 'casa', 'c1', GRAVADA, (e, ultima) => falhas.push([(e as Error).message || (e as Error).name, ultima]), {
        agoraMs: GRAVADA + depoisMs, limiteMs, ler, desistir,
      });
    } catch (e) {
      erro = e;
    }
    return { resultado, erro, falhas, desistiu };
  };
  const quebra = async () => { throw new Error('fora do ar: R$ 11,00'); };

  test('a leitura que dá certo devolve o resultado, mesmo depois do prazo', async () => {
    const r = await tentar(PRAZO_DAS_TENTATIVAS_MS * 2, async () => ({ status: 'lancada' }));
    assert.deepEqual(r, { resultado: { status: 'lancada' }, erro: undefined, falhas: [], desistiu: 0 });
  });

  test('dentro do prazo, sobe um erro para o gatilho repetir, sem a mensagem do original', async () => {
    const r = await tentar(PRAZO_DAS_TENTATIVAS_MS - 1, quebra);
    assert.equal((r.erro as Error).message, 'A leitura da captura falhou.');
    assert.equal((r.erro as Error).cause, undefined);
    assert.deepEqual([r.falhas, r.desistiu], [[['fora do ar: R$ 11,00', false]], 0]);
  });

  test('no prazo, a captura vai para a caixa de entrada e o erro não sobe', async () => {
    const r = await tentar(PRAZO_DAS_TENTATIVAS_MS, quebra);
    assert.deepEqual(r, { resultado: { status: 'semCadastro' }, erro: undefined, falhas: [['fora do ar: R$ 11,00', true]], desistiu: 1 });
  });

  test('a leitura que trava conta como falha, antes e depois do prazo', async () => {
    const trava = () => new Promise<never>(() => {});
    const antes = await tentar(0, trava, 5);
    assert.ok(antes.erro);
    assert.deepEqual([antes.falhas, antes.desistiu], [[['LeituraTravada', false]], 0]);
    const depois = await tentar(PRAZO_DAS_TENTATIVAS_MS, trava, 5);
    assert.deepEqual([depois.erro, depois.falhas, depois.desistiu], [undefined, [['LeituraTravada', true]], 1]);
  });
});

describe('deixarNaCaixaDeEntrada', () => {
  test('a captura nova vira semCadastro, que o app deixa ler de novo', async () => {
    const { db, gravado } = comCaptura('nova');
    assert.deepEqual(await deixarNaCaixaDeEntrada(db, 'casa', 'c1'), { status: 'semCadastro', motivo: 'falhaNaLeitura' });
    assert.equal(gravado.length, 1);
    assert.deepEqual([gravado[0].status, gravado[0].motivo], ['semCadastro', 'falhaNaLeitura']);
  });

  test('a que já tinha virado lançamento volta a apontar para ele', async () => {
    const { db, gravado } = comCaptura('nova', 'purchases/cap-c1');
    assert.deepEqual(await deixarNaCaixaDeEntrada(db, 'casa', 'c1'), { status: 'lancada' });
    assert.deepEqual([gravado[0].status, gravado[0].lancamento], ['lancada', 'purchases/cap-c1']);
  });

  test('a que já tem resultado e a que não existe não mudam', async () => {
    for (const status of ['lancada', 'ignorada', null]) {
      const { db, gravado } = comCaptura(status);
      assert.equal(await deixarNaCaixaDeEntrada(db, 'casa', 'c1'), null);
      assert.equal(gravado.length, 0);
    }
  });
});
