// O que os testes põem nos emuladores, pela API REST e com a credencial de dono, que passa por cima das
// regras. As pessoas, as casas e as contas são inventadas.
import { readFileSync } from 'node:fs';

const AUTH = 'http://127.0.0.1:9099';
const FIRESTORE = 'http://127.0.0.1:8080';
const PROJETO = 'demo-noazul';
const DOCUMENTOS = `projects/${PROJETO}/databases/(default)/documents`;

/** Um instante do Firestore, em "AAAA-MM-DDTHH:MM:SS.ffffffZ". */
export type Instante = { instante: string };
export type Valor = string | number | boolean | string[] | Instante;

/** Regras que deixam ler e recusam toda gravação. */
export const SO_LEITURA = `rules_version = '2';
  service cloud.firestore { match /databases/{db}/documents { match /{tudo=**} { allow read: if true; } } }`;

async function chamar(metodo: string, url: string, corpo?: unknown): Promise<unknown> {
  const resposta = await fetch(url, {
    method: metodo,
    headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  if (!resposta.ok) throw new Error(`${metodo} ${url}: ${resposta.status} ${await resposta.text()}`);
  return resposta.json();
}

export async function limpar(): Promise<void> {
  await Promise.all([
    chamar('DELETE', `${AUTH}/emulator/v1/projects/${PROJETO}/accounts`),
    chamar('DELETE', `${FIRESTORE}/emulator/v1/${DOCUMENTOS}`),
  ]);
}

/** Cria a conta Google de [nome], que aparece na janela de login do emulador, e devolve o uid dela. */
export async function criarContaGoogle(nome: string): Promise<string> {
  const sub = nome.toLowerCase();
  const idToken = JSON.stringify({ sub, email: `${sub}@exemplo.com`, email_verified: true, name: nome });
  const criada = await chamar('POST', `${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=x`, {
    postBody: new URLSearchParams({ id_token: idToken, providerId: 'google.com' }).toString(),
    requestUri: 'http://localhost',
    returnSecureToken: true,
  });
  return (criada as { localId: string }).localId;
}

const paraFirestore = (valor: Valor): object => {
  if (typeof valor === 'string') return { stringValue: valor };
  if (typeof valor === 'boolean') return { booleanValue: valor };
  // Os centavos e os dias, sempre inteiros, como o app grava.
  if (typeof valor === 'number') return { integerValue: String(valor) };
  if (Array.isArray(valor)) return { arrayValue: { values: valor.map(paraFirestore) } };
  return { timestampValue: valor.instante };
};

/** Grava o documento inteiro em [caminho], como `households/casa1/accounts/c1`. */
export async function gravar(caminho: string, dados: Record<string, Valor>): Promise<void> {
  const fields = Object.fromEntries(Object.entries(dados).map(([campo, valor]) => [campo, paraFirestore(valor)]));
  await chamar('PATCH', `${FIRESTORE}/v1/${DOCUMENTOS}/${caminho}`, { fields });
}

type Fields = Record<string, { stringValue?: string; booleanValue?: boolean; integerValue?: string; timestampValue?: string }>;

/** Os documentos da coleção em [caminho], pelo id, com os campos como estão no servidor. */
export async function lerColecao(caminho: string): Promise<Record<string, Record<string, Valor>>> {
  const { documents = [] } = (await chamar('GET', `${FIRESTORE}/v1/${DOCUMENTOS}/${caminho}?pageSize=300`)) as {
    documents?: { name: string; fields: Fields }[];
  };
  // O número que não é inteiro, que o app não grava, viria em outro campo e apareceria como indefinido.
  const valor = (v: Fields[string]): Valor => {
    if (v.timestampValue !== undefined) return { instante: v.timestampValue };
    return v.stringValue ?? v.booleanValue ?? Number(v.integerValue);
  };
  return Object.fromEntries(
    documents.map(({ name, fields }) => [
      name.slice(name.lastIndexOf('/') + 1),
      Object.fromEntries(Object.entries(fields).map(([campo, v]) => [campo, valor(v)])),
    ]),
  );
}

/** Apaga o documento em [caminho]. */
export async function apagar(caminho: string): Promise<void> {
  await chamar('DELETE', `${FIRESTORE}/v1/${DOCUMENTOS}/${caminho}`);
}

/** Troca as regras do emulador pelas de [texto]. Sem ele, voltam as do repositório. */
export async function trocarRegras(texto = readFileSync('../firestore.rules', 'utf8')): Promise<void> {
  await chamar('PUT', `${FIRESTORE}/emulator/v1/projects/${PROJETO}:securityRules`, {
    rules: { files: [{ name: 'firestore.rules', content: texto }] },
  });
}
