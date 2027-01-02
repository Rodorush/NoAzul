import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { previstaDoAviso, previstoDoAviso, type CompraPrevista, type Previsto } from './baixa.js';
import { classificar } from './classificar.js';
import { compraDoEstorno, type Compra } from './estorno.js';
import { cartaoDo, diaDe, lancar, type SemCadastro } from './lancar.js';
import type { Cartao, Conta, Pessoa } from './tipos.js';
import { JANELA_PIX_MS, destinoDoPix, lancarSaque, lancarTransferencia } from './transferencia.js';
import { CARTEIRA_ANTES_NO_MESMO_BANCO_MS, CARTEIRA_DEPOIS_MS, carteiraSemPar, parDaCarteira, repeticaoDe, repostaDaCarteira, type Vizinha } from './vizinhas.js';

/** A captura ignorada ou duplicada se apaga depois disso, pela política de TTL do campo `expiraEm`. */
export const VIDA_DA_IGNORADA_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Quanto a leitura das vizinhas alcança para cada lado da captura. Não basta a janela do par: também entra
 * a captura já pareada com o aviso vizinho, para o par ser de um para um, na Carteira e no Pix. A mais
 * distante, no Pix entre contas da casa, é o aviso do banco da Carteira que está na janela do aviso do outro banco.
 */
const ALCANCE_DAS_VIZINHAS_MS = CARTEIRA_DEPOIS_MS + CARTEIRA_ANTES_NO_MESMO_BANCO_MS + JANELA_PIX_MS;

/**
 * O que aconteceu com a captura, para o log, sem texto nem valor. O `carteira` é o id da captura da
 * Carteira do Google que o aviso do banco absorveu, o `par`, o do aviso do outro banco sobre o mesmo Pix, e o
 * `previsto`, o do lançamento previsto que o aviso pagou ou o da compra prevista que ele confirmou.
 */
export type Resultado = { status: string; motivo?: string; carteira?: string; par?: string; previsto?: string };

function contaDe(id: string, d: FirebaseFirestore.DocumentData): Conta {
  return {
    id, tipo: d.tipo, titular: d.titular, banco: d.banco, fluxoDeCaixa: d.fluxoDeCaixa === true, arquivada: d.arquivada === true,
    mae: d.mae, recebeCashback: d.recebeCashback === true,
  };
}

function pessoaDe(id: string, d: FirebaseFirestore.DocumentData): Pessoa {
  return { id, nome: d.nome, nomeCompleto: d.nomeCompleto };
}

function cartaoDe(id: string, d: FirebaseFirestore.DocumentData): Cartao {
  const finais = typeof d.finais === 'string' ? d.finais.split(',').filter(Boolean) : [];
  return { id, banco: d.banco, finais, arquivada: d.arquivada === true };
}

function compraDe(d: FirebaseFirestore.QueryDocumentSnapshot): Compra {
  return {
    id: d.id,
    data: String(d.get('data')),
    descricao: String(d.get('descricao')),
    valorCentavos: Number(d.get('valorCentavos')),
    estornadaEm: d.get('estornadaEm') as string | undefined,
    prevista: d.get('prevista') === true,
  };
}

function compraPrevistaDe(d: FirebaseFirestore.QueryDocumentSnapshot): CompraPrevista {
  return {
    id: d.id,
    data: String(d.get('data')),
    parcelas: Number(d.get('parcelas')),
    final: d.get('final') as string | undefined,
    categoria: d.get('categoria') as string | undefined,
    foraDaMedia: d.get('foraDaMedia') === true,
  };
}

function previstoDe(d: FirebaseFirestore.QueryDocumentSnapshot): Previsto {
  return {
    id: d.id,
    data: String(d.get('data')),
    natureza: String(d.get('natureza')),
    origem: String(d.get('origem')),
    conta: d.get('conta') as string | undefined,
  };
}

function vizinhaDe(d: FirebaseFirestore.QueryDocumentSnapshot): Vizinha {
  return {
    id: d.id,
    pacote: String(d.get('pacote')),
    titulo: d.get('titulo') as string | undefined,
    texto: String(d.get('texto')),
    canal: d.get('canal') as string | undefined,
    postedAtMs: (d.get('postedAt') as Timestamp).toMillis(),
    status: String(d.get('status')),
    duplicadaDe: d.get('duplicadaDe') as string | undefined,
    lancamento: d.get('lancamento') as string | undefined,
  };
}

