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
    // Cadastros da casa1: Ana já ligada ao uid dela, Bia ainda não.
    await setDoc(doc(db, `${CASA}/people/p-ana`), { nome: 'Ana', arquivada: false, uid: 'ana' });
    await setDoc(doc(db, `${CASA}/people/p-bia`), { nome: 'Bia', arquivada: false });
    await setDoc(doc(db, 'households/casa2/people/p-caio'), { nome: 'Caio', arquivada: false });
    await setDoc(doc(db, `${CASA}/accounts/corrente`), conta());
    await setDoc(doc(db, `${CASA}/accounts/reserva`), conta({ nome: 'Reserva', tipo: 'investimento', titular: 'p-bia' }));
    await setDoc(doc(db, `${CASA}/cards/cartao1`), cartao());
    await setDoc(doc(db, `${CASA}/categories/transporte`), { nome: 'Transporte', arquivada: false });
    await setDoc(doc(db, `${CASA}/categories/uber`), { nome: 'Uber', mae: 'transporte', arquivada: false });
    await setDoc(doc(db, `${CASA}/categories/lazer`), { nome: 'Lazer', arquivada: false });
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

/** Conta caixa válida de Ana, com os campos trocados por `extra`. */
function conta(extra = {}) {
  return { nome: 'Corrente', tipo: 'caixa', titular: 'p-ana', arquivada: false, ...extra };
}

/** Cartão válido de Ana, debitado na conta corrente, com os campos trocados por `extra`. */
function cartao(extra = {}) {
  return {
    nome: 'Cartão Exemplo',
    titular: 'p-ana',
    contaDebito: 'corrente',
    diaFechamento: 3,
    diaVencimento: 10,
    arquivada: false,
    ...extra,
  };
}

/** Grava `dados` em `caminho` como `uid`, criando o documento. */
function gravar(uid, caminho, dados) {
  return setDoc(doc(db(uid), caminho), dados);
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

describe('pessoas', () => {
  test('o membro lê e cria a pessoa, ainda sem uid', async () => {
    await assertSucceeds(getDocs(collection(db('bia'), `${CASA}/people`)));
    await assertSucceeds(gravar('ana', `${CASA}/people/p-nova`, { nome: 'Dani', arquivada: false }));
  });

  test('o cliente não grava o uid na criação', async () => {
    await assertFails(gravar('ana', `${CASA}/people/p-nova`, { nome: 'Dani', arquivada: false, uid: 'dani' }));
  });

  test('o cliente muda o nome e arquiva sem mexer no uid, mas não muda nem tira o uid', async () => {
    await assertSucceeds(updateDoc(doc(db('bia'), `${CASA}/people/p-ana`), { nome: 'Ana Maria' }));
    await assertSucceeds(updateDoc(doc(db('bia'), `${CASA}/people/p-ana`), { arquivada: true }));
    await assertFails(updateDoc(doc(db('bia'), `${CASA}/people/p-ana`), { uid: 'bia' }));
    await assertFails(gravar('ana', `${CASA}/people/p-ana`, { nome: 'Ana', arquivada: false }));
    await assertFails(updateDoc(doc(db('bia'), `${CASA}/people/p-bia`), { uid: 'bia' }));
  });

  test('o nome tem de 1 a 60 caracteres, sem ser só espaço', async () => {
    await assertSucceeds(gravar('ana', `${CASA}/people/p1`, { nome: 'n'.repeat(60), arquivada: false }));
    await assertSucceeds(gravar('ana', `${CASA}/people/p2`, { nome: 'ç'.repeat(60), arquivada: false }));
    await assertFails(gravar('ana', `${CASA}/people/p3`, { nome: 'n'.repeat(61), arquivada: false }));
    await assertFails(gravar('ana', `${CASA}/people/p4`, { nome: '', arquivada: false }));
    await assertFails(gravar('ana', `${CASA}/people/p5`, { nome: '   ', arquivada: false }));
  });

  test('a pessoa sem arquivada, com tipo errado ou com campo a mais é negada', async () => {
    await assertFails(gravar('ana', `${CASA}/people/p1`, { nome: 'Dani' }));
    await assertFails(gravar('ana', `${CASA}/people/p2`, { nome: 'Dani', arquivada: 'não' }));
    await assertFails(gravar('ana', `${CASA}/people/p3`, { nome: 'Dani', arquivada: false, email: 'x' }));
  });

  test('quem não é membro e o anônimo não leem nem criam pessoa', async () => {
    await assertFails(getDoc(doc(db('caio'), `${CASA}/people/p-ana`)));
    await assertFails(gravar('caio', `${CASA}/people/p-nova`, { nome: 'Dani', arquivada: false }));
    await assertFails(getDoc(doc(db(), `${CASA}/people/p-ana`)));
  });

  test('ninguém apaga a pessoa', async () => {
    await assertFails(deleteDoc(doc(db('ana'), `${CASA}/people/p-bia`)));
  });
});

describe('contas', () => {
  test('o membro cria conta caixa e conta investimento de qualquer pessoa da casa', async () => {
    await assertSucceeds(gravar('bia', `${CASA}/accounts/c1`, conta()));
    await assertSucceeds(gravar('bia', `${CASA}/accounts/c2`, conta({ tipo: 'investimento', titular: 'p-bia' })));
    await assertSucceeds(getDocs(collection(db('ana'), `${CASA}/accounts`)));
  });

  test('o titular tem de ser pessoa da própria casa', async () => {
    await assertFails(gravar('ana', `${CASA}/accounts/c1`, conta({ titular: 'p-inexistente' })));
    await assertFails(gravar('ana', `${CASA}/accounts/c2`, conta({ titular: 'p-caio' })));
    await assertFails(gravar('ana', `${CASA}/accounts/c3`, conta({ titular: 'ana' })));
  });

  test('o id que aponta para outro caminho é negado', async () => {
    await assertFails(gravar('ana', `${CASA}/accounts/c1`, conta({ titular: '../../casa2/people/p-caio' })));
    await assertFails(gravar('ana', `${CASA}/accounts/c2`, conta({ titular: 'p-ana/x/y' })));
  });

  test('o tipo é caixa ou investimento e não muda depois de criado', async () => {
    await assertFails(gravar('ana', `${CASA}/accounts/c1`, conta({ tipo: 'poupanca' })));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { tipo: 'investimento' }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { nome: 'Conta da Ana', titular: 'p-bia' }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { arquivada: true }));
  });

  test('a conta sem campo obrigatório ou com campo a mais é negada', async () => {
    for (const campo of ['nome', 'tipo', 'titular', 'arquivada']) {
      const dados = conta();
      delete dados[campo];
      await assertFails(gravar('ana', `${CASA}/accounts/sem-${campo}`, dados));
    }
    await assertFails(gravar('ana', `${CASA}/accounts/c1`, conta({ saldoCentavos: 100 })));
  });

  test('quem não é membro não lê nem cria conta, e ninguém apaga', async () => {
    await assertFails(getDoc(doc(db('caio'), `${CASA}/accounts/corrente`)));
    await assertFails(gravar('caio', `${CASA}/accounts/c1`, conta()));
    await assertFails(deleteDoc(doc(db('ana'), `${CASA}/accounts/corrente`)));
  });
});

