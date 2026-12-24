import type { Firestore } from 'firebase-admin/firestore';
import { deixarNaCaixaDeEntrada, processar, type Resultado } from './processar.js';

/** Por quanto tempo a leitura que falha se repete, contado da gravação da captura. */
export const PRAZO_DAS_TENTATIVAS_MS = 60 * 60 * 1000;

/**
 * Quanto uma leitura pode levar antes de contar como falha. Fica abaixo dos 60 s da Function, que
 * mataria a leitura travada sem deixá-la chegar à caixa de entrada.
 */
export const LIMITE_DA_LEITURA_MS = 30 * 1000;

/**
 * Lê a captura e, se a leitura falha ou trava, lança um erro para o gatilho repetir a chamada. Passado
 * o [PRAZO_DAS_TENTATIVAS_MS], a captura vai para a caixa de entrada (`deixarNaCaixaDeEntrada`): sem
 * isso, ela ficaria `nova` para sempre, fora do fluxo de caixa e sem ninguém saber.
 *
 * O erro lançado não leva a mensagem do original, que pode trazer dado da captura e iria para o log.
 *
 * @param gravadaEmMs o instante da gravação que chamou a Function. É o mesmo em toda repetição.
 * @param aoFalhar recebe o erro de cada falha e diz se foi a última, para o log.
 * @param opcoes só mudam no teste.
 */
export async function lerComPrazo(
  db: Firestore,
  hid: string,
  id: string,
  gravadaEmMs: number,
  aoFalhar: (erro: unknown, ultima: boolean) => void,
  { agoraMs = Date.now(), limiteMs = LIMITE_DA_LEITURA_MS, ler = processar, desistir = deixarNaCaixaDeEntrada } = {},
): Promise<Resultado | null> {
  try {
    return await comLimite(ler(db, hid, id), limiteMs);
  } catch (erro) {
    const ultima = agoraMs - gravadaEmMs >= PRAZO_DAS_TENTATIVAS_MS;
    aoFalhar(erro, ultima);
    if (!ultima) throw new Error('A leitura da captura falhou.');
    return desistir(db, hid, id);
  }
}

/** O resultado da [leitura], ou o erro `LeituraTravada` se ela passa de [limiteMs]. */
async function comLimite<T>(leitura: Promise<T>, limiteMs: number): Promise<T> {
  let relogio: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(Object.assign(new Error(), { name: 'LeituraTravada' })), limiteMs);
  });
  try {
    return await Promise.race([leitura, limite]);
  } finally {
    clearTimeout(relogio);
  }
}