/** O fim do prazo de TTL da captura ignorada ou duplicada postada em [postedAtMs]. */
function expiraEmDe(postedAtMs: number): Timestamp {
  return Timestamp.fromMillis(postedAtMs + VIDA_DA_IGNORADA_MS);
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
 * Põe a captura ainda `nova` na caixa de entrada, sem ler o aviso. É a saída da que a leitura não
 * consegue processar (`lerComPrazo`). Ela fica `semCadastro`, com o motivo `falhaNaLeitura`: o app deixa
 * lê-la de novo, e o aviso do outro banco sobre o mesmo Pix ainda a acha. A que já tinha virado
 * lançamento volta a `lancada`, com ele, e a que já tem resultado não muda.
 */
export async function deixarNaCaixaDeEntrada(db: Firestore, hid: string, id: string): Promise<Resultado | null> {
  const ref = db.collection('households').doc(hid).collection('captures').doc(id);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('status') !== 'nova') return null;
    const lancamento = snap.get('lancamento') as string | undefined;
    if (lancamento) {
      tx.update(ref, resultado({ status: 'lancada', lancamento }));
      return { status: 'lancada' };
    }
    tx.update(ref, resultado({ status: 'semCadastro', motivo: 'falhaNaLeitura' }));
    return { status: 'semCadastro', motivo: 'falhaNaLeitura' };
  });
}

