#!/usr/bin/env node
// Cria a casa do casal (households/{hid}) e põe membros nela. O app não cria
// casa nem convida, e o cliente não mexe em memberIds: isso fica aqui.
//
// Grava pela API REST do Firestore com a sessão da Firebase CLI desta máquina
// (`firebase login`). O token é de dono e passa por cima de firestore.rules.
// Não usa chave de conta de serviço.
//
// Uso:
//   node scripts/casa.mjs criar <uid> [<uid>]
//   node scripts/casa.mjs adicionar <hid> <uid>
//   node scripts/casa.mjs ligar <hid> <pessoaId> <uid>
//
// Recebe uid, nunca e-mail. O projeto é o `default` do .firebaserc, ou o de
// FIREBASE_PROJECT. O firebase-tools é achado pelo `firebase` do PATH, ou em
// FIREBASE_TOOLS_DIR.
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const UID = /^[A-Za-z0-9_-]{1,128}$/;

function falhar(mensagem) {
  console.error(`casa: ${mensagem}`);
  process.exit(1);
}

function projeto() {
  if (process.env.FIREBASE_PROJECT) return process.env.FIREBASE_PROJECT;
  const rc = JSON.parse(readFileSync(path.join(RAIZ, '.firebaserc'), 'utf8'));
  return rc.projects?.default ?? falhar('sem projeto default no .firebaserc');
}

