import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { classificar } from './classificar.js';
import { lancar } from './lancar.js';
import type { Cartao, Conta } from './tipos.js';

/** Dois avisos iguais do mesmo app com até esse intervalo são o mesmo aviso repetido. */
export const JANELA_DUPLICATA_MS = 10_000;

/** A captura ignorada ou duplicada se apaga depois disso, pela política de TTL do campo `expiraEm`. */
export const VIDA_DA_IGNORADA_MS = 30 * 24 * 60 * 60 * 1000;

/** O que aconteceu com a captura, para o log, sem texto nem valor. */
export type Resultado = { status: string; motivo?: string };

function contaDe(id: string, d: FirebaseFirestore.DocumentData): Conta {
  return { id, tipo: d.tipo, banco: d.banco, fluxoDeCaixa: d.fluxoDeCaixa === true, arquivada: d.arquivada === true };
}

function cartaoDe(id: string, d: FirebaseFirestore.DocumentData): Cartao {
  const finais = typeof d.finais === 'string' ? d.finais.split(',').filter(Boolean) : [];
  return { id, banco: d.banco, finais, arquivada: d.arquivada === true };
}

/** Os campos que a captura recebe com o resultado. Cada um vale só para alguns status. */
interface CamposDoResultado {
  status: 'duplicada' | 'ignorada' | 'naoEntendida' | 'semCadastro' | 'lancada';
  motivo?: string;
  duplicadaDe?: string;
  lancamento?: string;
  expiraEm?: Timestamp;
}

/**
 * A escrita do resultado na captura. O campo que o status novo não usa sai, para a captura
 * reprocessada não ficar com o motivo, a origem da duplicata, o lançamento ou o prazo de TTL do
 * resultado anterior.
 */
function resultado(campos: CamposDoResultado) {
  return {
    motivo: FieldValue.delete(),
    duplicadaDe: FieldValue.delete(),
    lancamento: FieldValue.delete(),
    expiraEm: FieldValue.delete(),
    ...campos,
    processadaEm: FieldValue.serverTimestamp(),
  };
}

/**
 * Interpreta a captura `households/{hid}/captures/{id}` com status `nova`, numa transação, e grava o
 * resultado nela, sem os campos do resultado anterior. A captura que não está `nova` não muda.
 *
 * - O aviso igual a outro do mesmo app, com até [JANELA_DUPLICATA_MS] depois dele, vira `duplicada`.
 * - A propaganda, o aviso sem dinheiro e o do teste viram `ignorada`, com o `motivo`.
 * - O aviso reconhecido vira compra ou lançamento com o id `cap-{id}`, criado só se ainda não existe, e
 *   a captura vira `lancada`. Sem a conta ou o cartão, ela vira `semCadastro`, com o `motivo`, e vai
 *   para a caixa de entrada do app.
 * - O resto vira `naoEntendida`, também para a caixa de entrada, e o pacote sem parser, como a Carteira
 *   do Google, fica `nova`.
 */
export async function processar(db: Firestore, hid: string, id: string): Promise<Resultado | null> {
  const casa = db.collection('households').doc(hid);
  const ref = casa.collection('captures').doc(id);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('status') !== 'nova') return null;
    const postedAt: Timestamp = snap.get('postedAt');
    const captura = {
      pacote: String(snap.get('pacote')),
      titulo: snap.get('titulo') as string | undefined,
      texto: String(snap.get('texto')),
      canal: snap.get('canal') as string | undefined,
    };
    const expiraEm = Timestamp.fromMillis(postedAt.toMillis() + VIDA_DA_IGNORADA_MS);

    // A anterior vence pelo instante e, no empate, pelo id: as duas capturas chegam à mesma resposta.
    const vizinhas = await tx.get(
      casa
        .collection('captures')
        .where('postedAt', '>=', Timestamp.fromMillis(postedAt.toMillis() - JANELA_DUPLICATA_MS))
        .where('postedAt', '<=', postedAt),
    );
    const anterior = vizinhas.docs.find((d) => {
      if (d.id === id) return false;
      const mesma = d.get('pacote') === captura.pacote && d.get('texto') === captura.texto
        && (d.get('titulo') ?? '') === (captura.titulo ?? '');
      const instante = (d.get('postedAt') as Timestamp).toMillis();
      const antes = instante < postedAt.toMillis() || (instante === postedAt.toMillis() && d.id < id);
      return mesma && antes;
    });
    if (anterior) {
      tx.update(ref, resultado({ status: 'duplicada', duplicadaDe: anterior.id, expiraEm }));
      return { status: 'duplicada' };
    }

    const classificacao = classificar(captura);
    switch (classificacao.status) {
      case 'semParser':
        return { status: 'nova' };
      case 'ignorada':
        tx.update(ref, resultado({ status: 'ignorada', motivo: classificacao.motivo, expiraEm }));
        return { status: 'ignorada', motivo: classificacao.motivo };
      case 'naoEntendida':
        tx.update(ref, resultado({ status: 'naoEntendida' }));
        return { status: 'naoEntendida' };
    }

    const [contas, cartoes] = await Promise.all([
      tx.get(casa.collection('accounts')),
      tx.get(casa.collection('cards')),
    ]);
    const lancamento = lancar(
      id,
      classificacao.banco,
      classificacao.aviso,
      postedAt.toDate(),
      contas.docs.map((d) => contaDe(d.id, d.data())),
      cartoes.docs.map((d) => cartaoDe(d.id, d.data())),
    );
    if ('semCadastro' in lancamento) {
      tx.update(ref, resultado({ status: 'semCadastro', motivo: lancamento.semCadastro }));
      return { status: 'semCadastro', motivo: lancamento.semCadastro };
    }
    const destino = casa.collection(lancamento.colecao).doc(lancamento.id);
    // O reprocessamento não troca o que já foi lançado, nem a categoria posta no app.
    if (!(await tx.get(destino)).exists) tx.create(destino, lancamento.dados);
    tx.update(ref, resultado({ status: 'lancada', lancamento: `${lancamento.colecao}/${lancamento.id}` }));
    return { status: 'lancada' };
  });
}
