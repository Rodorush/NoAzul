import { collection, disableNetwork, enableNetwork, type Firestore, getDocsFromServer, limit, query, where } from 'firebase/firestore';
import { codigoDoErro, registrarFalha } from '../registro.ts';
import { comPrazo, FalhaDeRede } from './rede.ts';

const PRAZO_MS = 10_000;

/**
 * Id da casa de [uid], ou `null` se ele não está em nenhuma. A consulta por `memberIds` é a única que o
 * `firestore.rules` libera. Ela vai sempre ao servidor: sem rede, o cache vazio diria "sem casa".
 *
 * @throws FalhaDeRede quando o servidor não respondeu.
 */
export async function casaDe(db: Firestore, uid: string): Promise<string | null> {
  const consulta = query(collection(db, 'households'), where('memberIds', 'array-contains', uid), limit(1));
  try {
    const achadas = await comPrazo(getDocsFromServer(consulta), PRAZO_MS);
    return achadas.docs[0]?.id ?? null;
  } catch (e) {
    const codigo = codigoDoErro(e);
    if (codigo === 'unavailable' || codigo === 'deadline-exceeded') throw new FalhaDeRede(e);
    throw e;
  }
}

/**
 * Troca a conexão com o Firestore por uma nova. A que trava sem cair, como na troca do Wi-Fi pelo 4G, seria
 * usada de novo pela próxima leitura. As duas chamadas entram na fila do Firestore, antes dessa leitura.
 */
export function refazerConexao(db: Firestore): void {
  Promise.all([disableNetwork(db), enableNetwork(db)]).catch((e: unknown) => registrarFalha('refazerConexao', e));
}