/**
 * Interpreta a captura `households/{hid}/captures/{id}` com status `nova`, numa transação, e grava o
 * resultado nela, sem os campos do resultado anterior. A captura que não está `nova` não muda.
 *
 * - O aviso igual a outro do mesmo app, com até 10 s depois dele, vira `duplicada` (`repeticaoDe`).
 * - O aviso da Carteira do Google vira `duplicada` do aviso do banco da mesma operação (`parDaCarteira`) ou do
 *   aviso dela que ele reposta (`repostaDaCarteira`). Sem nenhum dos dois, vira `naoEntendida`, para a caixa de entrada.
 * - A propaganda, o aviso sem dinheiro e o do teste viram `ignorada`, com o `motivo`.
 * - O aviso reconhecido vira compra ou lançamento com o id `cap-{id}`, criado só se ainda não existe, e
 *   a captura vira `lancada`. Sem a conta ou o cartão, ela vira `semCadastro`, com o `motivo`, e vai
 *   para a caixa de entrada do app.
 * - O débito, o Pix e a TED de valor igual ao de um previsto da mesma conta, até 10 dias antes ou depois, não lançam:
 *   eles pagam o previsto (`previstoDoAviso`), que fica realizado no dia do aviso, e a captura vira `lancada`,
 *   apontando para ele.
 * - A compra no crédito de valor igual ao de uma prevista do mesmo cartão e final, até 3 dias antes ou depois, toma o lugar
 *   dela (`previstaDoAviso`): a prevista sai, e a do aviso entra com a categoria e a marca da média dela.
 * - O Pix entre contas da casa vira uma transferência só (`destinoDoPix`). O aviso do outro banco sobre
 *   o mesmo Pix, se já chegou e não foi lançado, vira `duplicada` deste na mesma transação, e este vira
 *   `duplicada` dele se ele já foi.
 * - O saque vira uma transferência para a conta Dinheiro (`lancarSaque`).
 * - O estorno não lança: ele grava o dia dele em `estornadaEm` na compra de mesmo valor e mesma loja do
 *   cartão (`compraDoEstorno`), e a captura vira `lancada`, apontando para ela. Sem a compra, ela vira
 *   `semCadastro`.
 * - A captura que já apontava para a compra que marcou ou para o previsto que pagou volta a `lancada`, sem marcar nem
 *   pagar outra vez: o que o casal desfez no app não volta.
 * - O resto vira `naoEntendida`, também para a caixa de entrada.
 * - O aviso do banco lançado, `semCadastro` ou `naoEntendida` absorve a captura da Carteira que chegou
 *   antes dele e ficou sem par ou como reposta de outra (`carteiraSemPar`): ela vira `duplicada` dele, na mesma
 *   transação. O Pix entre contas da casa que absorve o aviso do outro banco absorve também a Carteira dele.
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
    const instante = postedAt.toMillis();
    const expiraEm = expiraEmDe(instante);

    const vizinhas = (await tx.get(
      casa
        .collection('captures')
        .where('postedAt', '>=', Timestamp.fromMillis(instante - ALCANCE_DAS_VIZINHAS_MS))
        .where('postedAt', '<=', Timestamp.fromMillis(instante + ALCANCE_DAS_VIZINHAS_MS)),
    )).docs.map(vizinhaDe);
    const esta: Vizinha = { id, ...captura, postedAtMs: instante, status: 'nova' };

    const anterior = repeticaoDe(esta, vizinhas);
    if (anterior) {
      tx.update(ref, resultado({ status: 'duplicada', duplicadaDe: anterior.id, expiraEm }));
      return { status: 'duplicada' };
    }

    /** Marca como duplicada do [aviso] a captura da Carteira que chegou antes dele, se há (`carteiraSemPar`). Vai depois das leituras. */
    const absorverCarteira = (aviso: Vizinha = esta): { carteira?: string } => {
      const carteira = carteiraSemPar(aviso, vizinhas);
      if (!carteira) return {};
      tx.update(
        casa.collection('captures').doc(carteira.id),
        resultado({ status: 'duplicada', duplicadaDe: aviso.id, expiraEm: expiraEmDe(carteira.postedAtMs) }),
      );
      return { carteira: carteira.id };
    };

    const classificacao = classificar(captura);
    switch (classificacao.status) {
      case 'carteira': {
        // A reposta vem de mais longe que as vizinhas. Só uma igualdade: basta o índice automático do campo.
        const par = parDaCarteira(esta, vizinhas) ?? repostaDaCarteira(
          esta,
          (await tx.get(casa.collection('captures').where('texto', '==', captura.texto))).docs.map(vizinhaDe),
        );
        if (par) {
          tx.update(ref, resultado({ status: 'duplicada', duplicadaDe: par.id, expiraEm }));
          return { status: 'duplicada' };
        }
        tx.update(ref, resultado({ status: 'naoEntendida' }));
        return { status: 'naoEntendida' };
      }
      case 'ignorada':
        tx.update(ref, resultado({ status: 'ignorada', motivo: classificacao.motivo, expiraEm }));
        return { status: 'ignorada', motivo: classificacao.motivo };
      case 'naoEntendida':
        tx.update(ref, resultado({ status: 'naoEntendida' }));
        return { status: 'naoEntendida', ...absorverCarteira() };
    }

    const [contas, cartoes, pessoas] = await Promise.all([
      tx.get(casa.collection('accounts')).then((s) => s.docs.map((d) => contaDe(d.id, d.data()))),
      tx.get(casa.collection('cards')).then((s) => s.docs.map((d) => cartaoDe(d.id, d.data()))),
      tx.get(casa.collection('people')).then((s) => s.docs.map((d) => pessoaDe(d.id, d.data()))),
    ]);
    const { banco, aviso } = classificacao;
    const semCadastro = (motivo: SemCadastro): Resultado => {
      tx.update(ref, resultado({ status: 'semCadastro', motivo }));
      return { status: 'semCadastro', motivo, ...absorverCarteira() };
    };
    // O documento que é da própria captura se recria adiante. O outro já existia: é a compra do estorno ou o previsto pago.
    const anteriorDela = snap.get('lancamento') as string | undefined;
    if (anteriorDela && !anteriorDela.endsWith(`/cap-${id}`)) {
      tx.update(ref, resultado({ status: 'lancada', lancamento: anteriorDela }));
      return { status: 'lancada' };
    }
    if (aviso.tipo === 'estorno') {
      const cartao = cartaoDo(banco, undefined, cartoes);
      if (typeof cartao === 'string') return semCadastro(cartao);
      const dia = diaDe(postedAt.toDate());
      const compras = casa.collection('purchases');
      const doValor = await tx.get(compras.where('cartao', '==', cartao.id).where('valorCentavos', '==', -aviso.valorCentavos));
      const compra = compraDoEstorno(doValor.docs.map(compraDe), aviso.estabelecimento, aviso.valorCentavos, dia);
      if (!compra) return semCadastro('semCompra');
      tx.update(compras.doc(compra.id), { estornadaEm: dia });
      tx.update(ref, resultado({ status: 'lancada', lancamento: `purchases/${compra.id}` }));
      return { status: 'lancada' };
    }
    let pix = destinoDoPix(esta, banco, aviso, vizinhas, pessoas, contas);
    if (pix?.tipo === 'jaLancada') {
      // O par lançado como receita ou despesa, de antes de a pessoa ter o nome completo, só conta o lado
      // dele: este lança o seu. O que o casal apagou não volta. O par pode ter pago um previsto, em vez de lançar.
      const doPar = await tx.get(db.doc(`${casa.path}/${pix.par.lancamento ?? `transactions/cap-${pix.par.id}`}`));
      if (!doPar.exists || doPar.get('natureza') === 'transferencia') {
        tx.update(ref, resultado({ status: 'duplicada', duplicadaDe: pix.par.id, expiraEm }));
        return { status: 'duplicada', par: pix.par.id, ...absorverCarteira() };
      }
      pix = null;
    }
    const lancamento = pix?.tipo === 'ambigua'
      ? { semCadastro: 'contraContaAmbigua' as const }
      : pix
        ? lancarTransferencia(id, pix.de, pix.para, aviso.valorCentavos, postedAt.toDate(), pessoas)
        : aviso.tipo === 'saque'
          ? lancarSaque(id, banco, aviso.valorCentavos, postedAt.toDate(), contas)
          : lancar(id, banco, aviso, postedAt.toDate(), contas, cartoes);
    if ('semCadastro' in lancamento) return semCadastro(lancamento.semCadastro);
    const destino = casa.collection(lancamento.colecao).doc(lancamento.id);
    /** A compra prevista que este aviso confirma, e que sai com isso. */
    let prevista: CompraPrevista | null = null;
    // O reprocessamento não troca o que já foi lançado, nem a categoria posta no app.
    if (!(await tx.get(destino)).exists) {
      const { conta, natureza, valorCentavos, data, cartao, final } = lancamento.dados;
      if (lancamento.colecao === 'purchases') {
        // As mesmas duas igualdades do estorno: bastam os índices automáticos dos campos.
        const compras = casa.collection('purchases');
        const doValor = await tx.get(compras.where('cartao', '==', cartao).where('valorCentavos', '==', valorCentavos));
        const previstas = doValor.docs.filter((d) => d.get('prevista') === true).map(compraPrevistaDe);
        prevista = previstaDoAviso(previstas, final as string | undefined, String(data));
        if (prevista) tx.delete(compras.doc(prevista.id));
      }
      if (natureza === 'receita' || natureza === 'despesa') {
        // Duas igualdades, sem ordem: bastam os índices automáticos dos campos.
        const doValor = await tx.get(
          casa.collection('transactions').where('status', '==', 'previsto').where('valorCentavos', '==', valorCentavos),
        );
        const previsto = previstoDoAviso(doValor.docs.map(previstoDe), String(conta), natureza, String(data));
        if (previsto) {
          tx.update(casa.collection('transactions').doc(previsto.id), {
            status: 'realizado', data, valorConfirmado: FieldValue.delete(),
          });
          tx.update(ref, resultado({ status: 'lancada', lancamento: `transactions/${previsto.id}` }));
          return { status: 'lancada', previsto: previsto.id, ...absorverCarteira() };
        }
      }
      tx.create(destino, {
        ...lancamento.dados,
        ...(prevista?.categoria && { categoria: prevista.categoria }),
        ...(prevista?.foraDaMedia && { foraDaMedia: true }),
      });
    }
    tx.update(ref, resultado({ status: 'lancada', lancamento: `${lancamento.colecao}/${lancamento.id}` }));
    const par = pix?.tipo === 'transferencia' ? pix.par : undefined;
    if (par) {
      tx.update(
        casa.collection('captures').doc(par.id),
        resultado({ status: 'duplicada', duplicadaDe: id, expiraEm: expiraEmDe(par.postedAtMs) }),
      );
    }
    // O par não é lido de novo: se ele é o Pix enviado, é aqui que a Carteira dele sai da caixa.
    return {
      status: 'lancada', ...(prevista && { previsto: prevista.id }),
      ...(par && { par: par.id, ...absorverCarteira(par) }), ...absorverCarteira(),
    };
  });
}
