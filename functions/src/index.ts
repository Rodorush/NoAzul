import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { processar } from './processar.js';

initializeApp();

/**
 * Interpreta a captura nova que o app grava, a que o casal manda ler de novo na caixa de entrada ou a
 * que o `scripts/capturas.mjs reprocessar` volta a `nova`. A escrita da própria Function muda o status
 * e não reprocessa. Fica na região do Firestore.
 */
export const interpretarCaptura = onDocumentWritten(
  { document: 'households/{hid}/captures/{id}', region: 'southamerica-east1' },
  async (event) => {
    const depois = event.data?.after;
    if (!depois?.exists || depois.get('status') !== 'nova') return;
    const { hid, id } = event.params;
    const resultado = await processar(getFirestore(), hid, id);
    // Só o id e o resultado: a captura carrega texto e valor de notificação.
    if (resultado) logger.info('captura interpretada', { id, ...resultado });
  },
);
