import { type FirebaseOptions, initializeApp, setLogLevel } from 'firebase/app';
import { type Auth, connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  type Firestore,
  initializeFirestore,
  memoryLocalCache,
} from 'firebase/firestore';
import { FalhaDeRede } from './sessao/rede.ts';

export type Firebase = { auth: Auth; db: Firestore };

/**
 * Liga o Firebase com a configuração que o Hosting entrega em `/__/firebase/init.json`: a do projeto na
 * página publicada, e a do projeto de mentira no emulador. O mesmo build serve aos dois, porque o projeto
 * que começa com `demo-` só existe nos emuladores.
 *
 * O cache do Firestore fica só na memória: nenhum dado da casa é gravado no navegador. O login fica.
 *
 * @throws FalhaDeRede quando a configuração não chegou.
 */
export async function ligarFirebase(): Promise<Firebase> {
  // O Firebase escreve no console com endereço e detalhe da consulta. A página registra só o código do erro.
  setLogLevel('silent');
  const configuracao = await lerConfiguracao();
  const app = initializeApp(configuracao);
  const auth = getAuth(app);
  auth.languageCode = 'pt-BR';
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  if (configuracao.projectId?.startsWith('demo-')) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return { auth, db };
}

async function lerConfiguracao(): Promise<FirebaseOptions> {
  let resposta: Response;
  try {
    resposta = await fetch('/__/firebase/init.json');
  } catch (e) {
    throw new FalhaDeRede(e);
  }
  if (!resposta.ok) throw new Error(`init.json respondeu ${resposta.status}`);
  return (await resposta.json()) as FirebaseOptions;
}
