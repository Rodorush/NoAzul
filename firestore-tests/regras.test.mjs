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
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  setLogLevel,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

// casa1 é de ana e bia. caio é membro só da casa2, então é o "não membro"
// da casa1.
const CASA = 'households/casa1';

/** O que falta na captura semCadastro, com os valores que o app, a página e a Cloud Function usam. */
const { casos } = JSON.parse(readFileSync(new URL('../casos/caixa-de-entrada.json', import.meta.url), 'utf8'));
const MOTIVOS = casos.find(({ esperado }) => esperado.motivos).esperado.motivos;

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
    await setDoc(doc(db, `${CASA}/captures/c1`), captura({ texto: 'Pix recebido de R$ 50,00' }));
    // Capturas já lidas pela Cloud Function: as duas pendentes da caixa de entrada e as que não estão.
    await setDoc(doc(db, `${CASA}/captures/p-nao`), captura({ status: 'naoEntendida', processadaEm: Timestamp.now() }));
    await setDoc(doc(db, `${CASA}/captures/p-sem`), captura({ status: 'semCadastro', motivo: 'semCartao' }));
    await setDoc(doc(db, `${CASA}/captures/p-desc`), captura({ status: 'ignorada', motivo: 'descartada', expiraEm: EXPIRA }));
    await setDoc(doc(db, `${CASA}/captures/p-prop`), captura({ status: 'ignorada', motivo: 'propaganda', expiraEm: EXPIRA }));
    await setDoc(doc(db, `${CASA}/captures/p-dup`), captura({ status: 'duplicada', duplicadaDe: 'c0', expiraEm: EXPIRA }));
    await setDoc(doc(db, `${CASA}/captures/p-lanc`), captura({ status: 'lancada', lancamento: 'transactions/cap-p-lanc' }));
    // Coleção da casa ainda sem regra, para o teste do "resto".
    await setDoc(doc(db, `${CASA}/invoices/f0`), { descricao: 'x' });
    await setDoc(doc(db, 'outros/x'), { campo: 1 });
    // Cadastros da casa1: Ana já ligada ao uid dela, Bia ainda não.
    await setDoc(doc(db, `${CASA}/people/p-ana`), { nome: 'Ana', arquivada: false, uid: 'ana' });
    await setDoc(doc(db, `${CASA}/people/p-bia`), { nome: 'Bia', arquivada: false });
    await setDoc(doc(db, 'households/casa2/people/p-caio'), { nome: 'Caio', arquivada: false });
    await setDoc(doc(db, `${CASA}/accounts/corrente`), conta());
    await setDoc(doc(db, `${CASA}/accounts/reserva`), conta({ nome: 'Reserva', tipo: 'investimento', titular: 'p-bia', fluxoDeCaixa: false }));
    // Investimento que entra no fluxo de caixa, e conta corrente que fica fora dele.
    await setDoc(doc(db, `${CASA}/accounts/caixinha`), conta({ nome: 'Caixinha', tipo: 'investimento' }));
    await setDoc(doc(db, `${CASA}/accounts/paralela`), conta({ nome: 'Paralela', fluxoDeCaixa: false }));
    await setDoc(doc(db, `${CASA}/cards/cartao1`), cartao());
    await setDoc(doc(db, `${CASA}/cards/cartao2`), cartao({ nome: 'Outro Cartão', diaFechamento: 25, diaVencimento: 5 }));
    await setDoc(doc(db, `${CASA}/categories/transporte`), { nome: 'Transporte', arquivada: false });
    await setDoc(doc(db, `${CASA}/categories/uber`), { nome: 'Uber', mae: 'transporte', arquivada: false });
    await setDoc(doc(db, `${CASA}/categories/lazer`), { nome: 'Lazer', arquivada: false });
    await setDoc(doc(db, `${CASA}/transactions/manual1`), lancamento());
    await setDoc(doc(db, `${CASA}/transactions/imp1`), importado());
    // Lançado quando a conta paralela ainda estava no fluxo de caixa.
    await setDoc(doc(db, `${CASA}/transactions/manual-paralela`), lancamento({ data: '2026-10-10', conta: 'paralela' }));
    await setDoc(
      doc(db, `${CASA}/transactions/imp-transf`),
      importado({ descricao: 'Aporte', natureza: 'transferencia', contraConta: 'reserva' }),
    );
    await setDoc(
      doc(db, `${CASA}/transactions/imp-orfa`),
      importado({ descricao: 'Aporte', natureza: 'transferencia', contraConta: 'nao-existe' }),
    );
    await setDoc(
      doc(db, `${CASA}/transactions/imp-zero`),
      importado({ descricao: 'Aporte', natureza: 'transferencia', contraConta: 'reserva', valorCentavos: 0 }),
    );
    await setDoc(doc(db, `${CASA}/anchors/caixa-2026-12-16`), ancora());
    await setDoc(doc(db, `${CASA}/recurrences/aluguel`), recorrencia({ geradoAte: '2027-01' }));
    // Gravada quando a conta paralela ainda estava no fluxo de caixa.
    await setDoc(doc(db, `${CASA}/recurrences/rec-paralela`), recorrencia({ descricao: 'Academia', conta: 'paralela' }));
    // O previsto que a recorrência aluguel gerou para janeiro.
    await setDoc(
      doc(db, `${CASA}/transactions/aluguel-2027-01`),
      lancamento({ data: '2027-01-10', descricao: 'Aluguel', valorCentavos: -150000, recorrencia: 'aluguel' }),
    );
    // A fatura de janeiro do cartao1, gravada pelo cliente com o valor do banco.
    await setDoc(doc(db, `${CASA}/transactions/fatura-cartao1-2027-01`), fatura());
    await setDoc(doc(db, `${CASA}/purchases/compra1`), compra());
    // A compra e o lançamento que a Cloud Function grava a partir da captura.
    await setDoc(doc(db, `${CASA}/purchases/cap-c0`), doPush());
    await setDoc(doc(db, `${CASA}/transactions/cap-c1`), lancadoPeloPush());
    // Documentos abaixo de um cadastro, alcançáveis por um id com "/".
    await setDoc(doc(db, `${CASA}/accounts/corrente/sub/falsa`), conta());
    await setDoc(doc(db, `${CASA}/categories/lazer/sub/falsa`), { nome: 'Falsa', arquivada: false });
  });
});

/** Firestore de quem está logado com `uid`, ou de um anônimo se `uid` faltar. */
function db(uid) {
  const ctx = uid ? env.authenticatedContext(uid) : env.unauthenticatedContext();
  return ctx.firestore();
}

/** O instante do aviso das capturas de teste. */
const POSTADA_MS = 1_700_000_000_000;

/** O prazo de TTL da captura ignorada: 30 dias depois do aviso, como na Cloud Function. */
const EXPIRA = Timestamp.fromMillis(POSTADA_MS + 30 * 24 * 60 * 60 * 1000);

