// Cliente da API REST do Firestore com a sessão da Firebase CLI desta máquina
// (`firebase login`). O token é de dono e passa por cima de firestore.rules.
// Não usa chave de conta de serviço.
//
// O projeto é o `default` do .firebaserc, ou o de FIREBASE_PROJECT. O
// firebase-tools é achado pelo `firebase` do PATH, ou em FIREBASE_TOOLS_DIR.
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

/** Id do projeto Firebase: o de FIREBASE_PROJECT, ou o default do .firebaserc. */
export function projeto() {
  if (process.env.FIREBASE_PROJECT) return process.env.FIREBASE_PROJECT;
  const rc = JSON.parse(readFileSync(path.join(RAIZ, '.firebaserc'), 'utf8'));
  const id = rc.projects?.default;
  if (!id) throw new Error('sem projeto default no .firebaserc');
  return id;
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
    if (!bin) throw new Error('a Firebase CLI não está no PATH: instale-a, ou aponte FIREBASE_TOOLS_DIR para o firebase-tools');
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

/**
 * Cliente da API REST do Firestore no projeto `idProjeto`, autenticado pela
 * sessão da CLI.
 *
 * @returns `{ cliente, docs }`: o cliente apiv2 do firebase-tools e o prefixo
 *   `/projects/<id>/databases/(default)/documents` dos caminhos.
 */
export async function firestore(idProjeto) {
  const { auth, requireAuth, apiv2 } = firebaseTools();
  const conta = auth.getGlobalDefaultAccount();
  if (!conta) throw new Error('a Firebase CLI não está logada: rode `firebase login`');
  await requireAuth.requireAuth({ user: conta.user, tokens: conta.tokens, project: idProjeto });
  const cliente = new apiv2.Client({
    urlPrefix: 'https://firestore.googleapis.com',
    apiVersion: 'v1',
    auth: true,
  });
  return { cliente, docs: `/projects/${idProjeto}/databases/(default)/documents` };
}

/** Id do documento, a última parte do `name` que a API devolve. */
export const idDe = (doc) => doc.name.split('/').pop();

/**
 * Objeto de texto, inteiro e booleano como os `fields` da API REST. O número
 * que não é inteiro lança: dinheiro vai em centavos.
 */
export function paraCampos(objeto) {
  const fields = {};
  for (const [chave, valor] of Object.entries(objeto)) {
    if (typeof valor === 'string') fields[chave] = { stringValue: valor };
    else if (typeof valor === 'boolean') fields[chave] = { booleanValue: valor };
    else if (Number.isSafeInteger(valor)) fields[chave] = { integerValue: String(valor) };
    else throw new Error(`campo ${chave}: tipo não suportado`);
  }
  return fields;
}

/** Os `fields` da API REST como objeto, com texto, inteiro, booleano e o resto como texto. */
export function deCampos(fields = {}) {
  const objeto = {};
  for (const [chave, v] of Object.entries(fields)) {
    if ('integerValue' in v) objeto[chave] = Number(v.integerValue);
    else if ('booleanValue' in v) objeto[chave] = v.booleanValue;
    else if ('nullValue' in v) objeto[chave] = null;
    else objeto[chave] = v.stringValue ?? v.timestampValue ?? v.doubleValue ?? JSON.stringify(v);
  }
  return objeto;
}
