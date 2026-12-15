// Testes de firestore.rules no emulador do Firestore. Rodar com `npm test`,
// que sobe o emulador com o projeto demo-noazul e chama `node --test`.
// Os dados são sintéticos.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  setLogLevel,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

// casa1 é de ana e bia. caio é membro só da casa2, então é o "não membro"
// da casa1.
const CASA = 'households/casa1';

let env;

before(async () => {
  setLogLevel('error');
  env = await initializeTestEnvironment({
    projectId: 'demo-noazul',
    firestore: {
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  });
});

after(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, CASA), { memberIds: ['ana', 'bia'] });
    await setDoc(doc(db, 'households/casa2'), { memberIds: ['caio'] });
    await setDoc(doc(db, `${CASA}/captures/c0`), captura());
    await setDoc(doc(db, `${CASA}/transactions/t0`), { descricao: 'x' });
    await setDoc(doc(db, 'outros/x'), { campo: 1 });
  });
});

/** Firestore de quem está logado com `uid`, ou de um anônimo se `uid` faltar. */
function db(uid) {
  const ctx = uid ? env.authenticatedContext(uid) : env.unauthenticatedContext();
  return ctx.firestore();
}

/** Captura válida gravada por ana, com os campos trocados por `extra`. */
function captura(extra = {}) {
  return {
    pacote: 'com.exemplo.banco',
    titulo: 'Compra aprovada',
    texto: 'Compra de R$ 12,34 em LOJA EXEMPLO',
    canal: 'transacoes',
    postedAt: Timestamp.fromMillis(1_700_000_000_000),
    userId: 'ana',
    status: 'nova',
    ...extra,
  };
}

/** Captura válida sem o campo `campo`. */
function capturaSem(campo) {
  const c = captura();
  delete c[campo];
  return c;
}

/** Cria a captura com id novo, para a gravação ser sempre criação. */
function criarCaptura(uid, dados, casa = CASA) {
  return setDoc(doc(collection(db(uid), `${casa}/captures`)), dados);
}

describe('casa', () => {
  test('o membro lê a casa', async () => {
    await assertSucceeds(getDoc(doc(db('ana'), CASA)));
    await assertSucceeds(getDoc(doc(db('bia'), CASA)));
  });

  test('o membro acha a casa pela consulta de memberIds', async () => {
    const q = query(collection(db('ana'), 'households'), where('memberIds', 'array-contains', 'ana'));
    const snap = await assertSucceeds(getDocs(q));
    assert.deepEqual(snap.docs.map((d) => d.id), ['casa1']);
  });

  test('quem não é membro e o anônimo não leem a casa', async () => {
    await assertFails(getDoc(doc(db('caio'), CASA)));
    await assertFails(getDoc(doc(db(), CASA)));
  });

  test('a consulta sem o filtro de membro é negada', async () => {
    await assertFails(getDocs(collection(db('ana'), 'households')));
  });

  test('a consulta filtrada pelo uid de outra pessoa é negada', async () => {
    const q = query(collection(db('caio'), 'households'), where('memberIds', 'array-contains', 'ana'));
    await assertFails(getDocs(q));
  });

  test('ninguém cria, altera ou apaga a casa pelo cliente', async () => {
    await assertFails(setDoc(doc(db('ana'), 'households/nova'), { memberIds: ['ana'] }));
    await assertFails(updateDoc(doc(db('ana'), CASA), { nome: 'Casa' }));
    await assertFails(deleteDoc(doc(db('ana'), CASA)));
  });

  test('quem não é membro não se põe em memberIds', async () => {
    await assertFails(updateDoc(doc(db('caio'), CASA), { memberIds: ['ana', 'bia', 'caio'] }));
  });
});