/** Captura válida gravada por ana, com os campos trocados por `extra`. */
function captura(extra = {}) {
  return {
    pacote: 'com.exemplo.banco',
    titulo: 'Compra aprovada',
    texto: 'Compra de R$ 12,34 em LOJA EXEMPLO',
    canal: 'transacoes',
    postedAt: Timestamp.fromMillis(POSTADA_MS),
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

/** Conta caixa válida de Ana, no fluxo de caixa, com os campos trocados por `extra`. */
function conta(extra = {}) {
  return { nome: 'Corrente', tipo: 'caixa', titular: 'p-ana', arquivada: false, fluxoDeCaixa: true, ...extra };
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

/** Aporte manual válido, previsto, da corrente para a reserva, com os campos trocados por `extra`. */
function transferencia(extra = {}) {
  return lancamento({
    descricao: 'Aporte',
    valorCentavos: -30000,
    natureza: 'transferencia',
    conta: 'corrente',
    contraConta: 'reserva',
    ...extra,
  });
}

/** Despesa manual válida, prevista, com os campos trocados por `extra`. */
function lancamento(extra = {}) {
  return {
    data: '2026-12-20',
    descricao: 'Mercado',
    valorCentavos: -12345,
    status: 'previsto',
    natureza: 'despesa',
    origem: 'manual',
    ...extra,
  };
}

/** Despesa importada da planilha, realizada, com os campos trocados por `extra`. */
function importado(extra = {}) {
  return lancamento({ data: '2026-11-05', descricao: 'Luz', valorCentavos: -9870, status: 'realizado', origem: 'import', ...extra });
}

/**
 * Fatura do cartao1 que vence em janeiro de 2027, prevista, gravada pelo cliente com o valor do banco,
 * com os campos trocados por `extra`.
 */
function fatura(extra = {}) {
  return lancamento({
    data: '2027-01-11',
    descricao: 'Fatura Cartão Exemplo',
    valorCentavos: -45678,
    natureza: 'fatura',
    conta: 'corrente',
    cartao: 'cartao1',
    ...extra,
  });
}

/** Compra manual válida no cartao1, à vista, com os campos trocados por `extra`. */
function compra(extra = {}) {
  return { cartao: 'cartao1', data: '2026-12-18', descricao: 'Mercado', valorCentavos: -12345, parcelas: 1, origem: 'manual', ...extra };
}

/** Compra que a Cloud Function grava da captura c0, com os campos trocados por `extra`. */
function doPush(extra = {}) {
  return compra({ descricao: 'LOJA EXEMPLO', valorCentavos: -1234, origem: 'captura', captura: 'c0', ...extra });
}

/** Receita realizada que a Cloud Function grava da captura c1, com os campos trocados por `extra`. */
function lancadoPeloPush(extra = {}) {
  return lancamento({
    data: '2026-11-18',
    descricao: 'Pix de Fulano',
    valorCentavos: 5000,
    status: 'realizado',
    natureza: 'receita',
    conta: 'corrente',
    origem: 'captura',
    captura: 'c1',
    ...extra,
  });
}

/** Âncora válida do caixa todo, com os campos trocados por `extra`. Com `conta`, é a âncora da conta. */
function ancora(extra = {}) {
  return { data: '2026-12-16', valorCentavos: 100000, ...extra };
}

/** Recorrência válida: despesa todo dia 10, com os campos trocados por `extra`. */
function recorrencia(extra = {}) {
  return { descricao: 'Aluguel', valorCentavos: -150000, natureza: 'despesa', regra: 'fixo', dia: 10, arquivada: false, ...extra };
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

  test('a captura que não está pendente não muda pelo cliente, e ninguém apaga captura', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/captures/c0`), { status: 'ignorada' }));
    await assertFails(deleteDoc(doc(db('ana'), `${CASA}/captures/c0`)));
    await assertFails(deleteDoc(doc(db('ana'), `${CASA}/captures/p-nao`)));
  });
});

/** Caminho da captura `id` da casa1. */
const C = (id) => `${CASA}/captures/${id}`;

/**
 * Lança à mão a captura `id` como `uid`, num lote só: grava `dados` em `{colecao}/{doc}` e muda a
 * captura para lancada, com o `lancamento` e sem o motivo, e os campos trocados por `extra`.
 */
function lancarAMao(uid, id, { colecao = 'transactions', docId = `cap-${id}`, dados, extra = {} } = {}) {
  const fs = db(uid);
  const lote = writeBatch(fs);
  const padrao = colecao === 'purchases' ? compra() : lancamento({ status: 'realizado' });
  lote.set(doc(fs, `${CASA}/${colecao}/${docId}`), dados ?? padrao);
  lote.update(doc(fs, C(id)), { status: 'lancada', lancamento: `${colecao}/${docId}`, motivo: deleteField(), ...extra });
  return lote.commit();
}

/** Descarta a captura `id` como `uid`, com os campos trocados por `extra`. */
function descartar(uid, id, extra = {}) {
  return updateDoc(doc(db(uid), C(id)), { status: 'ignorada', motivo: 'descartada', expiraEm: EXPIRA, ...extra });
}

/** Desfaz o descarte da captura `id` como `uid`: sai o prazo e volta o status, com os campos trocados por `extra`. */
function devolver(uid, id, extra = {}) {
  return updateDoc(doc(db(uid), C(id)), { status: 'naoEntendida', motivo: deleteField(), expiraEm: deleteField(), ...extra });
}

/** Volta a captura `id` a nova como `uid`, sem o motivo e sem o prazo, com os campos trocados por `extra`. */
function lerDeNovo(uid, id, extra = {}) {
  return updateDoc(doc(db(uid), C(id)), { status: 'nova', motivo: deleteField(), expiraEm: deleteField(), ...extra });
}

describe('caixa de entrada', () => {
  test('o membro lança à mão a captura pendente, com o lançamento ou a compra no mesmo lote', async () => {
    await assertSucceeds(lancarAMao('ana', 'p-nao'));
    await assertSucceeds(lancarAMao('bia', 'p-sem', { colecao: 'purchases' }));
    const nao = await getDoc(doc(db('ana'), C('p-nao')));
    assert.equal(nao.get('status'), 'lancada');
    assert.equal(nao.get('lancamento'), 'transactions/cap-p-nao');
    const sem = await getDoc(doc(db('ana'), C('p-sem')));
    assert.equal(sem.get('motivo'), undefined);
    assert.equal((await getDoc(doc(db('ana'), `${CASA}/purchases/cap-p-sem`))).exists(), true);
  });

  test('o lançamento à mão sem o documento no lote ou com outro documento é negado', async () => {
    // Sem o documento no lote.
    await assertFails(
      updateDoc(doc(db('ana'), C('p-nao')), { status: 'lancada', lancamento: 'transactions/cap-p-nao', motivo: deleteField() }),
    );
    // O documento de outro id, apontado ou não.
    await assertFails(lancarAMao('ana', 'p-nao', { docId: 'outro' }));
    await assertFails(lancarAMao('ana', 'p-nao', { extra: { lancamento: 'transactions/cap-p-sem' } }));
    // O documento numa coleção e o caminho em outra.
    await assertFails(lancarAMao('ana', 'p-nao', { extra: { lancamento: 'purchases/cap-p-nao' } }));
    await assertFails(lancarAMao('ana', 'p-nao', { colecao: 'anchors', dados: ancora() }));
    // O motivo fica, o texto muda ou entra um campo a mais.
    await assertFails(lancarAMao('ana', 'p-sem', { extra: { motivo: 'semCartao' } }));
    await assertFails(lancarAMao('ana', 'p-nao', { extra: { texto: 'outro' } }));
    await assertFails(lancarAMao('ana', 'p-nao', { extra: { expiraEm: EXPIRA } }));
    // O documento recusado derruba o lote inteiro.
    await assertFails(lancarAMao('ana', 'p-nao', { dados: lancamento({ valorCentavos: 0 }) }));
    assert.equal((await getDoc(doc(db('ana'), C('p-nao')))).get('status'), 'naoEntendida');
  });

  test('o membro descarta a captura pendente, que se apaga 30 dias depois do aviso', async () => {
    await assertSucceeds(descartar('ana', 'p-nao'));
    await assertSucceeds(descartar('bia', 'p-sem'));
    const sem = await getDoc(doc(db('ana'), C('p-sem')));
    assert.equal(sem.get('motivo'), 'descartada');
    assert.deepEqual(sem.get('expiraEm'), EXPIRA);
  });

  test('o descarte com outro prazo, outro motivo ou campo a mais é negado', async () => {
    await assertFails(descartar('ana', 'p-nao', { expiraEm: Timestamp.fromMillis(EXPIRA.toMillis() + 1) }));
    await assertFails(descartar('ana', 'p-nao', { expiraEm: deleteField() }));
    await assertFails(descartar('ana', 'p-nao', { motivo: 'propaganda' }));
    await assertFails(descartar('ana', 'p-nao', { texto: 'outro' }));
    await assertFails(descartar('ana', 'p-nao', { lancamento: 'transactions/cap-p-nao' }));
  });

  test('a descartada volta a ser a pendente que era, sem o prazo', async () => {
    await assertSucceeds(devolver('ana', 'p-desc'));
    const nao = await getDoc(doc(db('ana'), C('p-desc')));
    assert.equal(nao.get('status'), 'naoEntendida');
    assert.equal(nao.get('motivo'), undefined);
    assert.equal(nao.get('expiraEm'), undefined);
    // Todo motivo que a Cloud Function grava volta, e o que o cliente não conhece volta sem ele.
    for (const motivo of [...MOTIVOS, deleteField()]) {
      await assertSucceeds(descartar('bia', 'p-sem'));
      await assertSucceeds(devolver('bia', 'p-sem', { status: 'semCadastro', motivo }));
    }
  });

  test('a devolução com outro status, outro motivo, o prazo ou campo a mais é negada', async () => {
    for (const status of ['nova', 'lancada', 'duplicada']) {
      await assertFails(devolver('ana', 'p-desc', { status }));
    }
    await assertFails(devolver('ana', 'p-desc', { motivo: 'semCartao' }));
    await assertFails(devolver('ana', 'p-desc', { status: 'semCadastro', motivo: 'descartada' }));
    await assertFails(devolver('ana', 'p-desc', { status: 'semCadastro', motivo: 1 }));
    await assertFails(devolver('ana', 'p-desc', { expiraEm: EXPIRA }));
    await assertFails(devolver('ana', 'p-desc', { texto: 'outro' }));
  });

  test('só a descartada se devolve', async () => {
    for (const id of ['c0', 'p-lanc', 'p-prop', 'p-dup', 'p-sem']) {
      await assertFails(devolver('ana', id));
    }
  });

  test('a semCadastro volta a nova, sem o motivo', async () => {
    await assertSucceeds(lerDeNovo('ana', 'p-sem'));
    const sem = await getDoc(doc(db('ana'), C('p-sem')));
    assert.equal(sem.get('status'), 'nova');
    assert.equal(sem.get('motivo'), undefined);
  });

  test('só a semCadastro volta a nova, e sem o motivo', async () => {
    // A lançada recriaria o que o casal apagou.
    await assertFails(lerDeNovo('ana', 'p-lanc'));
    await assertFails(lerDeNovo('ana', 'p-nao'));
    await assertFails(lerDeNovo('ana', 'p-prop'));
    await assertFails(lerDeNovo('ana', 'p-dup'));
    await assertFails(lerDeNovo('ana', 'p-sem', { motivo: 'semCartao' }));
    await assertFails(lerDeNovo('ana', 'p-desc'));
    await assertFails(lerDeNovo('ana', 'p-sem', { texto: 'outro' }));
  });

  test('a captura que não está pendente não se lança nem se descarta', async () => {
    for (const id of ['c0', 'p-lanc', 'p-prop', 'p-dup', 'p-desc']) {
      await assertFails(descartar('ana', id));
    }
    for (const id of ['c0', 'p-prop', 'p-dup', 'p-desc']) {
      await assertFails(lancarAMao('ana', id, { extra: { expiraEm: deleteField(), duplicadaDe: deleteField() } }));
    }
  });

  test('quem não é membro e o anônimo não resolvem a captura', async () => {
    await assertFails(descartar('caio', 'p-nao'));
    await assertFails(lerDeNovo('caio', 'p-sem'));
    await assertFails(devolver('caio', 'p-desc'));
    await assertFails(descartar(undefined, 'p-nao'));
    await assertFails(lerDeNovo(undefined, 'p-sem'));
    await assertFails(devolver(undefined, 'p-desc'));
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

  test('o nome completo é opcional, com até 100 caracteres, sem ser só espaço, e se tira', async () => {
    const p = (extra) => ({ nome: 'Dani', arquivada: false, ...extra });
    await assertSucceeds(gravar('ana', `${CASA}/people/p1`, p({ nomeCompleto: 'Dani Exemplo de Tal' })));
    await assertSucceeds(gravar('ana', `${CASA}/people/p2`, p({ nomeCompleto: 'ç'.repeat(100) })));
    await assertFails(gravar('ana', `${CASA}/people/p3`, p({ nomeCompleto: 'n'.repeat(101) })));
    await assertFails(gravar('ana', `${CASA}/people/p4`, p({ nomeCompleto: '' })));
    await assertFails(gravar('ana', `${CASA}/people/p5`, p({ nomeCompleto: '   ' })));
    await assertFails(gravar('ana', `${CASA}/people/p6`, p({ nomeCompleto: 42 })));
    await assertSucceeds(updateDoc(doc(db('bia'), `${CASA}/people/p-ana`), { nomeCompleto: 'Ana Exemplo' }));
    await assertSucceeds(updateDoc(doc(db('bia'), `${CASA}/people/p-ana`), { nomeCompleto: deleteField() }));
    assert.equal((await getDoc(doc(db('ana'), `${CASA}/people/p-ana`))).get('uid'), 'ana');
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
    await assertSucceeds(gravar('bia', `${CASA}/accounts/c2`, conta({ tipo: 'investimento', titular: 'p-bia', fluxoDeCaixa: false })));
    await assertSucceeds(getDocs(collection(db('ana'), `${CASA}/accounts`)));
  });

  test('a marca do fluxo de caixa é booleana, não depende do tipo e muda depois de criada', async () => {
    await assertSucceeds(gravar('ana', `${CASA}/accounts/c1`, conta({ tipo: 'investimento', fluxoDeCaixa: true })));
    await assertSucceeds(gravar('ana', `${CASA}/accounts/c2`, conta({ fluxoDeCaixa: false })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { fluxoDeCaixa: false }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/reserva`), { fluxoDeCaixa: true }));
    await assertFails(gravar('ana', `${CASA}/accounts/c3`, conta({ fluxoDeCaixa: 'sim' })));
    await assertFails(gravar('ana', `${CASA}/accounts/c4`, conta({ fluxoDeCaixa: 1 })));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { fluxoDeCaixa: null }));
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

  test('o banco é opcional, em letras minúsculas, e muda depois de criada', async () => {
    await assertSucceeds(gravar('ana', `${CASA}/accounts/c1`, conta({ banco: 'nubank' })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { banco: 'mercadopago' }));
    await assertFails(gravar('ana', `${CASA}/accounts/c2`, conta({ banco: 'Nubank' })));
    await assertFails(gravar('ana', `${CASA}/accounts/c3`, conta({ banco: '' })));
    await assertFails(gravar('ana', `${CASA}/accounts/c4`, conta({ banco: 'a'.repeat(21) })));
    await assertFails(gravar('ana', `${CASA}/accounts/c5`, conta({ banco: 1 })));
    await assertFails(gravar('ana', `${CASA}/accounts/c6`, conta({ finais: '1234' })));
  });

  test('a subconta é um investimento dentro de uma conta corrente da casa, e se põe e se tira depois', async () => {
    const investimento = (resto) => conta({ tipo: 'investimento', fluxoDeCaixa: false, ...resto });
    await assertSucceeds(gravar('ana', `${CASA}/accounts/c1`, investimento({ mae: 'corrente' })));
    await assertSucceeds(gravar('ana', `${CASA}/accounts/c2`, investimento({ mae: 'paralela', titular: 'p-bia', fluxoDeCaixa: true })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/reserva`), { mae: 'corrente' }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/reserva`), { mae: deleteField() }));
    // A conta corrente não é subconta, e a subconta não tem subconta.
    await assertFails(gravar('ana', `${CASA}/accounts/c3`, conta({ mae: 'corrente' })));
    await assertFails(gravar('ana', `${CASA}/accounts/c4`, investimento({ mae: 'reserva' })));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/accounts/reserva`), { mae: 'reserva' }));
    for (const mae of ['nao-existe', '', null, 1, 'corrente/sub/falsa', '../../casa2/accounts/x']) {
      await assertFails(gravar('ana', `${CASA}/accounts/c5`, investimento({ mae })));
    }
  });

  test('só a subconta recebe o cashback, e a marca é verdadeira ou não existe', async () => {
    const subconta = (resto) => conta({ tipo: 'investimento', fluxoDeCaixa: false, mae: 'corrente', ...resto });
    await assertSucceeds(gravar('ana', `${CASA}/accounts/c1`, subconta({ recebeCashback: true })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/c1`), { recebeCashback: deleteField() }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/c1`), { recebeCashback: true }));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/accounts/c1`), { mae: deleteField() }));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { recebeCashback: true }));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/accounts/reserva`), { recebeCashback: true }));
    for (const recebeCashback of [false, 'sim', 1, null]) {
      await assertFails(gravar('ana', `${CASA}/accounts/c2`, subconta({ recebeCashback })));
    }
  });

  test('o cheque especial é um inteiro maior que zero, só da conta corrente, e se põe e se tira depois', async () => {
    await assertSucceeds(gravar('ana', `${CASA}/accounts/c1`, conta({ chequeEspecialCentavos: 150000 })));
    await assertSucceeds(gravar('ana', `${CASA}/accounts/c2`, conta({ fluxoDeCaixa: false, chequeEspecialCentavos: 1 })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { chequeEspecialCentavos: 200000 }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { nome: 'Conta da Ana' }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/accounts/corrente`), { chequeEspecialCentavos: deleteField() }));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/accounts/reserva`), { chequeEspecialCentavos: 150000 }));
    for (const chequeEspecialCentavos of [0, -1, 1500.5, '150000', true, null]) {
      await assertFails(gravar('ana', `${CASA}/accounts/c3`, conta({ chequeEspecialCentavos })));
    }
    await assertFails(updateDoc(doc(db('caio'), `${CASA}/accounts/corrente`), { chequeEspecialCentavos: 1 }));
  });

  test('a conta sem campo obrigatório ou com campo a mais é negada', async () => {
    for (const campo of ['nome', 'tipo', 'titular', 'arquivada', 'fluxoDeCaixa']) {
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

  test('o cartão debita só em conta corrente do fluxo de caixa', async () => {
    await assertFails(gravar('ana', `${CASA}/cards/k1`, cartao({ contaDebito: 'paralela' })));
    await assertFails(gravar('ana', `${CASA}/cards/k2`, cartao({ contaDebito: 'caixinha' })));
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/cards/cartao1`), { contaDebito: 'paralela' }));
  });

  test('os dias de fechamento e vencimento vão de 1 a 31, inteiros', async () => {
    await assertSucceeds(gravar('ana', `${CASA}/cards/k1`, cartao({ diaFechamento: 1, diaVencimento: 31 })));
    await assertFails(gravar('ana', `${CASA}/cards/k2`, cartao({ diaFechamento: 0 })));
    await assertFails(gravar('ana', `${CASA}/cards/k3`, cartao({ diaVencimento: 32 })));
    await assertFails(gravar('ana', `${CASA}/cards/k4`, cartao({ diaFechamento: 2.5 })));
    await assertFails(gravar('ana', `${CASA}/cards/k5`, cartao({ diaVencimento: '10' })));
  });

  test('o banco e os finais são opcionais, e os finais têm 4 dígitos cada, até 10', async () => {
    await assertSucceeds(gravar('ana', `${CASA}/cards/k1`, cartao({ banco: 'nubank', finais: '0001,5678' })));
    await assertSucceeds(gravar('ana', `${CASA}/cards/k2`, cartao({ finais: '1234' })));
    await assertSucceeds(gravar('ana', `${CASA}/cards/k3`, cartao({ finais: Array(10).fill('1234').join(',') })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/cards/cartao1`), { banco: 'inter', finais: '0002' }));
    await assertFails(gravar('ana', `${CASA}/cards/k4`, cartao({ finais: Array(11).fill('1234').join(',') })));
    for (const finais of ['123', '12345', '0001, 5678', '0001,', ',0001', 'abcd', '']) {
      await assertFails(gravar('ana', `${CASA}/cards/k5`, cartao({ finais })));
    }
    await assertFails(gravar('ana', `${CASA}/cards/k6`, cartao({ finais: ['0001'] })));
    await assertFails(gravar('ana', `${CASA}/cards/k7`, cartao({ banco: 'Inter' })));
    await assertFails(gravar('ana', `${CASA}/cards/k8`, cartao({ final: '0001' })));
  });

  test('o limite do cartão é um inteiro maior que zero, e se põe e se tira depois', async () => {
    await assertSucceeds(gravar('ana', `${CASA}/cards/k1`, cartao({ limiteCentavos: 500000 })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/cards/cartao1`), { limiteCentavos: 1 }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/cards/cartao1`), { limiteCentavos: deleteField() }));
    for (const limiteCentavos of [0, -1, 1500.5, '500000', true, null]) {
      await assertFails(gravar('ana', `${CASA}/cards/k2`, cartao({ limiteCentavos })));
    }
    await assertFails(updateDoc(doc(db('caio'), `${CASA}/cards/cartao1`), { limiteCentavos: 1 }));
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

describe('nomes dos lugares', () => {
  const P = `${CASA}/places`;
  const idDe = (lugar) => Buffer.from(lugar, 'utf8').toString('base64url');
  const dar = (uid, lugar, resto = {}) => gravar(uid, `${P}/${idDe(lugar)}`, { lugar, nome: 'Lava Rápido', ...resto });

  test('o membro lê, dá, troca e tira o nome', async () => {
    await assertSucceeds(dar('ana', 'JOTASILVA'));
    await assertSucceeds(dar('bia', 'JOTASILVA', { nome: 'Lava Rápido do Jota' }));
    await assertSucceeds(getDocs(collection(db('bia'), P)));
    await assertSucceeds(deleteDoc(doc(db('ana'), `${P}/${idDe('JOTASILVA')}`)));
    // O que já não existe também: outro aparelho pode tê-lo tirado antes.
    await assertSucceeds(deleteDoc(doc(db('ana'), `${P}/${idDe('JOTASILVA')}`)));
  });

  test('o id é a chave do lugar em base64 de URL, com qualquer letra e tamanho', async () => {
    // Os três dão, no base64 comum, um "+", uma "/" e cada número de "=" no fim.
    const chaves = ['A', 'AB', 'ABC', 'LOJA/2 >>> ???', 'CAFÉ ☕ 😀', 'ÿ~~?>', '日本', 'X'.repeat(200)];
    assert.ok(chaves.some((c) => idDe(c).includes('-')) && chaves.some((c) => idDe(c).includes('_')));
    for (const chave of chaves) await assertSucceeds(dar('ana', chave));
    await assertFails(gravar('ana', `${P}/JOTASILVA`, { lugar: 'JOTASILVA', nome: 'Lava Rápido' }));
    await assertFails(gravar('ana', `${P}/${idDe('OUTRO')}`, { lugar: 'JOTASILVA', nome: 'Lava Rápido' }));
  });

  test('o nome tem de 1 a 60 caracteres, e nenhum campo a mais', async () => {
    await assertSucceeds(dar('ana', 'JOTASILVA', { nome: 'x'.repeat(60) }));
    for (const nome of ['', '  ', 'x'.repeat(61), 7, null]) await assertFails(dar('ana', 'JOTASILVA', { nome }));
    await assertFails(dar('ana', 'JOTASILVA', { categoria: 'lazer' }));
    await assertFails(gravar('ana', `${P}/${idDe('JOTASILVA')}`, { nome: 'Lava Rápido' }));
    await assertFails(dar('ana', 'X'.repeat(201)));
    await assertFails(gravar('ana', `${P}/vazio`, { lugar: '', nome: 'Lava Rápido' }));
  });

  test('quem não é membro não lê, não dá nem tira', async () => {
    await dar('ana', 'JOTASILVA');
    await assertFails(getDocs(collection(db('caio'), P)));
    await assertFails(dar('caio', 'OUTRO'));
    await assertFails(deleteDoc(doc(db('caio'), `${P}/${idDe('JOTASILVA')}`)));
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

  test('a categoria muda de mãe e de nível, nos dois sentidos', async () => {
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/categories/uber`), { mae: 'lazer' }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${CASA}/categories/uber`), { mae: deleteField() }));
    await assertSucceeds(updateDoc(doc(db('bia'), `${CASA}/categories/lazer`), { mae: 'transporte' }));
    // A que virou subcategoria não é mais mãe de ninguém.
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/categories/uber`), { mae: 'lazer' }));
  });

  test('nenhuma categoria fica dentro dela mesma', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${CASA}/categories/lazer`), { mae: 'lazer' }));
    await assertFails(gravar('ana', `${CASA}/categories/lazer`, { nome: 'Lazer', mae: 'lazer', arquivada: false }));
    await assertFails(gravar('ana', `${CASA}/categories/nova`, { nome: 'Nova', mae: 'nova', arquivada: false }));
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

describe('lançamentos', () => {
  const T = `${CASA}/transactions`;

  test('os dois membros leem o lançamento, pelo get e pela consulta do mês', async () => {
    await assertSucceeds(getDoc(doc(db('bia'), `${T}/imp1`)));
    const q = query(collection(db('ana'), T), where('data', '>=', '2026-12-01'), where('data', '<=', '2026-12-31'));
    const snap = await assertSucceeds(getDocs(q));
    assert.deepEqual(snap.docs.map((d) => d.id), ['manual1']);
  });

  test('o membro consulta só os lançamentos com categoria, e quem é de fora não', async () => {
    await assertSucceeds(gravar('ana', `${T}/n1`, lancamento({ categoria: 'uber' })));
    const comCategoria = (uid) => getDocs(query(collection(db(uid), T), where('categoria', '>', '')));
    const snap = await assertSucceeds(comCategoria('bia'));
    assert.deepEqual(snap.docs.map((d) => d.id), ['n1']);
    await assertFails(comCategoria('caio'));
  });

  test('o membro cria receita e despesa manuais, previstas ou realizadas', async () => {
    await assertSucceeds(gravar('ana', `${T}/n1`, lancamento()));
    await assertSucceeds(gravar('bia', `${T}/n2`, lancamento({ natureza: 'receita', valorCentavos: 500000, status: 'realizado' })));
  });

  test('o valor confirmado é só do previsto, e a fatura não o tem', async () => {
    await assertSucceeds(gravar('ana', `${T}/n1`, lancamento({ valorConfirmado: true })));
    await assertSucceeds(gravar('ana', `${T}/n2`, transferencia({ valorConfirmado: true })));
    await assertSucceeds(gravar('bia', `${T}/n1`, lancamento({ status: 'realizado' })));
    await assertFails(gravar('ana', `${T}/n3`, lancamento({ status: 'realizado', valorConfirmado: true })));
    await assertFails(gravar('ana', `${T}/fatura-cartao1-2027-01`, fatura({ valorConfirmado: true })));
    for (const valorConfirmado of [false, null, 'true', 1]) {
      await assertFails(gravar('ana', `${T}/n4`, lancamento({ valorConfirmado })));
    }
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp1`), { valorConfirmado: true }));
  });

  test('confirmar grava só a marca, e o previsto que foi pago enquanto isso continua pago', async () => {
    await assertSucceeds(gravar('ana', `${T}/n1`, lancamento()));
    await assertSucceeds(updateDoc(doc(db('ana'), `${T}/n1`), { valorConfirmado: true }));
    await assertSucceeds(gravar('bia', `${T}/n1`, lancamento({ status: 'realizado' })));
    await assertFails(updateDoc(doc(db('ana'), `${T}/n1`), { valorConfirmado: true }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/sumiu`), { valorConfirmado: true }));
  });

  test('conta do fluxo de caixa e categoria ou subcategoria são opcionais', async () => {
    await assertSucceeds(gravar('ana', `${T}/n1`, lancamento({ conta: 'corrente', categoria: 'uber' })));
    await assertSucceeds(gravar('ana', `${T}/n2`, lancamento({ categoria: 'transporte' })));
  });

  test('a conta tem de ser do fluxo de caixa da casa, e a categoria tem de existir', async () => {
    await assertFails(gravar('ana', `${T}/n1`, lancamento({ conta: 'reserva' })));
    await assertFails(gravar('ana', `${T}/n6`, lancamento({ conta: 'paralela' })));
    await assertFails(gravar('ana', `${T}/n2`, lancamento({ conta: 'nao-existe' })));
    await assertFails(gravar('ana', `${T}/n3`, lancamento({ categoria: 'nao-existe' })));
    await assertFails(gravar('ana', `${T}/n4`, lancamento({ conta: '../../casa2/accounts/x' })));
    await assertFails(gravar('ana', `${T}/n5`, lancamento({ categoria: 'uber/x/y' })));
  });

  test('o investimento marcado no fluxo de caixa recebe lançamento', async () => {
    await assertSucceeds(gravar('ana', `${T}/n1`, lancamento({ conta: 'caixinha' })));
    await assertSucceeds(gravar('bia', `${T}/n2`, lancamento({ natureza: 'receita', valorCentavos: 100, conta: 'caixinha' })));
  });

  test('o lançamento numa conta que saiu do fluxo de caixa se altera, mas nenhum passa para ela', async () => {
    await assertSucceeds(updateDoc(doc(db('ana'), `${T}/manual-paralela`), { status: 'realizado', descricao: 'Feira' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/manual1`), { conta: 'paralela' }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${T}/manual-paralela`), { conta: 'corrente' }));
  });

  test('o id com "/" não alcança documento abaixo de um cadastro', async () => {
    await assertFails(gravar('ana', `${T}/n1`, lancamento({ conta: 'corrente/sub/falsa' })));
    await assertFails(gravar('ana', `${T}/n2`, lancamento({ categoria: 'lazer/sub/falsa' })));
  });

  test('o valor é inteiro em centavos, diferente de zero e com o sinal da natureza', async () => {
    await assertFails(gravar('ana', `${T}/n1`, lancamento({ valorCentavos: 0 })));
    await assertFails(gravar('ana', `${T}/n2`, lancamento({ valorCentavos: -123.45 })));
    await assertFails(gravar('ana', `${T}/n3`, lancamento({ valorCentavos: '-12345' })));
    await assertFails(gravar('ana', `${T}/n4`, lancamento({ valorCentavos: 12345 })));
    await assertFails(gravar('ana', `${T}/n5`, lancamento({ natureza: 'receita', valorCentavos: -12345 })));
  });

  test('a data vem como AAAA-MM-DD', async () => {
    await assertSucceeds(gravar('ana', `${T}/n1`, lancamento({ data: '2027-01-31' })));
    for (const data of ['2026-13-01', '2026-12-32', '2026-12-00', '20/12/2026', '2026-12-1']) {
      await assertFails(gravar('ana', `${T}/x${data.replace(/\W/g, '')}`, lancamento({ data })));
    }
    await assertFails(gravar('ana', `${T}/n2`, lancamento({ data: Timestamp.fromMillis(1_700_000_000_000) })));
  });

  test('a descrição tem de 1 a 200 caracteres, sem ser só espaço', async () => {
    await assertSucceeds(gravar('ana', `${T}/n1`, lancamento({ descricao: 'ç'.repeat(200) })));
    await assertFails(gravar('ana', `${T}/n2`, lancamento({ descricao: 'd'.repeat(201) })));
    await assertFails(gravar('ana', `${T}/n3`, lancamento({ descricao: '  ' })));
  });

  test('status, natureza e origem só com os valores conhecidos', async () => {
    await assertFails(gravar('ana', `${T}/n1`, lancamento({ status: 'pago' })));
    await assertFails(gravar('ana', `${T}/n2`, lancamento({ natureza: 'outra' })));
    await assertFails(gravar('ana', `${T}/n3`, lancamento({ origem: 'captura' })));
  });

  test('o lançamento sem campo obrigatório ou com campo a mais é negado', async () => {
    for (const campo of ['data', 'descricao', 'valorCentavos', 'status', 'natureza', 'origem']) {
      const dados = lancamento();
      delete dados[campo];
      await assertFails(gravar('ana', `${T}/sem-${campo}`, dados));
    }
    await assertFails(gravar('ana', `${T}/n1`, lancamento({ cartao: 'cartao1' })));
  });

  test('o cliente não cria importado nem fatura sem cartão', async () => {
    await assertFails(gravar('ana', `${T}/n1`, importado()));
    await assertFails(gravar('ana', `${T}/n2`, lancamento({ natureza: 'fatura' })));
    await assertFails(gravar('ana', `${T}/n3`, importado({ natureza: 'transferencia', conta: 'corrente', contraConta: 'reserva' })));
    await assertFails(gravar('ana', `${T}/n4`, importado({ natureza: 'fatura' })));
  });

  test('o membro grava, paga e apaga a fatura do cartão, no id do mês dela', async () => {
    await assertSucceeds(gravar('ana', `${T}/fatura-cartao1-2027-02`, fatura({ data: '2027-02-10' })));
    await assertSucceeds(gravar('bia', `${T}/fatura-cartao2-2027-01`, fatura({ cartao: 'cartao2', status: 'realizado', data: '2026-12-18' })));
    await assertSucceeds(updateDoc(doc(db('bia'), `${T}/fatura-cartao1-2027-01`), { status: 'realizado', data: '2026-12-18' }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${T}/fatura-cartao1-2027-01`), { valorCentavos: -50000 }));
    await assertSucceeds(deleteDoc(doc(db('ana'), `${T}/fatura-cartao1-2027-01`)));
  });

  test('a fatura do cliente tem cartão da casa, conta do fluxo e o id fatura-{cartao}-AAAA-MM', async () => {
    const semCartao = fatura();
    delete semCartao.cartao;
    await assertFails(gravar('ana', `${T}/fatura-cartao1-2027-02`, semCartao));
    const semConta = fatura();
    delete semConta.conta;
    await assertFails(gravar('ana', `${T}/fatura-cartao1-2027-02`, semConta));
    for (const id of ['f1', 'fatura-cartao2-2027-02', 'fatura-cartao1-2027-13', 'fatura-cartao1-2027-2', 'fatura-cartao1-2027-02-x']) {
      await assertFails(gravar('ana', `${T}/${id}`, fatura()));
    }
    await assertFails(gravar('ana', `${T}/fatura-nao-existe-2027-02`, fatura({ cartao: 'nao-existe' })));
    await assertFails(gravar('ana', `${T}/fatura-cartao1-2027-02`, fatura({ valorCentavos: 100 })));
    await assertFails(gravar('ana', `${T}/fatura-cartao1-2027-02`, fatura({ conta: 'reserva' })));
    await assertFails(gravar('ana', `${T}/fatura-cartao1-2027-02`, fatura({ recorrencia: 'aluguel' })));
    // O cartão é da casa: o da outra casa não serve.
    await assertFails(gravar('caio', 'households/casa2/transactions/fatura-cartao1-2027-02', fatura()));
  });

  test('a fatura não troca de cartão, e o cartão vai só na fatura', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${T}/fatura-cartao1-2027-01`), { cartao: 'cartao2' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/fatura-cartao1-2027-01`), { natureza: 'despesa' }));
    await assertFails(gravar('ana', `${T}/t1`, transferencia({ cartao: 'cartao1' })));
    await assertFails(updateDoc(doc(db('ana'), `${T}/manual1`), { cartao: 'cartao1' }));
  });

  test('o membro lança aporte, resgate e transferência entre contas do fluxo', async () => {
    await assertSucceeds(gravar('ana', `${T}/t1`, transferencia()));
    await assertSucceeds(gravar('bia', `${T}/t2`, transferencia({ descricao: 'Resgate', valorCentavos: 10000 })));
    await assertSucceeds(gravar('ana', `${T}/t3`, transferencia({ descricao: 'Pix', contraConta: 'caixinha' })));
    await assertSucceeds(gravar('ana', `${T}/t4`, transferencia({ contraConta: 'paralela', status: 'realizado' })));
  });

  test('a transferência manual tem as duas contas, diferentes, e a conta é do fluxo', async () => {
    const semConta = transferencia();
    delete semConta.conta;
    await assertFails(gravar('ana', `${T}/t1`, semConta));
    await assertFails(gravar('ana', `${T}/t2`, transferencia({ contraConta: 'corrente' })));
    await assertFails(gravar('ana', `${T}/t3`, transferencia({ contraConta: 'nao-existe' })));
    await assertFails(gravar('ana', `${T}/t4`, transferencia({ conta: 'paralela' })));
    await assertFails(gravar('ana', `${T}/t5`, transferencia({ conta: 'reserva', contraConta: 'corrente' })));
    await assertFails(gravar('ana', `${T}/t6`, transferencia({ valorCentavos: 0 })));
    const semContra = transferencia();
    delete semContra.contraConta;
    await assertFails(gravar('ana', `${T}/t7`, semContra));
  });

  test('o membro altera, realiza e apaga a transferência manual', async () => {
    await assertSucceeds(gravar('ana', `${T}/t1`, transferencia()));
    await assertSucceeds(updateDoc(doc(db('bia'), `${T}/t1`), { status: 'realizado', valorCentavos: 25000 }));
    await assertSucceeds(updateDoc(doc(db('bia'), `${T}/t1`), { contraConta: 'caixinha' }));
    await assertFails(updateDoc(doc(db('bia'), `${T}/t1`), { contraConta: 'corrente' }));
    await assertFails(updateDoc(doc(db('bia'), `${T}/t1`), { natureza: 'despesa' }));
    await assertSucceeds(deleteDoc(doc(db('ana'), `${T}/t1`)));
  });

  test('a contraConta vai na transferência e só nela', async () => {
    await assertFails(gravar('ana', `${T}/n1`, lancamento({ contraConta: 'reserva' })));
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp-transf`), { contraConta: 'nao-existe', categoria: 'lazer' }));
  });

  // O admin não passa pelas regras: o importado fora do formato não aceita
  // nem a categoria, e o import tem de gravar no formato da regra.
  test('o importado fora do formato não aceita nem a categoria', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp-orfa`), { categoria: 'lazer' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp-zero`), { categoria: 'lazer' }));
  });

  test('o membro altera o manual: realiza, muda o valor e tira a categoria', async () => {
    await assertSucceeds(updateDoc(doc(db('bia'), `${T}/manual1`), { status: 'realizado', valorCentavos: -11000 }));
    await assertSucceeds(gravar('ana', `${T}/manual1`, lancamento({ categoria: 'lazer', conta: 'corrente' })));
    await assertSucceeds(gravar('ana', `${T}/manual1`, lancamento()));
  });

  test('o manual não vira importado nem fatura', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${T}/manual1`), { origem: 'import' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/manual1`), { natureza: 'fatura' }));
  });

  test('no importado, o cliente põe, troca e tira só a categoria', async () => {
    await assertSucceeds(updateDoc(doc(db('ana'), `${T}/imp1`), { categoria: 'lazer' }));
    await assertSucceeds(updateDoc(doc(db('bia'), `${T}/imp1`), { categoria: 'uber' }));
    await assertSucceeds(gravar('ana', `${T}/imp1`, importado()));
    await assertSucceeds(updateDoc(doc(db('ana'), `${T}/imp-transf`), { categoria: 'lazer' }));
  });

  test('no importado, o cliente não muda valor, status, data, conta nem origem', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp1`), { valorCentavos: -1 }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp1`), { status: 'previsto' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp1`), { data: '2026-11-06' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp1`), { conta: 'corrente' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp1`), { origem: 'manual' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/imp1`), { categoria: 'nao-existe' }));
  });

  test('no lançado pelo push, o cliente põe, troca e tira só a categoria', async () => {
    await assertSucceeds(updateDoc(doc(db('ana'), `${T}/cap-c1`), { categoria: 'lazer' }));
    await assertSucceeds(updateDoc(doc(db('bia'), `${T}/cap-c1`), { categoria: 'uber' }));
    await assertSucceeds(gravar('ana', `${T}/cap-c1`, lancadoPeloPush()));
  });

  test('no lançado pelo push, o cliente não muda valor, status, data, descrição, conta nem origem', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${T}/cap-c1`), { valorCentavos: 1 }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/cap-c1`), { status: 'previsto' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/cap-c1`), { data: '2026-11-19' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/cap-c1`), { descricao: 'Outro' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/cap-c1`), { conta: 'caixinha' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/cap-c1`), { origem: 'manual' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/manual1`), { origem: 'captura', captura: 'c1' }));
  });

  test('o membro apaga o lançado pelo push e o recria, como desfazer', async () => {
    await assertSucceeds(deleteDoc(doc(db('bia'), `${T}/cap-c1`)));
    await assertSucceeds(gravar('ana', `${T}/cap-c1`, lancadoPeloPush({ categoria: 'lazer' })));
  });

  test('o lançado pelo push dá baixa num previsto num lote só, e o desfazer devolve os dois', async () => {
    const ana = db('ana');
    const luz = lancamento({ descricao: 'Luz', valorCentavos: 4800, natureza: 'receita', conta: 'corrente' });
    await assertSucceeds(gravar('ana', `${T}/luz`, { ...luz, valorConfirmado: true }));

    const baixa = writeBatch(ana);
    baixa.set(doc(ana, `${T}/luz`), { ...luz, data: '2026-11-18', valorCentavos: 5000, status: 'realizado' });
    baixa.delete(doc(ana, `${T}/cap-c1`));
    await assertSucceeds(baixa.commit());

    const volta = writeBatch(ana);
    volta.set(doc(ana, `${T}/luz`), { ...luz, valorConfirmado: true });
    volta.set(doc(ana, `${T}/cap-c1`), lancadoPeloPush());
    await assertSucceeds(volta.commit());
  });

  test('o lançado pelo push só se recria com o id cap- de uma captura da casa', async () => {
    await assertFails(gravar('ana', `${T}/outro`, lancadoPeloPush()));
    await assertFails(gravar('ana', `${T}/cap-c9`, lancadoPeloPush({ captura: 'c9' })));
    await assertFails(gravar('ana', `${T}/cap-c0`, lancadoPeloPush()));
    await assertFails(gravar('ana', `${T}/cap-c1`, lancadoPeloPush({ recorrencia: 'aluguel' })));
    const semCaptura = lancadoPeloPush();
    delete semCaptura.captura;
    await assertFails(gravar('ana', `${T}/cap-c1`, semCaptura));
    await assertFails(gravar('ana', `${T}/n1`, lancamento({ captura: 'c1' })));
  });

  test('a transferência lançada pelo push se recria com as duas contas, diferentes, e a conta no fluxo de caixa', async () => {
    const pix = (extra) => lancadoPeloPush({ natureza: 'transferencia', valorCentavos: -5000, contraConta: 'caixinha', ...extra });
    await assertSucceeds(deleteDoc(doc(db('ana'), `${T}/cap-c1`)));
    await assertSucceeds(gravar('ana', `${T}/cap-c1`, pix()));
    await assertFails(updateDoc(doc(db('ana'), `${T}/cap-c1`), { contraConta: 'reserva' }));
    await assertSucceeds(deleteDoc(doc(db('ana'), `${T}/cap-c1`)));
    await assertFails(gravar('ana', `${T}/cap-c1`, pix({ contraConta: 'corrente' })));
    await assertFails(gravar('ana', `${T}/cap-c1`, pix({ conta: 'reserva', contraConta: 'corrente' })));
    const semConta = pix();
    delete semConta.conta;
    await assertFails(gravar('ana', `${T}/cap-c1`, semConta));
    await assertFails(gravar('ana', `${T}/n1`, pix()));
    await assertSucceeds(gravar('ana', `${T}/cap-c1`, pix({ contraConta: 'reserva', valorCentavos: 5000 })));
  });

  test('o membro apaga o manual, e ninguém apaga o importado', async () => {
    await assertSucceeds(deleteDoc(doc(db('bia'), `${T}/manual1`)));
    await assertFails(deleteDoc(doc(db('ana'), `${T}/imp1`)));
  });

  test('quem não é membro e o anônimo não leem, criam, alteram nem apagam', async () => {
    await assertFails(getDoc(doc(db('caio'), `${T}/manual1`)));
    await assertFails(getDocs(collection(db('caio'), T)));
    await assertFails(gravar('caio', `${T}/n1`, lancamento()));
    await assertFails(updateDoc(doc(db('caio'), `${T}/manual1`), { status: 'realizado' }));
    await assertFails(deleteDoc(doc(db('caio'), `${T}/manual1`)));
    await assertFails(getDoc(doc(db(), `${T}/manual1`)));
  });

  test('o lançamento numa casa que não existe é negado', async () => {
    await assertFails(gravar('ana', 'households/naoexiste/transactions/n1', lancamento()));
  });

  test('o previsto nasce com o vínculo de uma recorrência da casa', async () => {
    await assertSucceeds(gravar('ana', `${T}/aluguel-2027-02`, lancamento({ data: '2027-02-10', recorrencia: 'aluguel' })));
    await assertFails(gravar('ana', `${T}/n1`, lancamento({ recorrencia: 'nao-existe' })));
    await assertFails(gravar('ana', `${T}/n2`, lancamento({ recorrencia: 'aluguel/x/y' })));
    await assertFails(gravar('ana', `${T}/n3`, lancamento({ recorrencia: 123 })));
    // A recorrência é da casa: a da outra casa não serve.
    await assertFails(gravar('caio', 'households/casa2/transactions/n1', lancamento({ recorrencia: 'aluguel' })));
  });

  test('o previsto da recorrência se realiza, se edita e se apaga, com o vínculo intacto', async () => {
    await assertSucceeds(updateDoc(doc(db('bia'), `${T}/aluguel-2027-01`), { status: 'realizado', data: '2026-12-18' }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${T}/aluguel-2027-01`), { valorCentavos: -160000, categoria: 'lazer' }));
    await assertSucceeds(deleteDoc(doc(db('ana'), `${T}/aluguel-2027-01`)));
  });

  test('o vínculo com a recorrência não se põe, não se troca e não se tira', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${T}/manual1`), { recorrencia: 'aluguel' }));
    await assertFails(updateDoc(doc(db('ana'), `${T}/aluguel-2027-01`), { recorrencia: 'rec-paralela' }));
    await assertFails(gravar('ana', `${T}/aluguel-2027-01`, lancamento({ data: '2027-01-10', descricao: 'Aluguel', valorCentavos: -150000 })));
  });
});