/** Módulos internos do firebase-tools instalado: auth, requireAuth e apiv2. */
function firebaseTools() {
  let raiz = process.env.FIREBASE_TOOLS_DIR;
  if (!raiz) {
    let bin = '';
    try {
      // Sem a CLI, o `command -v` sai com código 1, e o execFileSync lança.
      bin = execFileSync('sh', ['-c', 'command -v firebase'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      bin = '';
    }
    if (!bin) falhar('a Firebase CLI não está no PATH: instale-a, ou aponte FIREBASE_TOOLS_DIR para o firebase-tools');
    // O executável é <raiz>/lib/bin/firebase.js.
    raiz = path.resolve(path.dirname(realpathSync(bin)), '..', '..');
  }
  const require = createRequire(path.join(raiz, 'package.json'));
  return {
    auth: require('./lib/auth'),
    requireAuth: require('./lib/requireAuth'),
    apiv2: require('./lib/apiv2'),
  };
}

/** Cliente da API REST do Firestore, autenticado pela sessão da CLI. */
async function firestore(idProjeto) {
  const { auth, requireAuth, apiv2 } = firebaseTools();
  const conta = auth.getGlobalDefaultAccount();
  if (!conta) falhar('a Firebase CLI não está logada: rode `firebase login`');
  await requireAuth.requireAuth({ user: conta.user, tokens: conta.tokens, project: idProjeto });
  const cliente = new apiv2.Client({
    urlPrefix: 'https://firestore.googleapis.com',
    apiVersion: 'v1',
    auth: true,
  });
  return { cliente, docs: `/projects/${idProjeto}/databases/(default)/documents` };
}

const lista = (uids) => ({ arrayValue: { values: uids.map((uid) => ({ stringValue: uid })) } });
const uidsDe = (doc) => (doc.fields?.memberIds?.arrayValue?.values ?? []).map((v) => v.stringValue);
const idDe = (doc) => doc.name.split('/').pop();

/** Casas de que algum dos `uids` já é membro, como [{hid, memberIds}]. */
async function casasDe({ cliente, docs }, uids) {
  const { body } = await cliente.post(`${docs}:runQuery`, {
    structuredQuery: {
      from: [{ collectionId: 'households' }],
      where: {
        fieldFilter: { field: { fieldPath: 'memberIds' }, op: 'ARRAY_CONTAINS_ANY', value: lista(uids) },
      },
    },
  });
  return body.filter((r) => r.document).map((r) => ({ hid: idDe(r.document), memberIds: uidsDe(r.document) }));
}

async function criar(fs, uids) {
  const existentes = await casasDe(fs, uids);
  if (existentes.length > 0) {
    falhar(`já há casa com algum desses membros: ${existentes.map((c) => c.hid).join(', ')}`);
  }
  const { body } = await fs.cliente.post(`${fs.docs}/households`, {
    fields: { memberIds: lista(uids), criadaEm: { timestampValue: new Date().toISOString() } },
  });
  console.log(`casa criada: ${idDe(body)}, com ${uidsDe(body).length} membro(s)`);
}

async function adicionar(fs, hid, uid) {
  const outras = (await casasDe(fs, [uid])).filter((c) => c.hid !== hid);
  if (outras.length > 0) falhar(`o uid já é membro de outra casa: ${outras.map((c) => c.hid).join(', ')}`);

  const { status, body: casa } = await fs.cliente.get(`${fs.docs}/households/${hid}`, {
    resolveOnHTTPError: true,
  });
  if (status === 404) falhar(`a casa ${hid} não existe`);
  if (status >= 400) falhar(`a leitura da casa falhou (HTTP ${status})`);
  const membros = uidsDe(casa);
  if (membros.includes(uid)) {
    console.log(`o uid já é membro da casa ${hid}, com ${membros.length} membro(s)`);
    return;
  }
  // currentDocument.exists impede que um hid errado crie uma casa nova.
  const { body } = await fs.cliente.patch(
    `${fs.docs}/households/${hid}`,
    { fields: { memberIds: lista([...membros, uid]) } },
    { queryParams: { 'updateMask.fieldPaths': 'memberIds', 'currentDocument.exists': 'true' } },
  );
  console.log(`membro adicionado: casa ${hid}, com ${uidsDe(body).length} membro(s)`);
}

/**
 * Liga a pessoa da casa ao uid de quem já é membro dela. O cliente não grava o
 * uid da pessoa (firestore.rules): é por ele que o app sabe qual pessoa é quem
 * está logado. Um uid liga a uma pessoa só, e a pessoa ligada não muda de uid.
 */
async function ligar(fs, hid, pessoaId, uid) {
  const { status, body: casa } = await fs.cliente.get(`${fs.docs}/households/${hid}`, {
    resolveOnHTTPError: true,
  });
  if (status === 404) falhar(`a casa ${hid} não existe`);
  if (status >= 400) falhar(`a leitura da casa falhou (HTTP ${status})`);
  if (!uidsDe(casa).includes(uid)) falhar(`o uid não é membro da casa ${hid}: rode antes o adicionar`);

  const caminho = `${fs.docs}/households/${hid}/people/${pessoaId}`;
  const lida = await fs.cliente.get(caminho, { resolveOnHTTPError: true });
  if (lida.status === 404) falhar(`a pessoa ${pessoaId} não existe na casa ${hid}`);
  if (lida.status >= 400) falhar(`a leitura da pessoa falhou (HTTP ${lida.status})`);
  const atual = lida.body.fields?.uid?.stringValue;
  if (atual === uid) {
    console.log(`a pessoa ${pessoaId} já está ligada a esse uid`);
    return;
  }
  if (atual) falhar(`a pessoa ${pessoaId} já está ligada a outro uid`);

  const { body } = await fs.cliente.post(`${fs.docs}/households/${hid}:runQuery`, {
    structuredQuery: {
      from: [{ collectionId: 'people' }],
      where: { fieldFilter: { field: { fieldPath: 'uid' }, op: 'EQUAL', value: { stringValue: uid } } },
    },
  });
  const outras = body.filter((r) => r.document).map((r) => idDe(r.document));
  if (outras.length > 0) falhar(`o uid já está ligado à pessoa ${outras.join(', ')}`);

  await fs.cliente.patch(
    caminho,
    { fields: { uid: { stringValue: uid } } },
    { queryParams: { 'updateMask.fieldPaths': 'uid', 'currentDocument.exists': 'true' } },
  );
  console.log(`pessoa ${pessoaId} ligada ao uid, na casa ${hid}`);
}

async function main() {
  const [comando, ...args] = process.argv.slice(2);
  if (comando === 'criar') {
    const uids = [...new Set(args)];
    if (uids.length < 1 || uids.length > 2 || !uids.every((u) => UID.test(u))) {
      falhar('uso: criar <uid> [<uid>]');
    }
    await criar(await firestore(projeto()), uids);
  } else if (comando === 'adicionar') {
    const [hid, uid] = args;
    if (args.length !== 2 || !UID.test(hid) || !UID.test(uid)) falhar('uso: adicionar <hid> <uid>');
    await adicionar(await firestore(projeto()), hid, uid);
  } else if (comando === 'ligar') {
    const [hid, pessoaId, uid] = args;
    if (args.length !== 3 || ![hid, pessoaId, uid].every((v) => UID.test(v))) {
      falhar('uso: ligar <hid> <pessoaId> <uid>');
    }
    await ligar(await firestore(projeto()), hid, pessoaId, uid);
  } else {
    falhar('uso: criar <uid> [<uid>] | adicionar <hid> <uid> | ligar <hid> <pessoaId> <uid>');
  }
}

main().catch((e) => falhar(e.message));
