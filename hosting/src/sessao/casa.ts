import {
  collection,
  type Firestore,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  type Unsubscribe,
  where,
} from 'firebase/firestore';
import { codigoDoErro } from '../registro.ts';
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

/** O que a tela mostra de uma conta da casa. */
export type Conta = { id: string; nome: string };

/** Ordem dos nomes na tela, sem diferença de caixa. É a do app. */
const ordem = new Intl.Collator('pt-BR', { sensitivity: 'accent' });

/**
 * Observa as contas ativas da casa, em ordem de nome.
 *
 * @param aoMudar recebe `null` enquanto o servidor não respondeu: uma lista vazia do cache não é resposta.
 */
export function observarContas(
  db: Firestore,
  hid: string,
  aoMudar: (contas: Conta[] | null) => void,
  aoFalhar: (erro: unknown) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db, 'households', hid, 'accounts'),
    { includeMetadataChanges: true },
    (lidas) => {
      if (lidas.empty && lidas.metadata.fromCache) return aoMudar(null);
      const contas = lidas.docs
        .filter((d) => typeof d.get('nome') === 'string' && d.get('arquivada') !== true)
        .map((d) => ({ id: d.id, nome: d.get('nome') as string }));
      aoMudar(contas.sort((a, b) => ordem.compare(a.nome, b.nome)));
    },
    aoFalhar,
  );
}