describe('cartões', () => {
  test('o membro cria o cartão debitado em conta caixa', async () => {
    await assertSucceeds(gravar('bia', `${CASA}/cards/k1`, cartao({ titular: 'p-bia' })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/cards/cartao1`), { diaVencimento: 15, arquivada: true }));
  });

  test('o cartão não debita em conta investimento nem em conta que não existe', async () => {
    await assertFails(gravar('ana', `${CASA}/cards/k1`, cartao({ contaDebito: 'reserva' })));
    await assertFails(gravar('ana', `${CASA}/cards/k2`, cartao({ contaDebito: 'nao-existe' })));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/cards/cartao1`), { contaDebito: 'reserva' }));
  });

  test('os dias de fechamento e vencimento vão de 1 a 31, inteiros', async () => {
    await assertSucceeds(gravar('ana', `${CASA}/cards/k1`, cartao({ diaFechamento: 1, diaVencimento: 31 })));
    await assertFails(gravar('ana', `${CASA}/cards/k2`, cartao({ diaFechamento: 0 })));
    await assertFails(gravar('ana', `${CASA}/cards/k3`, cartao({ diaVencimento: 32 })));
    await assertFails(gravar('ana', `${CASA}/cards/k4`, cartao({ diaFechamento: 2.5 })));
    await assertFails(gravar('ana', `${CASA}/cards/k5`, cartao({ diaVencimento: '10' })));
  });

  test('o titular do cartão tem de ser pessoa da casa', async () => {
    await assertFails(gravar('ana', `${CASA}/cards/k1`, cartao({ titular: 'p-caio' })));
  });

  test('quem não é membro não lê nem cria cartão, e ninguém apaga', async () => {
    await assertFails(getDoc(doc(db('caio'), `${CASA}/cards/cartao1`)));
    await assertFails(gravar('caio', `${CASA}/cards/k1`, cartao()));
    await assertFails(deleteDoc(doc(db('ana'), `${CASA}/cards/cartao1`)));
  });
});

describe('categorias', () => {
  test('o membro cria a categoria e a subcategoria', async () => {
    await assertSucceeds(gravar('ana', `${CASA}/categories/saude`, { nome: 'Saúde', arquivada: false }));
    await assertSucceeds(gravar('bia', `${CASA}/categories/combustivel`, { nome: 'Combustível', mae: 'transporte', arquivada: false }));
  });

  test('não há terceiro nível, nem mãe que não existe', async () => {
    await assertFails(gravar('ana', `${CASA}/categories/neta`, { nome: 'Neta', mae: 'uber', arquivada: false }));
    await assertFails(gravar('ana', `${CASA}/categories/orfa`, { nome: 'Órfã', mae: 'nao-existe', arquivada: false }));
  });

  test('a subcategoria muda de mãe, mas o nível não muda', async () => {
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/categories/uber`), { mae: 'lazer' }));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/categories/lazer`), { mae: 'transporte' }));
    await assertFails(gravar('ana', `${CASA}/categories/uber`, { nome: 'Uber', arquivada: false }));
  });

  test('a categoria com campo a mais ou nome inválido é negada', async () => {
    await assertFails(gravar('ana', `${CASA}/categories/c1`, { nome: 'X', arquivada: false, cor: 'azul' }));
    await assertFails(gravar('ana', `${CASA}/categories/c2`, { nome: ' ', arquivada: false }));
  });

  test('quem não é membro não lê nem cria categoria, e ninguém apaga', async () => {
    await assertFails(getDocs(collection(db('caio'), `${CASA}/categories`)));
    await assertFails(gravar('caio', `${CASA}/categories/c1`, { nome: 'X', arquivada: false }));
    await assertFails(deleteDoc(doc(db('ana'), `${CASA}/categories/lazer`)));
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
