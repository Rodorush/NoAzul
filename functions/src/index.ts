import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { lerComPrazo } from './tentativa.js';

initializeApp();

/**
 * Interpreta a captura nova que o app grava, a que o casal manda ler de novo na caixa de entrada ou a
 * que o `scripts/capturas.mjs reprocessar` volta a `nova`. A escrita da própria Function muda o status
 * e não reprocessa. Fica na região do Firestore.
 *
 * Com `retry`, a leitura que falha se repete até dar certo ou até o prazo do `lerComPrazo`. Sem ele, o
 * Firebase descarta o evento na primeira falha. Repetir é seguro: a captura já lida não está `nova`, e
 * o lançamento tem o id dela.
 */
export const interpretarCaptura = onDocumentWritten(
  { document: 'households/{hid}/captures/{id}', region: 'southamerica-east1', retry: true },
  async (event) => {
    const depois = event.data?.after;
    if (!depois?.exists || depois.get('status') !== 'nova') return;
    const { hid, id } = event.params;
    const resultado = await lerComPrazo(getFirestore(), hid, id, Date.parse(event.time), (erro, ultima) => {
      // Só o tipo e o código do erro: a mensagem pode trazer dado da captura.
      const { name, code } = erro as { name?: string; code?: unknown };
      logger.error('leitura da captura falhou', { id, ultima, erro: name, codigo: code });
    });
    // Só o id e o resultado: a captura carrega texto e valor de notificação.
    if (resultado) logger.info('captura interpretada', { id, ...resultado });
  },
);