describe('compras', () => {
  const C = `${CASA}/purchases`;

  test('os dois membros leem as compras, pelo get e pela coleção inteira', async () => {
    await assertSucceeds(getDoc(doc(db('bia'), `${C}/compra1`)));
    const snap = await assertSucceeds(getDocs(collection(db('ana'), C)));
    assert.deepEqual(snap.docs.map((d) => d.id).sort(), ['cap-c0', 'compra1']);
  });

  test('o membro cria a compra à vista e a parcelada, com categoria opcional', async () => {
    await assertSucceeds(gravar('ana', `${C}/c1`, compra()));
    await assertSucceeds(gravar('bia', `${C}/c2`, compra({ cartao: 'cartao2', parcelas: 12, valorCentavos: -120000, categoria: 'uber' })));
    await assertSucceeds(gravar('ana', `${C}/c3`, compra({ parcelas: 48, categoria: 'transporte' })));
  });

  test('o valor é a compra inteira, negativo, com pelo menos um centavo por parcela', async () => {
    await assertSucceeds(gravar('ana', `${C}/c1`, compra({ parcelas: 2, valorCentavos: -2 })));
    await assertFails(gravar('ana', `${C}/c2`, compra({ parcelas: 3, valorCentavos: -2 })));
    for (const valorCentavos of [0, 100, -12.5, '-100']) {
      await assertFails(gravar('ana', `${C}/v${String(valorCentavos).replace(/\W/g, '')}`, compra({ valorCentavos })));
    }
  });

  test('as parcelas vão de 1 a 48, inteiras', async () => {
    for (const parcelas of [0, 49, 2.5, '2']) {
      await assertFails(gravar('ana', `${C}/p${String(parcelas).replace(/\W/g, '')}`, compra({ parcelas })));
    }
  });

  test('o cartão e a categoria têm de existir na casa', async () => {
    await assertFails(gravar('ana', `${C}/c1`, compra({ cartao: 'nao-existe' })));
    await assertFails(gravar('ana', `${C}/c2`, compra({ cartao: 'cartao1/x/y' })));
    await assertFails(gravar('ana', `${C}/c3`, compra({ categoria: 'nao-existe' })));
    // O cartão é da casa: o da outra casa não serve.
    await assertFails(gravar('caio', 'households/casa2/purchases/c1', compra()));
  });

  test('o final do cartão são 4 dígitos, e o membro o põe, troca e tira na compra manual', async () => {
    await assertSucceeds(gravar('ana', `${C}/c1`, compra({ final: '0123' })));
    const ref = doc(db('bia'), `${C}/compra1`);
    await assertSucceeds(updateDoc(ref, { final: '1111' }));
    await assertSucceeds(updateDoc(ref, { final: '2222', categoria: 'lazer' }));
    for (const final of ['', '123', '12345', '12a4', ' 1234', 1234, null, ['1234']]) {
      await assertFails(updateDoc(ref, { final }));
    }
    await assertSucceeds(updateDoc(ref, { final: deleteField() }));
  });

  test('na compra do push, o final é o do aviso: o cliente não o põe, não o troca nem o tira', async () => {
    const ref = doc(db('ana'), `${C}/cap-c0`);
    await assertFails(updateDoc(ref, { final: '1111' }));
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), `${C}/cap-c0`), { final: '1111' }));
    await assertFails(updateDoc(ref, { final: '2222' }));
    await assertFails(updateDoc(ref, { final: deleteField() }));
    await assertSucceeds(updateDoc(ref, { categoria: 'lazer', estornadaEm: '2026-12-19', foraDaMedia: true }));
    // O desfazer recria a compra com ele.
    await assertSucceeds(deleteDoc(ref));
    await assertSucceeds(gravar('bia', `${C}/cap-c0`, doPush({ final: '1111' })));
  });

  test('a data vem como AAAA-MM-DD, e a descrição tem de 1 a 200 caracteres', async () => {
    await assertFails(gravar('ana', `${C}/c1`, compra({ data: '18/12/2026' })));
    await assertFails(gravar('ana', `${C}/c2`, compra({ data: '2026-12-32' })));
    await assertSucceeds(gravar('ana', `${C}/c3`, compra({ descricao: 'ç'.repeat(200) })));
    await assertFails(gravar('ana', `${C}/c4`, compra({ descricao: 'd'.repeat(201) })));
    await assertFails(gravar('ana', `${C}/c5`, compra({ descricao: ' ' })));
  });

  test('a compra sem campo obrigatório ou com campo a mais é negada', async () => {
    for (const campo of ['cartao', 'data', 'descricao', 'valorCentavos', 'parcelas', 'origem']) {
      const dados = compra();
      delete dados[campo];
      await assertFails(gravar('ana', `${C}/sem-${campo}`, dados));
    }
    await assertFails(gravar('ana', `${C}/c1`, compra({ conta: 'corrente' })));
  });

  test('o cliente cria só a compra manual', async () => {
    await assertFails(gravar('ana', `${C}/c1`, compra({ origem: 'captura' })));
    await assertFails(gravar('ana', `${C}/c2`, compra({ origem: 'import' })));
  });

  test('o membro altera e apaga a compra manual, que não muda de origem', async () => {
    await assertSucceeds(updateDoc(doc(db('bia'), `${C}/compra1`), { valorCentavos: -999, parcelas: 3, categoria: 'lazer' }));
    await assertSucceeds(gravar('ana', `${C}/compra1`, compra({ cartao: 'cartao2' })));
    await assertFails(updateDoc(doc(db('ana'), `${C}/compra1`), { origem: 'captura' }));
    await assertSucceeds(deleteDoc(doc(db('ana'), `${C}/compra1`)));
  });

  test('o membro marca e desmarca o estorno na compra manual e na do push', async () => {
    for (const [id, original] of [['compra1', compra()], ['cap-c0', doPush()]]) {
      const ref = doc(db('ana'), `${C}/${id}`);
      await assertSucceeds(updateDoc(ref, { estornadaEm: original.data }));
      await assertSucceeds(updateDoc(ref, { estornadaEm: '2027-01-15', categoria: 'lazer' }));
      await assertSucceeds(updateDoc(ref, { estornadaEm: deleteField() }));
    }
  });

  test('o estorno é um dia válido, da compra em diante', async () => {
    for (const id of ['compra1', 'cap-c0']) {
      for (const estornadaEm of ['2026-12-17', '18/12/2026', '2026-12-32', '', true, null]) {
        await assertFails(updateDoc(doc(db('ana'), `${C}/${id}`), { estornadaEm }));
      }
    }
    // A data da compra estornada também não passa do estorno.
    await assertSucceeds(updateDoc(doc(db('ana'), `${C}/compra1`), { estornadaEm: '2026-12-19' }));
    await assertFails(updateDoc(doc(db('ana'), `${C}/compra1`), { data: '2026-12-20' }));
  });

  test('o membro põe e tira a compra da média, na manual e na do push, e só o true vale', async () => {
    for (const id of ['compra1', 'cap-c0']) {
      const ref = doc(db('ana'), `${C}/${id}`);
      await assertSucceeds(updateDoc(ref, { foraDaMedia: true }));
      await assertSucceeds(updateDoc(ref, { foraDaMedia: deleteField() }));
      for (const foraDaMedia of [false, null, 'true', 1]) {
        await assertFails(updateDoc(ref, { foraDaMedia }));
      }
    }
    await assertSucceeds(gravar('ana', `${C}/c1`, compra({ foraDaMedia: true })));
  });

  test('só a compra à vista sai da média: a parcelada nunca entra nela', async () => {
    await assertFails(gravar('ana', `${C}/c1`, compra({ foraDaMedia: true, parcelas: 2 })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${C}/compra1`), { foraDaMedia: true }));
    await assertFails(updateDoc(doc(db('ana'), `${C}/compra1`), { parcelas: 2 }));
  });

  test('a compra à mão pode ser prevista, à vista ou parcelada, e deixa de ser quando o banco cobra', async () => {
    const ref = doc(db('ana'), `${C}/compra1`);
    await assertSucceeds(gravar('ana', `${C}/c1`, compra({ prevista: true, data: '2099-01-31', foraDaMedia: true })));
    await assertSucceeds(gravar('bia', `${C}/c2`, compra({ prevista: true, parcelas: 3 })));
    await assertSucceeds(updateDoc(ref, { prevista: true }));
    for (const prevista of [false, null, 'true', 1]) {
      await assertFails(updateDoc(ref, { prevista }));
    }
    await assertSucceeds(updateDoc(ref, { prevista: deleteField() }));
  });

  test('a edição de uma compra que já saiu não a traz de volta', async () => {
    const ana = db('ana');
    const ref = doc(ana, `${C}/c1`);
    await assertSucceeds(setDoc(ref, compra({ prevista: true })));
    await assertSucceeds(deleteDoc(ref));
    await assert.rejects(updateDoc(ref, { categoria: deleteField() }), ({ code }) => ['not-found', 'permission-denied'].includes(code));
    assert.equal((await getDoc(ref)).exists(), false);
  });

  test('a compra prevista não tem estorno, e a do push nunca é prevista', async () => {
    const ref = doc(db('ana'), `${C}/compra1`);
    await assertFails(gravar('ana', `${C}/c1`, compra({ prevista: true, estornadaEm: '2026-12-19' })));
    await assertSucceeds(updateDoc(ref, { estornadaEm: '2026-12-19' }));
    await assertFails(updateDoc(ref, { prevista: true }));
    await assertSucceeds(updateDoc(ref, { prevista: true, estornadaEm: deleteField() }));
    await assertFails(updateDoc(ref, { estornadaEm: '2026-12-19' }));
    await assertFails(updateDoc(doc(db('ana'), `${C}/cap-c0`), { prevista: true }));
    await assertSucceeds(deleteDoc(doc(db('ana'), `${C}/cap-c0`)));
    await assertFails(gravar('ana', `${C}/cap-c0`, doPush({ prevista: true })));
  });

  test('o membro confirma a prevista com a compra do push, numa gravação só, e desfaz', async () => {
    const ana = db('ana');
    const prevista = compra({ prevista: true, categoria: 'lazer', foraDaMedia: true });
    await assertSucceeds(gravar('ana', `${C}/c1`, prevista));
    const confirmar = writeBatch(ana);
    confirmar.update(doc(ana, `${C}/cap-c0`), { categoria: 'lazer', foraDaMedia: true });
    confirmar.delete(doc(ana, `${C}/c1`));
    await assertSucceeds(confirmar.commit());
    const desfazer = writeBatch(ana);
    desfazer.set(doc(ana, `${C}/c1`), prevista);
    desfazer.update(doc(ana, `${C}/cap-c0`), { categoria: deleteField(), foraDaMedia: deleteField() });
    await assertSucceeds(desfazer.commit());
  });

  test('na compra do push, o cliente põe, troca e tira a categoria', async () => {
    await assertSucceeds(updateDoc(doc(db('ana'), `${C}/cap-c0`), { categoria: 'lazer' }));
    await assertSucceeds(updateDoc(doc(db('bia'), `${C}/cap-c0`), { categoria: 'uber' }));
    await assertSucceeds(gravar('ana', `${C}/cap-c0`, doPush()));
  });

  test('na compra do push, o cliente não muda valor, data, descrição, cartão, parcelas nem origem', async () => {
    await assertFails(updateDoc(doc(db('ana'), `${C}/cap-c0`), { valorCentavos: -1 }));
    await assertFails(updateDoc(doc(db('ana'), `${C}/cap-c0`), { data: '2026-12-19' }));
    await assertFails(updateDoc(doc(db('ana'), `${C}/cap-c0`), { descricao: 'Outra' }));
    await assertFails(updateDoc(doc(db('ana'), `${C}/cap-c0`), { cartao: 'cartao2' }));
    await assertFails(updateDoc(doc(db('ana'), `${C}/cap-c0`), { parcelas: 2 }));
    await assertFails(gravar('ana', `${C}/cap-c0`, compra()));
    await assertFails(updateDoc(doc(db('ana'), `${C}/compra1`), { origem: 'captura', captura: 'c0' }));
  });

  test('o membro apaga a compra do push e a recria, como desfazer', async () => {
    await assertSucceeds(deleteDoc(doc(db('ana'), `${C}/cap-c0`)));
    await assertSucceeds(gravar('bia', `${C}/cap-c0`, doPush({ categoria: 'lazer', estornadaEm: '2026-12-19', foraDaMedia: true })));
  });

  test('a compra do push só se recria com o id cap- de uma captura da casa', async () => {
    await assertFails(gravar('ana', `${C}/outro`, doPush()));
    await assertFails(gravar('ana', `${C}/cap-c9`, doPush({ captura: 'c9' })));
    await assertFails(gravar('ana', `${C}/cap-c1`, doPush()));
    const semCaptura = doPush();
    delete semCaptura.captura;
    await assertFails(gravar('ana', `${C}/cap-c0`, semCaptura));
    await assertFails(gravar('ana', `${C}/c1`, compra({ captura: 'c0' })));
  });

  test('quem não é membro e o anônimo não leem, criam, alteram nem apagam', async () => {
    await assertFails(getDoc(doc(db('caio'), `${C}/compra1`)));
    await assertFails(getDocs(collection(db('caio'), C)));
    await assertFails(gravar('caio', `${C}/c1`, compra()));
    await assertFails(updateDoc(doc(db('caio'), `${C}/compra1`), { parcelas: 2 }));
    await assertFails(deleteDoc(doc(db('caio'), `${C}/compra1`)));
    await assertFails(getDoc(doc(db(), `${C}/compra1`)));
  });

  test('a compra numa casa que não existe é negada', async () => {
    await assertFails(gravar('ana', 'households/naoexiste/purchases/c1', compra()));
  });
});

describe('recorrências', () => {
  const R = `${CASA}/recurrences`;

  test('os dois membros leem as recorrências, pelo get e pela coleção inteira', async () => {
    await assertSucceeds(getDoc(doc(db('bia'), `${R}/aluguel`)));
    const snap = await assertSucceeds(getDocs(collection(db('ana'), R)));
    assert.deepEqual(snap.docs.map((d) => d.id).sort(), ['aluguel', 'rec-paralela']);
  });

  test('o membro cria a de dia fixo e a de dia útil, com conta do fluxo e categoria opcionais', async () => {
    await assertSucceeds(gravar('ana', `${R}/r1`, recorrencia()));
    await assertSucceeds(
      gravar('bia', `${R}/r2`, recorrencia({ descricao: 'Salário', natureza: 'receita', valorCentavos: 500000, regra: 'util', dia: 5 })),
    );
    await assertSucceeds(gravar('ana', `${R}/r3`, recorrencia({ conta: 'corrente', categoria: 'uber', geradoAte: '2027-01' })));
    await assertSucceeds(gravar('ana', `${R}/r4`, recorrencia({ conta: 'caixinha', categoria: 'transporte' })));
  });

  test('o valor confirmado é opcional, e só o true vale', async () => {
    await assertSucceeds(gravar('ana', `${R}/r1`, recorrencia({ valorConfirmado: true })));
    await assertSucceeds(gravar('ana', `${R}/r1`, recorrencia()));
    for (const valorConfirmado of [false, null, 'true', 1]) {
      await assertFails(gravar('ana', `${R}/r2`, recorrencia({ valorConfirmado })));
    }
  });

  test('o membro edita, arquiva e avança o último mês gerado', async () => {
    await assertSucceeds(updateDoc(doc(db('ana'), `${R}/aluguel`), { valorCentavos: -160000, dia: 31 }));
    await assertSucceeds(updateDoc(doc(db('bia'), `${R}/aluguel`), { arquivada: true }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${R}/aluguel`), { geradoAte: '2027-02' }));
  });

  test('o valor é inteiro, com o sinal da natureza, e a fatura não se repete', async () => {
    await assertFails(gravar('ana', `${R}/n1`, recorrencia({ valorCentavos: 0 })));
    await assertFails(gravar('ana', `${R}/n2`, recorrencia({ valorCentavos: -1500.5 })));
    await assertFails(gravar('ana', `${R}/n3`, recorrencia({ valorCentavos: '-150000' })));
    await assertFails(gravar('ana', `${R}/n4`, recorrencia({ valorCentavos: 150000 })));
    await assertFails(gravar('ana', `${R}/n5`, recorrencia({ natureza: 'receita' })));
    await assertFails(gravar('ana', `${R}/n6`, recorrencia({ natureza: 'fatura' })));
  });

  test('a transferência tem as duas contas, diferentes, com a conta no fluxo de caixa, e só ela tem a outra', async () => {
    const guardar = (extra) => recorrencia({ descricao: 'Guardar', natureza: 'transferencia', conta: 'corrente', contraConta: 'reserva', ...extra });
    await assertSucceeds(gravar('ana', `${R}/t1`, guardar()));
    await assertSucceeds(gravar('ana', `${R}/t2`, guardar({ valorCentavos: 150000 })));
    await assertSucceeds(gravar('ana', `${R}/t3`, guardar({ contraConta: 'caixinha' })));
    await assertFails(gravar('ana', `${R}/n1`, guardar({ valorCentavos: 0 })));
    await assertFails(gravar('ana', `${R}/n2`, guardar({ contraConta: 'corrente' })));
    await assertFails(gravar('ana', `${R}/n3`, guardar({ contraConta: 'nao-existe' })));
    await assertFails(gravar('ana', `${R}/n4`, guardar({ contraConta: 'reserva/sub/falsa' })));
    await assertFails(gravar('ana', `${R}/n5`, guardar({ conta: 'reserva', contraConta: 'corrente' })));
    await assertFails(gravar('ana', `${R}/n6`, recorrencia({ natureza: 'transferencia', conta: 'corrente' })));
    await assertFails(gravar('ana', `${R}/n7`, recorrencia({ natureza: 'transferencia', contraConta: 'reserva' })));
    await assertFails(gravar('ana', `${R}/n8`, recorrencia({ conta: 'corrente', contraConta: 'reserva' })));
    // O previsto que nasce dela é uma transferência com o vínculo.
    const previsto = { natureza: 'transferencia', conta: 'corrente', contraConta: 'reserva', recorrencia: 't1' };
    await assertSucceeds(gravar('ana', `${CASA}/transactions/t1-2027-02`, lancamento({ data: '2027-02-01', ...previsto })));
  });

  test('o dia fixo vai de 1 a 31, e o dia útil, de 1 a 23', async () => {
    await assertSucceeds(gravar('ana', `${R}/n1`, recorrencia({ dia: 1 })));
    await assertSucceeds(gravar('ana', `${R}/n2`, recorrencia({ dia: 31 })));
    await assertSucceeds(gravar('ana', `${R}/n3`, recorrencia({ regra: 'util', dia: 23 })));
    await assertFails(gravar('ana', `${R}/n4`, recorrencia({ dia: 0 })));
    await assertFails(gravar('ana', `${R}/n5`, recorrencia({ dia: 32 })));
    await assertFails(gravar('ana', `${R}/n6`, recorrencia({ regra: 'util', dia: 0 })));
    await assertFails(gravar('ana', `${R}/n7`, recorrencia({ regra: 'util', dia: 24 })));
    await assertFails(gravar('ana', `${R}/n8`, recorrencia({ dia: '10' })));
    await assertFails(gravar('ana', `${R}/n9`, recorrencia({ dia: 10.5 })));
    await assertFails(gravar('ana', `${R}/n10`, recorrencia({ regra: 'semanal' })));
  });

  test('a de semanas vai de 1 a 4 e tem o começo, que só ela tem', async () => {
    const faxina = (extra) => recorrencia({ descricao: 'Faxina', regra: 'semanas', dia: 2, inicio: '2027-01-05', ...extra });
    await assertSucceeds(gravar('ana', `${R}/s1`, faxina()));
    await assertSucceeds(gravar('ana', `${R}/s2`, faxina({ dia: 1, conta: 'corrente', categoria: 'uber', geradoAte: '2027-01' })));
    await assertSucceeds(gravar('ana', `${R}/s3`, faxina({ dia: 4, natureza: 'transferencia', conta: 'corrente', contraConta: 'reserva' })));
    await assertFails(gravar('ana', `${R}/n1`, faxina({ dia: 0 })));
    await assertFails(gravar('ana', `${R}/n2`, faxina({ dia: 5 })));
    for (const inicio of ['2027-01', '05/01/2027', '2027-13-01', 20270105, null]) {
      await assertFails(gravar('ana', `${R}/n3`, faxina({ inicio })));
    }
    await assertFails(gravar('ana', `${R}/n4`, recorrencia({ regra: 'semanas', dia: 2 })));
    await assertFails(gravar('ana', `${R}/n5`, recorrencia({ inicio: '2027-01-05' })));
    await assertFails(gravar('ana', `${R}/n6`, recorrencia({ regra: 'util', dia: 5, inicio: '2027-01-05' })));
    // De mês para semanas e de volta, o documento inteiro é trocado.
    await assertSucceeds(gravar('ana', `${R}/aluguel`, faxina()));
    await assertSucceeds(gravar('ana', `${R}/aluguel`, recorrencia()));
  });

  test('a descrição tem de 1 a 200 caracteres, sem ser só espaço', async () => {
    await assertSucceeds(gravar('ana', `${R}/n1`, recorrencia({ descricao: 'ç'.repeat(200) })));
    await assertFails(gravar('ana', `${R}/n2`, recorrencia({ descricao: 'd'.repeat(201) })));
    await assertFails(gravar('ana', `${R}/n3`, recorrencia({ descricao: '  ' })));
  });

  test('o último mês gerado vem como AAAA-MM', async () => {
    for (const geradoAte of ['2026-13', '2026-00', '2026-1', '2026-12-01', '12/2026']) {
      await assertFails(gravar('ana', `${R}/x${geradoAte.replace(/\W/g, '')}`, recorrencia({ geradoAte })));
    }
    await assertFails(gravar('ana', `${R}/n1`, recorrencia({ geradoAte: 202612 })));
  });

  test('a conta tem de ser do fluxo de caixa da casa, e a categoria tem de existir', async () => {
    await assertFails(gravar('ana', `${R}/n1`, recorrencia({ conta: 'reserva' })));
    await assertFails(gravar('ana', `${R}/n2`, recorrencia({ conta: 'paralela' })));
    await assertFails(gravar('ana', `${R}/n3`, recorrencia({ conta: 'nao-existe' })));
    await assertFails(gravar('ana', `${R}/n4`, recorrencia({ conta: 'corrente/sub/falsa' })));
    await assertFails(gravar('ana', `${R}/n5`, recorrencia({ categoria: 'nao-existe' })));
    await assertFails(gravar('ana', `${R}/n6`, recorrencia({ categoria: 'lazer/sub/falsa' })));
  });

  test('a recorrência numa conta que saiu do fluxo de caixa se altera, mas nenhuma passa para ela', async () => {
    await assertSucceeds(updateDoc(doc(db('ana'), `${R}/rec-paralela`), { arquivada: true }));
    await assertFails(updateDoc(doc(db('ana'), `${R}/aluguel`), { conta: 'paralela' }));
    await assertSucceeds(updateDoc(doc(db('ana'), `${R}/rec-paralela`), { conta: 'corrente' }));
  });

  test('a recorrência sem campo obrigatório ou com campo a mais é negada', async () => {
    for (const campo of ['descricao', 'valorCentavos', 'natureza', 'regra', 'dia', 'arquivada']) {
      const dados = recorrencia();
      delete dados[campo];
      await assertFails(gravar('ana', `${R}/sem-${campo}`, dados));
    }
    await assertFails(gravar('ana', `${R}/n1`, recorrencia({ status: 'previsto' })));
    await assertFails(gravar('ana', `${R}/n2`, recorrencia({ arquivada: 'nao' })));
  });

  test('a geração grava os previstos e o último mês gerado juntos, numa transação', async () => {
    const ana = db('ana');
    await assertSucceeds(
      runTransaction(ana, async (t) => {
        await t.get(doc(ana, `${R}/aluguel`));
        await t.get(doc(ana, `${CASA}/transactions/aluguel-2027-02`));
        t.set(doc(ana, `${CASA}/transactions/aluguel-2027-02`), lancamento({ data: '2027-02-10', recorrencia: 'aluguel' }));
        t.update(doc(ana, `${R}/aluguel`), { geradoAte: '2027-02' });
      }),
    );
    const snap = await getDoc(doc(ana, `${R}/aluguel`));
    assert.equal(snap.data().geradoAte, '2027-02');
  });

  test('salvar troca a recorrência e o previsto dela juntos, numa transação, e o arquivamento apaga o previsto', async () => {
    const ana = db('ana');
    const previsto = `${CASA}/transactions/aluguel-2027-01`;
    await assertSucceeds(
      runTransaction(ana, async (t) => {
        await t.get(doc(ana, `${R}/aluguel`));
        await t.get(doc(ana, previsto));
        t.set(doc(ana, `${R}/aluguel`), recorrencia({ valorCentavos: -160000, geradoAte: '2027-01' }));
        t.set(doc(ana, previsto), lancamento({ data: '2027-01-10', descricao: 'Aluguel', valorCentavos: -160000, recorrencia: 'aluguel' }));
      }),
    );
    await assertSucceeds(
      runTransaction(ana, async (t) => {
        await t.get(doc(ana, `${R}/aluguel`));
        await t.get(doc(ana, previsto));
        t.set(doc(ana, `${R}/aluguel`), recorrencia({ valorCentavos: -160000, geradoAte: '2027-01', arquivada: true }));
        t.delete(doc(ana, previsto));
      }),
    );
    assert.equal((await getDoc(doc(ana, previsto))).exists(), false);
  });

  test('a de toda semana grava os 9 previstos de dois meses numa transação só, dentro do limite de consultas da regra', async () => {
    const ana = db('ana');
    const faxina = { descricao: 'Faxina', valorCentavos: -14000, conta: 'corrente', categoria: 'uber' };
    const guardar = { descricao: 'Guardar', natureza: 'transferencia', valorCentavos: -14000, conta: 'corrente', contraConta: 'reserva' };
    // As terças de 01/12/2026 a 26/01/2027.
    const dias = Array.from({ length: 9 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + 7 * i)).toISOString().slice(0, 10));
    for (const [id, campos] of Object.entries({ faxina, guardar })) {
      const semanal = (extra) => recorrencia({ ...campos, regra: 'semanas', dia: 1, inicio: dias[0], ...extra });
      const gravarTudo = (r, previstos) =>
        runTransaction(ana, async (t) => {
          await t.get(doc(ana, `${R}/${id}`));
          for (const dia of dias) await t.get(doc(ana, `${CASA}/transactions/${id}-${dia}`));
          t.set(doc(ana, `${R}/${id}`), r);
          for (const dia of dias) previstos(t, doc(ana, `${CASA}/transactions/${id}-${dia}`), dia);
        });
      await assertSucceeds(gravar('ana', `${R}/${id}`, semanal()));
      const nasce = (extra) => (t, ref, data) => t.set(ref, lancamento({ ...campos, ...extra, data, recorrencia: id }));
      await assertSucceeds(gravarTudo(semanal({ geradoAte: '2027-01' }), nasce({})));
      await assertSucceeds(gravarTudo(semanal({ geradoAte: '2027-01', valorCentavos: -16000 }), nasce({ valorCentavos: -16000 })));
      await assertSucceeds(gravarTudo(semanal({ dia: 2, geradoAte: '2026-11' }), (t, ref) => t.delete(ref)));
    }
  });

  test('ninguém apaga a recorrência', async () => {
    await assertFails(deleteDoc(doc(db('ana'), `${R}/aluguel`)));
  });

  test('quem não é membro e o anônimo não leem nem gravam', async () => {
    await assertFails(getDoc(doc(db('caio'), `${R}/aluguel`)));
    await assertFails(getDocs(collection(db('caio'), R)));
    await assertFails(gravar('caio', `${R}/n1`, recorrencia()));
    await assertFails(updateDoc(doc(db('caio'), `${R}/aluguel`), { arquivada: true }));
    await assertFails(getDoc(doc(db(), `${R}/aluguel`)));
    await assertFails(gravar(undefined, `${R}/n1`, recorrencia()));
  });

  test('a recorrência numa casa que não existe é negada', async () => {
    await assertFails(gravar('ana', 'households/naoexiste/recurrences/r1', recorrencia()));
  });
});