describe('captura', () => {
  test('o membro cria a captura em seu nome', async () => {
    await assertSucceeds(criarCaptura('ana', captura()));
    await assertSucceeds(criarCaptura('bia', captura({ userId: 'bia' })));
  });

  test('o título é opcional', async () => {
    await assertSucceeds(criarCaptura('ana', capturaSem('titulo')));
  });

  test('o canal é opcional e aceita até 200 caracteres', async () => {
    await assertSucceeds(criarCaptura('ana', capturaSem('canal')));
    await assertSucceeds(criarCaptura('ana', captura({ canal: 'c'.repeat(200) })));
    await assertFails(criarCaptura('ana', captura({ canal: 'c'.repeat(201) })));
    await assertFails(criarCaptura('ana', captura({ canal: 42 })));
  });

  test('o texto aceita até 4000 caracteres', async () => {
    await assertSucceeds(criarCaptura('ana', captura({ texto: 'x'.repeat(4000) })));
    await assertFails(criarCaptura('ana', captura({ texto: 'x'.repeat(4001) })));
  });

  // O coletor corta o texto em 4000 caracteres, não em bytes: o acento não
  // pode fazer a regra recusar.
  test('o limite do texto conta caracteres, não bytes', async () => {
    await assertSucceeds(criarCaptura('ana', captura({ texto: 'ç'.repeat(4000) })));
    await assertFails(criarCaptura('ana', captura({ texto: 'ç'.repeat(4001) })));
  });

  test('os dois membros leem a captura, pelo get e pela consulta', async () => {
    await assertSucceeds(getDoc(doc(db('ana'), `${CASA}/captures/c0`)));
    await assertSucceeds(getDoc(doc(db('bia'), `${CASA}/captures/c0`)));
    await assertSucceeds(getDocs(collection(db('bia'), `${CASA}/captures`)));
  });

  test('a captura em nome de outra pessoa é negada', async () => {
    await assertFails(criarCaptura('ana', captura({ userId: 'bia' })));
  });

  test('a captura nasce com status nova', async () => {
    await assertFails(criarCaptura('ana', captura({ status: 'lancada' })));
  });

  test('a captura com campo a mais é negada', async () => {
    await assertFails(criarCaptura('ana', captura({ valorCentavos: 1234 })));
  });

  for (const campo of ['pacote', 'texto', 'postedAt', 'userId', 'status']) {
    test(`a captura sem ${campo} é negada`, async () => {
      await assertFails(criarCaptura('ana', capturaSem(campo)));
    });
  }

  test('a captura com tipo errado é negada', async () => {
    await assertFails(criarCaptura('ana', captura({ postedAt: '2026-12-12T10:00:00Z' })));
    await assertFails(criarCaptura('ana', captura({ titulo: 42 })));
    await assertFails(criarCaptura('ana', captura({ pacote: 'p'.repeat(201) })));
  });

  test('quem não é membro e o anônimo não criam nem leem captura', async () => {
    await assertFails(criarCaptura('caio', captura({ userId: 'caio' })));
    await assertFails(getDoc(doc(db('caio'), `${CASA}/captures/c0`)));
    await assertFails(getDocs(collection(db('caio'), `${CASA}/captures`)));
    await assertFails(criarCaptura(undefined, captura()));
    await assertFails(getDoc(doc(db(), `${CASA}/captures/c0`)));
  });

  test('a captura numa casa que não existe é negada', async () => {
    await assertFails(criarCaptura('ana', captura(), 'households/naoexiste'));
  });

  test('ninguém altera nem apaga a captura, nem o autor', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/captures/c0`), { status: 'ignorada' }));
    await assertFails(deleteDoc(doc(db('ana'), `${CASA}/captures/c0`)));
  });
});

describe('resto', () => {
  test('o membro não lê nem grava coleção da casa sem regra', async () => {
    await assertFails(getDoc(doc(db('ana'), `${CASA}/transactions/t0`)));
    await assertFails(setDoc(doc(db('ana'), `${CASA}/transactions/t1`), { descricao: 'y' }));
  });

  test('nada fora de households é acessível', async () => {
    await assertFails(getDoc(doc(db('ana'), 'outros/x')));
    await assertFails(setDoc(doc(db('ana'), 'outros/y'), { campo: 2 }));
  });
});