describe('âncoras', () => {
  const A = `${CASA}/anchors`;

  test('os dois membros leem as âncoras, pelo get e pela coleção inteira', async () => {
    await assertSucceeds(getDoc(doc(db('bia'), `${A}/caixa-2026-12-16`)));
    const snap = await assertSucceeds(getDocs(collection(db('ana'), A)));
    assert.deepEqual(snap.docs.map((d) => d.id), ['caixa-2026-12-16']);
  });

  test('o membro cria a âncora e confere de novo no mesmo dia, por cima', async () => {
    await assertSucceeds(gravar('ana', `${A}/caixa-2026-12-17`, ancora({ data: '2026-12-17' })));
    await assertSucceeds(gravar('bia', `${A}/caixa-2026-12-16`, ancora({ valorCentavos: 98765 })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${A}/caixa-2026-12-16`), { valorCentavos: 12 }));
  });

  test('o saldo zero ou negativo vale, mas o valor é inteiro em centavos', async () => {
    await assertSucceeds(gravar('ana', `${A}/caixa-2026-12-17`, ancora({ data: '2026-12-17', valorCentavos: 0 })));
    await assertSucceeds(gravar('ana', `${A}/caixa-2026-12-18`, ancora({ data: '2026-12-18', valorCentavos: -5000 })));
    await assertFails(gravar('ana', `${A}/caixa-2026-12-19`, ancora({ data: '2026-12-19', valorCentavos: 10.5 })));
    await assertFails(gravar('ana', `${A}/caixa-2026-12-20`, ancora({ data: '2026-12-20', valorCentavos: '100' })));
  });

  test('o id tem de ser o da data', async () => {
    await assertFails(gravar('ana', `${A}/caixa-2026-12-17`, ancora()));
    await assertFails(gravar('ana', `${A}/a1`, ancora()));
    await assertFails(gravar('ana', `${A}/corrente-2026-12-16`, ancora()));
    await assertFails(updateDoc(doc(db('ana'), `${A}/caixa-2026-12-16`), { data: '2026-12-17' }));
  });

  test('a data vem como AAAA-MM-DD', async () => {
    for (const data of ['2026-13-01', '2026-12-32', '16/12/2026', '2026-12-1']) {
      await assertFails(gravar('ana', `${A}/caixa-${data.replace(/\//g, '-')}`, ancora({ data })));
    }
  });

  test('a âncora sem campo obrigatório ou com campo a mais é negada', async () => {
    for (const campo of ['data', 'valorCentavos']) {
      const dados = ancora();
      delete dados[campo];
      await assertFails(gravar('ana', `${A}/caixa-2026-12-16`, dados));
    }
    await assertFails(gravar('ana', `${A}/caixa-2026-12-16`, ancora({ conta: 'corrente' })));
  });

  test('o membro grava a âncora de cada conta, de qualquer tipo e marca, e a regrava no mesmo dia', async () => {
    for (const conta of ['corrente', 'caixinha', 'paralela', 'reserva']) {
      await assertSucceeds(gravar('ana', `${A}/conta-${conta}-2026-12-16`, ancora({ conta })));
    }
    await assertSucceeds(gravar('bia', `${A}/conta-corrente-2026-12-16`, ancora({ conta: 'corrente', valorCentavos: -300 })));
    await assertSucceeds(updateDoc(doc(db('ana'), `${A}/conta-corrente-2026-12-16`), { valorCentavos: 0 }));
  });

  test('a âncora de conta é negada com conta que não existe ou id que não bate', async () => {
    await assertFails(gravar('ana', `${A}/conta-nao-existe-2026-12-16`, ancora({ conta: 'nao-existe' })));
    await assertFails(gravar('ana', `${A}/conta-a b-2026-12-16`, ancora({ conta: 'a b' })));
    await assertFails(gravar('ana', `${A}/conta-123-2026-12-16`, ancora({ conta: 123 })));
    await assertFails(gravar('ana', `${A}/conta-caixinha-2026-12-16`, ancora({ conta: 'corrente' })));
    await assertFails(gravar('ana', `${A}/conta-corrente-2026-12-17`, ancora({ conta: 'corrente' })));
    await assertFails(gravar('ana', `${A}/corrente-2026-12-16`, ancora({ conta: 'corrente' })));
    await assertFails(gravar('ana', `${A}/conta-corrente-2026-12-16`, ancora()));
    // A conta é da casa: a da outra casa não serve.
    await assertFails(gravar('caio', 'households/casa2/anchors/conta-corrente-2026-12-16', ancora({ conta: 'corrente' })));
  });

  test('a conferência grava as âncoras das contas e a do caixa todo num lote só', async () => {
    const ana = db('ana');
    const lote = writeBatch(ana);
    for (const conta of ['corrente', 'caixinha']) {
      lote.set(doc(ana, `${A}/conta-${conta}-2026-12-17`), ancora({ conta, data: '2026-12-17' }));
    }
    lote.set(doc(ana, `${A}/caixa-2026-12-17`), ancora({ data: '2026-12-17', valorCentavos: 0 }));
    await assertSucceeds(lote.commit());

    // Uma âncora recusada derruba o lote inteiro.
    const ruim = writeBatch(ana);
    ruim.set(doc(ana, `${A}/conta-corrente-2026-12-18`), ancora({ conta: 'corrente', data: '2026-12-18' }));
    ruim.set(doc(ana, `${A}/conta-nao-existe-2026-12-18`), ancora({ conta: 'nao-existe', data: '2026-12-18' }));
    await assertFails(ruim.commit());
    const snap = await getDoc(doc(ana, `${A}/conta-corrente-2026-12-18`));
    assert.equal(snap.exists(), false);
  });

  test('ninguém apaga a âncora', async () => {
    await assertFails(deleteDoc(doc(db('ana'), `${A}/caixa-2026-12-16`)));
  });

  test('quem não é membro e o anônimo não leem nem gravam', async () => {
    await assertFails(getDoc(doc(db('caio'), `${A}/caixa-2026-12-16`)));
    await assertFails(getDocs(collection(db('caio'), A)));
    await assertFails(gravar('caio', `${A}/caixa-2026-12-17`, ancora({ data: '2026-12-17' })));
    await assertFails(getDoc(doc(db(), `${A}/caixa-2026-12-16`)));
    await assertFails(gravar(undefined, `${A}/caixa-2026-12-17`, ancora({ data: '2026-12-17' })));
  });

  test('a âncora numa casa que não existe é negada', async () => {
    await assertFails(gravar('ana', 'households/naoexiste/anchors/caixa-2026-12-16', ancora()));
  });
});

describe('resto', () => {
  test('o membro não lê nem grava coleção da casa sem regra', async () => {
    await assertFails(getDoc(doc(db('ana'), `${CASA}/invoices/f0`)));
    await assertFails(setDoc(doc(db('ana'), `${CASA}/invoices/f1`), { descricao: 'y' }));
  });

  test('nada fora de households é acessível', async () => {
    await assertFails(getDoc(doc(db('ana'), 'outros/x')));
    await assertFails(setDoc(doc(db('ana'), 'outros/y'), { campo: 2 }));
  });
});
