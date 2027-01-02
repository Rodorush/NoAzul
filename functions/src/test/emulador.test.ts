// A Function no emulador, com o Firestore do emulador: rodar com `npm run test:emulador`, que sobe os
// dois com o projeto demo-noazul. Pulado fora do emulador. Os dados são sintéticos.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { VIDA_DA_IGNORADA_MS } from '../processar.js';

const NO_EMULADOR = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const NUBANK = 'com.nu.production';
const INSTANTE = Date.UTC(2026, 11, 16, 12, 0, 0);

let app: App;
let db: Firestore;
let casa: FirebaseFirestore.DocumentReference;

function captura(extra: Record<string, unknown> = {}) {
  return {
    pacote: NUBANK,
    titulo: 'Compra no crédito aprovada',
    texto: 'Compra de R$ 12,34 APROVADA em LOJA EXEMPLO para o cartão com final 1234.',
    canal: 'NUBANK_NOTIFICATION_CHANNEL_TRANSACTION_UPDATES',
    postedAt: Timestamp.fromMillis(INSTANTE),
    userId: 'ana',
    status: 'nova',
    ...extra,
  };
}

/** O aviso da Carteira do Google com o [valor], postado em [instante]. */
function carteira(valor: string, instante: number, extra: Record<string, unknown> = {}) {
  return captura({
    pacote: 'com.google.android.apps.walletnfcrel',
    titulo: 'LOJA EXEMPLO',
    texto: `R$\u00a0${valor} com Banco Exemplo Mastercard ••1234`,
    canal: 'tapandpay.transactions.low',
    postedAt: Timestamp.fromMillis(instante),
    ...extra,
  });
}

/** Grava a captura e espera a Function tirá-la de `nova`. */
async function interpretada(id: string, dados: Record<string, unknown>): Promise<FirebaseFirestore.DocumentData> {
  const ref = casa.collection('captures').doc(id);
  await ref.set(dados);
  return esperar(ref);
}

async function esperar(ref: FirebaseFirestore.DocumentReference): Promise<FirebaseFirestore.DocumentData> {
  // A primeira chamada carrega a Function, o que leva quase 30 s com o código no /mnt/c do WSL.
  for (let i = 0; i < 600; i++) {
    const d = (await ref.get()).data();
    if (d && d.status !== 'nova') return d;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`a captura ${ref.id} continuou nova`);
}

describe('interpretarCaptura no emulador', { skip: !NO_EMULADOR && 'fora do emulador' }, () => {
  before(async () => {
    app = initializeApp({ projectId: 'demo-noazul' }, 'emulador');
    db = getFirestore(app);
    casa = db.collection('households').doc('casa1');
    await casa.set({ memberIds: ['ana'] });
    await casa.collection('accounts').doc('nu').set({ nome: 'Nubank', tipo: 'caixa', titular: 'p', arquivada: false, fluxoDeCaixa: true, banco: 'nubank' });
    await casa.collection('cards').doc('nu-gold').set({
      nome: 'Nubank', titular: 'p', contaDebito: 'nu', diaFechamento: 3, diaVencimento: 10, arquivada: false, banco: 'nubank', finais: '1234,5678',
    });
  });

  after(async () => {
    if (app) await deleteApp(app);
  });

  test('a compra no crédito vira compra na fatura do cartão', async () => {
    const d = await interpretada('compra1', captura());
    assert.equal(d.status, 'lancada');
    assert.equal(d.lancamento, 'purchases/cap-compra1');
    const compra = (await casa.collection('purchases').doc('cap-compra1').get()).data();
    assert.deepEqual(compra, {
      cartao: 'nu-gold', final: '1234', data: '2026-12-16', descricao: 'LOJA EXEMPLO', valorCentavos: -1234, parcelas: 1, origem: 'captura', captura: 'compra1',
    });
  });

  test('a transferência recebida vira receita realizada na conta', async () => {
    const d = await interpretada('pix1', captura({
      titulo: 'Transferência recebida',
      texto: 'Você recebeu uma transferência de R$ 50,00 de FULANA EXEMPLO 12345678901.',
      canal: 'NUBANK_NOTIFICATION_CHANNEL_TRANSFER_IN_STATUS',
      postedAt: Timestamp.fromMillis(INSTANTE + 60_000),
    }));
    assert.equal(d.status, 'lancada');
    const lancamento = (await casa.collection('transactions').doc('cap-pix1').get()).data();
    assert.equal(lancamento?.descricao, 'Transferência de FULANA EXEMPLO');
    assert.equal(lancamento?.valorCentavos, 5000);
    assert.equal(lancamento?.natureza, 'receita');
    assert.equal(lancamento?.conta, 'nu');
  });

  test('a propaganda vira ignorada, com o prazo para se apagar', async () => {
    const d = await interpretada('promo1', captura({ canal: 'NUBANK_NOTIFICATION_CHANNEL_PROMOTIONS', postedAt: Timestamp.fromMillis(INSTANTE + 120_000) }));
    assert.equal(d.status, 'ignorada');
    assert.equal(d.motivo, 'propaganda');
    assert.equal((d.expiraEm as Timestamp).toMillis(), INSTANTE + 120_000 + VIDA_DA_IGNORADA_MS);
  });

  test('o mesmo aviso em até 10 s é duplicado, e em 25 s é outra compra', async () => {
    const base = INSTANTE + 600_000;
    const texto = 'Compra de R$ 9,99 APROVADA em CAFE EXEMPLO para o cartão com final 5678.';
    assert.equal((await interpretada('rep1', captura({ texto, postedAt: Timestamp.fromMillis(base) }))).status, 'lancada');
    const repetida = await interpretada('rep2', captura({ texto, postedAt: Timestamp.fromMillis(base + 5_000) }));
    assert.equal(repetida.status, 'duplicada');
    assert.equal(repetida.duplicadaDe, 'rep1');
    assert.ok(repetida.expiraEm);
    assert.equal((await interpretada('rep3', captura({ texto, postedAt: Timestamp.fromMillis(base + 30_000) }))).status, 'lancada');
    assert.ok((await casa.collection('purchases').doc('cap-rep3').get()).exists);
    assert.ok(!(await casa.collection('purchases').doc('cap-rep2').get()).exists);
  });

  test('sem o cartão, fica semCadastro, e o reprocessamento lança depois do cadastro', async () => {
    const dados = captura({
      pacote: 'br.com.intermedium',
      titulo: 'Compra no crédito',
      texto: 'Olá, Fulano. Você acaba de comprar R$ 21,45 em Exemplo EXEMPLO * PENDING. A compra foi no crédito nacional, com o cartão final 4321.',
      canal: 'fcm_fallback_notification_channel',
      postedAt: Timestamp.fromMillis(INSTANTE + 900_000),
    });
    const d = await interpretada('inter1', dados);
    assert.equal(d.status, 'semCadastro');
    assert.equal(d.motivo, 'semCartao');

    await casa.collection('cards').doc('inter').set({
      nome: 'Inter', titular: 'p', contaDebito: 'nu', diaFechamento: 3, diaVencimento: 10, arquivada: false, banco: 'inter', finais: '4321',
    });
    const ref = casa.collection('captures').doc('inter1');
    await ref.update({ status: 'nova', reprocessarEm: Timestamp.now() });
    const depois = await esperar(ref);
    assert.equal(depois.status, 'lancada');
    assert.equal(depois.motivo, undefined);
    assert.equal((await casa.collection('purchases').doc('cap-inter1').get()).data()?.cartao, 'inter');
  });

  test('a duplicada reprocessada sem a original vira lançada e perde o prazo de TTL', async () => {
    const base = INSTANTE + 1_200_000;
    const texto = 'Compra de R$ 4,20 APROVADA em BANCA EXEMPLO para o cartão com final 1234.';
    await interpretada('orig1', captura({ texto, postedAt: Timestamp.fromMillis(base) }));
    const ref = casa.collection('captures').doc('rep9');
    const repetida = await interpretada('rep9', captura({ texto, postedAt: Timestamp.fromMillis(base + 3_000) }));
    assert.equal(repetida.status, 'duplicada');
    assert.ok(repetida.expiraEm);

    await casa.collection('captures').doc('orig1').delete();
    await ref.update({ status: 'nova', reprocessarEm: Timestamp.now() });
    const depois = await esperar(ref);
    assert.equal(depois.status, 'lancada');
    assert.equal(depois.lancamento, 'purchases/cap-rep9');
    assert.equal(depois.expiraEm, undefined);
    assert.equal(depois.duplicadaDe, undefined);
  });

  test('a Carteira depois do aviso do banco vira duplicada dele, sem lançar', async () => {
    const base = INSTANTE + 3_600_000;
    const texto = 'Compra de R$ 7,77 APROVADA em LOJA EXEMPLO para o cartão com final 1234.';
    assert.equal((await interpretada('cw-banco1', captura({ texto, postedAt: Timestamp.fromMillis(base) }))).status, 'lancada');
    const w = await interpretada('cw-carteira1', carteira('7,77', base + 3_000));
    assert.equal(w.status, 'duplicada');
    assert.equal(w.duplicadaDe, 'cw-banco1');
    assert.equal((w.expiraEm as Timestamp).toMillis(), base + 3_000 + VIDA_DA_IGNORADA_MS);
    assert.ok(!(await casa.collection('purchases').doc('cap-cw-carteira1').get()).exists);
  });

  test('a Carteira atrasada, 16 min depois do aviso do banco, também vira duplicada dele', async () => {
    const base = INSTANTE + 86_400_000;
    const texto = 'Compra de R$ 6,66 APROVADA em LOJA EXEMPLO para o cartão com final 1234.';
    assert.equal((await interpretada('ca-banco', captura({ texto, postedAt: Timestamp.fromMillis(base) }))).status, 'lancada');
    const w = await interpretada('ca-carteira', carteira('6,66', base + 16 * 60_000));
    assert.equal(w.status, 'duplicada');
    assert.equal(w.duplicadaDe, 'ca-banco');
    assert.ok(!(await casa.collection('purchases').doc('cap-ca-carteira').get()).exists);
  });

  test('a Carteira sem par fica na caixa, e o aviso do banco que chega depois a absorve', async () => {
    const base = INSTANTE + 4_200_000;
    assert.equal((await interpretada('cw-carteira2', carteira('8,88', base))).status, 'naoEntendida');
    const texto = 'Compra de R$ 8,88 APROVADA em LOJA EXEMPLO para o cartão com final 1234.';
    const banco = await interpretada('cw-banco2', captura({ texto, postedAt: Timestamp.fromMillis(base + 5_000) }));
    assert.equal(banco.status, 'lancada');
    assert.ok((await casa.collection('purchases').doc('cap-cw-banco2').get()).exists);
    // Na mesma transação do aviso do banco: quando ele sai de nova, a Carteira já mudou.
    const w = (await casa.collection('captures').doc('cw-carteira2').get()).data();
    assert.equal(w?.status, 'duplicada');
    assert.equal(w?.duplicadaDe, 'cw-banco2');
    assert.equal((w?.expiraEm as Timestamp).toMillis(), base + VIDA_DA_IGNORADA_MS);
  });

  test('o Pix da Carteira acha o Pix enviado do banco, mesmo semCadastro', async () => {
    const base = INSTANTE + 4_800_000;
    const pix = await interpretada('cw-banco3', captura({
      pacote: 'com.bradesco', titulo: 'Pix enviado', texto: 'Você enviou um Pix de R$ 47,00 pra Fulana Exemplo', canal: 'pix', postedAt: Timestamp.fromMillis(base),
    }));
    assert.equal(pix.status, 'semCadastro');
    const w = await interpretada('cw-carteira3', carteira('47,00', base + 6_000, {
      titulo: 'Seu Pix de R$\u00a047,00 foi concluído', texto: 'Você pagou Fulana Exemplo', canal: 'wallet.updates',
    }));
    assert.equal(w.status, 'duplicada');
    assert.equal(w.duplicadaDe, 'cw-banco3');
  });

  test('o aviso não entendido de um banco sem parser também absorve a Carteira', async () => {
    const base = INSTANTE + 5_400_000;
    assert.equal((await interpretada('cw-carteira4', carteira('5,55', base))).status, 'naoEntendida');
    const itau = await interpretada('cw-banco4', captura({
      pacote: 'com.itau', titulo: 'Compra aprovada', texto: 'Compra de R$ 5,55 em LOJA EXEMPLO', canal: 'geral', postedAt: Timestamp.fromMillis(base + 2_000),
    }));
    assert.equal(itau.status, 'naoEntendida');
    const w = (await casa.collection('captures').doc('cw-carteira4').get()).data();
    assert.equal(w?.status, 'duplicada');
    assert.equal(w?.duplicadaDe, 'cw-banco4');
  });

  describe('Pix entre contas da casa', () => {
    const DE = 'BETO DE TAL';
    const nubankRecebe = (instante: number, valor: string, de = DE) => captura({
      titulo: 'Transferência recebida', texto: `Você recebeu uma transferência de R$ ${valor} de ${de}.`,
      canal: 'NUBANK_NOTIFICATION_CHANNEL_TRANSFER_IN_STATUS', postedAt: Timestamp.fromMillis(instante),
    });
    const bradesco = (instante: number, titulo: string, texto: string) => captura({
      pacote: 'com.bradesco', titulo, texto, canal: 'relationship_inbox', postedAt: Timestamp.fromMillis(instante),
    });
    const bradescoEnvia = (instante: number, valor: string) =>
      bradesco(instante, 'Pix enviado', `Você enviou um Pix de R$ ${valor} pra Ana Conceicao Exemplo`);
    const capturaDe = async (id: string) => (await casa.collection('captures').doc(id).get()).data();
    const lancamentoDe = async (id: string) => (await casa.collection('transactions').doc(`cap-${id}`).get()).data();

    before(async () => {
      const conta = { tipo: 'caixa', titular: 'beto', arquivada: false, fluxoDeCaixa: true };
      await Promise.all([
        casa.collection('people').doc('p').set({ nome: 'Ana', nomeCompleto: 'Ana Conceição Exemplo', arquivada: false }),
        casa.collection('people').doc('beto').set({ nome: 'Beto', nomeCompleto: 'Beto de Tal', arquivada: false }),
        casa.collection('accounts').doc('brad').set({ ...conta, nome: 'Bradesco', banco: 'bradesco' }),
        casa.collection('accounts').doc('mp').set({ ...conta, nome: 'Mercado Pago', banco: 'mercadopago' }),
      ]);
    });

    test('com o aviso de um banco só, vira a transferência da única conta da outra pessoa', async () => {
      const base = INSTANTE + 7_200_000;
      const d = await interpretada('px-um', bradesco(base, 'Pix recebido', 'Você recebeu um Pix de R$ 61,00 de Ana Conceicao Exemplo'));
      assert.equal(d.lancamento, 'transactions/cap-px-um');
      assert.deepEqual(await lancamentoDe('px-um'), {
        data: '2026-12-16', descricao: 'Transferência de Ana para Beto', valorCentavos: -6100, status: 'realizado',
        natureza: 'transferencia', origem: 'captura', conta: 'nu', contraConta: 'brad', captura: 'px-um',
      });
    });

    test('o segundo banco a avisar vira duplicado do primeiro, sem lançar', async () => {
      const base = INSTANTE + 9_000_000;
      assert.equal((await interpretada('px-a1', bradescoEnvia(base, '62,00'))).status, 'lancada');
      const d = await interpretada('px-a2', nubankRecebe(base + 1_000, '62,00'));
      assert.equal(d.status, 'duplicada');
      assert.equal(d.duplicadaDe, 'px-a1');
      assert.equal(await lancamentoDe('px-a2'), undefined);
      const t = await lancamentoDe('px-a1');
      assert.equal(t?.conta, 'brad');
      assert.equal(t?.contraConta, 'nu');
    });

    test('o aviso ambíguo espera na caixa, e o do outro banco lança e o tira de lá', async () => {
      const base = INSTANTE + 10_800_000;
      const antes = await interpretada('px-b1', nubankRecebe(base, '69,00'));
      assert.equal(antes.status, 'semCadastro');
      assert.equal(antes.motivo, 'contraContaAmbigua');
      assert.equal((await interpretada('px-b2', bradescoEnvia(base + 2_000, '69,00'))).status, 'lancada');
      const depois = await capturaDe('px-b1');
      assert.equal(depois?.status, 'duplicada');
      assert.equal(depois?.duplicadaDe, 'px-b2');
      assert.equal(depois?.motivo, undefined);
      assert.equal((depois?.expiraEm as Timestamp).toMillis(), base + VIDA_DA_IGNORADA_MS);
    });

    test('os dois avisos gravados juntos, e dois Pix iguais seguidos, dão uma transferência por Pix', async () => {
      const base = INSTANTE + 12_600_000;
      const avisos: Record<string, Record<string, unknown>> = {
        'px-c1': bradescoEnvia(base, '64,00'),
        'px-c2': nubankRecebe(base + 1_000, '64,00'),
        'px-c3': bradescoEnvia(base + 25_000, '64,00'),
        'px-c4': nubankRecebe(base + 26_000, '64,00'),
      };
      const lote = db.batch();
      for (const [id, dados] of Object.entries(avisos)) lote.set(casa.collection('captures').doc(id), dados);
      await lote.commit();
      const lidas = await Promise.all(Object.keys(avisos).map((id) => esperar(casa.collection('captures').doc(id))));
      assert.deepEqual(lidas.map((d) => d.status).sort(), ['duplicada', 'duplicada', 'lancada', 'lancada']);
      const lancamentos = (await Promise.all(Object.keys(avisos).map(lancamentoDe))).filter((t) => t);
      assert.equal(lancamentos.length, 2);
      for (const t of lancamentos) {
        assert.equal(t?.natureza, 'transferencia');
        assert.equal(t?.conta, 'brad');
        assert.equal(t?.contraConta, 'nu');
        assert.equal(t?.valorCentavos, -6400);
      }
    });

    test('a Carteira do Google continua achando o Pix enviado que virou transferência', async () => {
      const base = INSTANTE + 14_400_000;
      assert.equal((await interpretada('px-d1', bradescoEnvia(base, '65,00'))).status, 'lancada');
      const w = await interpretada('px-d2', carteira('65,00', base + 6_000, {
        titulo: 'Seu Pix de R$\u00a065,00 foi concluído', texto: 'Você pagou Ana Conceicao Exemplo', canal: 'wallet.updates',
      }));
      assert.equal(w.status, 'duplicada');
      assert.equal(w.duplicadaDe, 'px-d1');
    });

    test('a entrada lida primeiro tira da caixa a Carteira do Pix enviado, e a que chega depois também acha o par', async () => {
      const base = INSTANTE + 30_600_000;
      const captures = casa.collection('captures');
      const pixDaCarteira = (instante: number, valor: string, extra = {}) => carteira(valor, instante, {
        titulo: `Seu Pix de R$\u00a0${valor} foi concluído`, texto: 'Você pagou Ana Conceicao Exemplo', canal: 'wallet.updates', ...extra,
      });
      // A saída espera sem lançar, e a entrada a absorve: a Function não lê a saída de novo.
      await captures.doc('px-g2').set({ ...bradescoEnvia(base, '67,00'), status: 'semCadastro' });
      await captures.doc('px-gw').set(pixDaCarteira(base - 2_000, '67,00', { status: 'naoEntendida' }));
      const entrada = await interpretada('px-g1', nubankRecebe(base + 1_000, '67,00'));
      assert.equal(entrada.status, 'lancada');
      assert.equal((await capturaDe('px-g2'))?.duplicadaDe, 'px-g1');
      const w = await capturaDe('px-gw');
      assert.equal(w?.status, 'duplicada');
      assert.equal(w?.duplicadaDe, 'px-g2');

      const outra = base + 7_200_000;
      await captures.doc('px-h2').set({ ...bradescoEnvia(outra, '68,00'), status: 'semCadastro' });
      assert.equal((await interpretada('px-h1', nubankRecebe(outra + 1_000, '68,00'))).status, 'lancada');
      const depois = await interpretada('px-hw', pixDaCarteira(outra + 6_000, '68,00'));
      assert.equal(depois.status, 'duplicada');
      assert.equal(depois.duplicadaDe, 'px-h2');
    });

    test('o par lançado antes como despesa não engole o outro lado, que segue receita', async () => {
      const base = INSTANTE + 16_200_000;
      await casa.collection('transactions').doc('cap-px-e1').set({
        data: '2026-12-16', descricao: 'Pix para Ana', valorCentavos: -6600, status: 'realizado', natureza: 'despesa',
        origem: 'captura', conta: 'brad', captura: 'px-e1',
      });
      await casa.collection('captures').doc('px-e1').set({ ...bradescoEnvia(base, '66,00'), status: 'lancada', lancamento: 'transactions/cap-px-e1' });
      assert.equal((await interpretada('px-e2', nubankRecebe(base + 1_000, '66,00'))).status, 'lancada');
      assert.equal((await lancamentoDe('px-e2'))?.natureza, 'receita');
    });

    test('nem o par que pagou um previsto de despesa', async () => {
      const base = INSTANTE + 34_200_000;
      await casa.collection('transactions').doc('mesada').set({
        data: '2026-12-16', descricao: 'Mesada', valorCentavos: -6900, status: 'realizado', natureza: 'despesa', origem: 'manual', conta: 'brad',
      });
      await casa.collection('captures').doc('px-f1').set({ ...bradescoEnvia(base, '69,00'), status: 'lancada', lancamento: 'transactions/mesada' });
      assert.equal((await interpretada('px-f2', nubankRecebe(base + 1_000, '69,00'))).status, 'lancada');
      assert.equal((await lancamentoDe('px-f2'))?.natureza, 'receita');
    });
  });

  describe('estorno do Mercado Pago', () => {
    const mercadoPago = (instante: number, titulo: string, texto: string) => captura({
      pacote: 'com.mercadopago.wallet', titulo, texto, canal: '100', postedAt: Timestamp.fromMillis(instante),
    });
    const compra = (instante: number, valor: string) =>
      mercadoPago(instante, `Você pagou R$ ${valor} a LOJA EXEMPLO`, 'O valor vai entrar na próxima fatura do seu Cartão Mercado Pago.');
    const estorno = (instante: number, valor: string) =>
      mercadoPago(instante, `LOJA EXEMPLO te devolveu R$ ${valor}`, 'Para mais detalhes, acesse aqui.');
    const compraDe = async (id: string) => (await casa.collection('purchases').doc(id).get()).data();
    const lerDeNovo = async (id: string) => {
      const ref = casa.collection('captures').doc(id);
      await ref.update({ status: 'nova', reprocessarEm: Timestamp.now() });
      return esperar(ref);
    };

    test('sem o cartão do banco, espera na caixa', async () => {
      const d = await interpretada('es-sem', estorno(INSTANTE + 18_000_000, '70,00'));
      assert.equal(d.status, 'semCadastro');
      assert.equal(d.motivo, 'semCartao');
      await casa.collection('cards').doc('mp').set({
        nome: 'Mercado Pago', titular: 'p', contaDebito: 'nu', diaFechamento: 3, diaVencimento: 10, arquivada: false, banco: 'mercadopago',
      });
    });

    test('marca a compra de mesma loja e valor, sem lançar outra, e o reprocessamento não a remarca', async () => {
      const base = INSTANTE + 19_800_000;
      assert.equal((await interpretada('es-a1', compra(base, '71,00'))).status, 'lancada');
      const d = await interpretada('es-a2', estorno(base + 60_000, '71,00'));
      assert.equal(d.status, 'lancada');
      assert.equal(d.lancamento, 'purchases/cap-es-a1');
      assert.deepEqual(await compraDe('cap-es-a1'), {
        cartao: 'mp', data: '2026-12-16', descricao: 'LOJA EXEMPLO', valorCentavos: -7100, parcelas: 1, origem: 'captura', captura: 'es-a1',
        estornadaEm: '2026-12-16',
      });
      assert.equal(await compraDe('cap-es-a2'), undefined);

      // O casal desmarcou no app.
      await casa.collection('purchases').doc('cap-es-a1').update({ estornadaEm: FieldValue.delete() });
      const depois = await lerDeNovo('es-a2');
      assert.equal(depois.status, 'lancada');
      assert.equal(depois.lancamento, 'purchases/cap-es-a1');
      assert.equal((await compraDe('cap-es-a1'))?.estornadaEm, undefined);
    });

    test('sem a compra, espera na caixa, e lido de novo marca a que o casal lançou à mão', async () => {
      const antes = await interpretada('es-b1', estorno(INSTANTE + 21_600_000, '72,00'));
      assert.equal(antes.status, 'semCadastro');
      assert.equal(antes.motivo, 'semCompra');
      await casa.collection('purchases').doc('manual1').set({
        cartao: 'mp', data: '2026-12-15', descricao: 'Loja exemplo', valorCentavos: -7200, parcelas: 3, origem: 'manual',
      });
      const depois = await lerDeNovo('es-b1');
      assert.equal(depois.status, 'lancada');
      assert.equal(depois.lancamento, 'purchases/manual1');
      assert.equal(depois.motivo, undefined);
      assert.equal((await compraDe('manual1'))?.estornadaEm, '2026-12-16');
    });

    test('dois estornos iguais gravados juntos marcam duas compras', async () => {
      const base = INSTANTE + 23_400_000;
      assert.equal((await interpretada('es-c1', compra(base, '73,00'))).status, 'lancada');
      assert.equal((await interpretada('es-c2', compra(base + 60_000, '73,00'))).status, 'lancada');
      const lote = db.batch();
      lote.set(casa.collection('captures').doc('es-c3'), estorno(base + 120_000, '73,00'));
      lote.set(casa.collection('captures').doc('es-c4'), estorno(base + 180_000, '73,00'));
      await lote.commit();
      const lidas = await Promise.all(['es-c3', 'es-c4'].map((id) => esperar(casa.collection('captures').doc(id))));
      assert.deepEqual(lidas.map((d) => d.lancamento).sort(), ['purchases/cap-es-c1', 'purchases/cap-es-c2']);
      assert.equal((await compraDe('cap-es-c1'))?.estornadaEm, '2026-12-16');
      assert.equal((await compraDe('cap-es-c2'))?.estornadaEm, '2026-12-16');
    });
  });

  test('o saque sem a conta Dinheiro espera na caixa e, lido de novo com ela, vira transferência', async () => {
    const ref = casa.collection('captures').doc('sq');
    const d = await interpretada('sq', captura({
      pacote: 'com.bradesco', titulo: 'BRADESCO', texto: 'Você fez um saque com o cartão de débito final 9876 de R$ 80,00 no caixa eletrônico 1234567.',
      canal: 'relationship_inbox', postedAt: Timestamp.fromMillis(INSTANTE + 27_000_000),
    }));
    assert.equal(d.status, 'semCadastro');
    assert.equal(d.motivo, 'semContaDinheiro');
    await casa.collection('accounts').doc('dinheiro').set({ nome: 'Dinheiro', tipo: 'caixa', titular: 'beto', arquivada: false, fluxoDeCaixa: true });
    await ref.update({ status: 'nova', reprocessarEm: Timestamp.now() });
    const lida = await esperar(ref);
    assert.equal(lida.status, 'lancada');
    assert.equal(lida.motivo, undefined);
    assert.deepEqual((await casa.collection('transactions').doc('cap-sq').get()).data(), {
      data: '2026-12-16', descricao: 'Saque', valorCentavos: -8000, status: 'realizado',
      natureza: 'transferencia', origem: 'captura', conta: 'brad', contraConta: 'dinheiro', captura: 'sq',
    });
  });

  test('o cashback cai na conta corrente e, com a subconta marcada para ele, nela', async () => {
    const contas = casa.collection('accounts');
    const cashback = (id: string, instante: number) => interpretada(id, captura({
      pacote: 'com.mercadopago.wallet', titulo: 'Você ganhou R$ 0,47 de cashback', texto: 'Continue usando seu Cartão de Crédito Mercado Pago para ganhar mais.',
      canal: '100', postedAt: Timestamp.fromMillis(instante),
    }));
    const contaDe = async (id: string) => (await casa.collection('transactions').doc(`cap-${id}`).get()).get('conta');
    assert.equal((await cashback('cb1', INSTANTE + 28_000_000)).status, 'lancada');
    assert.equal(await contaDe('cb1'), 'mp');
    await contas.doc('cb').set({
      nome: 'Cashback', tipo: 'investimento', titular: 'beto', arquivada: false, fluxoDeCaixa: false, mae: 'mp', recebeCashback: true,
    });
    assert.equal((await cashback('cb2', INSTANTE + 29_000_000)).status, 'lancada');
    assert.equal(await contaDe('cb2'), 'cb');
  });

  describe('com um previsto do mesmo valor na conta', () => {
    const previsto = (id: string, extra: Record<string, unknown> = {}) => casa.collection('transactions').doc(id).set({
      data: '2026-12-20', descricao: 'Aluguel', valorCentavos: -150000, status: 'previsto', natureza: 'despesa', origem: 'manual',
      conta: 'nu', categoria: 'moradia', recorrencia: 'aluguel', valorConfirmado: true, ...extra,
    });
    const doLancamento = async (id: string) => (await casa.collection('transactions').doc(id).get()).data();
    const debito = (valor: string, instante: number) => captura({
      titulo: 'Compra no débito aprovada',
      texto: `Compra de R$ ${valor} em ImobiliariaExemplo`,
      postedAt: Timestamp.fromMillis(instante),
    });

    test('o aviso paga o previsto no dia dele, sem lançar outro, e a releitura não muda nada', async () => {
      await previsto('aluguel-2026-12');
      await previsto('aluguel-2027-01', { data: '2027-01-20' });
      const d = await interpretada('alug', debito('1.500,00', INSTANTE + 40_000_000));
      assert.equal(d.status, 'lancada');
      assert.equal(d.lancamento, 'transactions/aluguel-2026-12');
      const pago = {
        data: '2026-12-16', descricao: 'Aluguel', valorCentavos: -150000, status: 'realizado', natureza: 'despesa', origem: 'manual',
        conta: 'nu', categoria: 'moradia', recorrencia: 'aluguel',
      };
      assert.deepEqual(await doLancamento('aluguel-2026-12'), pago);
      assert.equal((await doLancamento('aluguel-2027-01'))?.status, 'previsto');
      assert.equal(await doLancamento('cap-alug'), undefined);

      const ref = casa.collection('captures').doc('alug');
      // O casal desfez a baixa: a releitura não paga de novo.
      await previsto('aluguel-2026-12');
      await ref.update({ status: 'nova', reprocessarEm: Timestamp.now() });
      const relida = await esperar(ref);
      assert.equal(relida.status, 'lancada');
      assert.equal(relida.lancamento, 'transactions/aluguel-2026-12');
      assert.equal((await doLancamento('aluguel-2026-12'))?.status, 'previsto');
      assert.equal(await doLancamento('cap-alug'), undefined);
    });

    test('dois previstos à mesma distância ou o previsto longe deixam o aviso lançar', async () => {
      await previsto('gemeo-1', { valorCentavos: -7700, data: '2026-12-16' });
      await previsto('gemeo-2', { valorCentavos: -7700, data: '2026-12-16' });
      await previsto('longe', { valorCentavos: -8800, data: '2026-12-27' });
      const gemeo = await interpretada('gem', debito('77,00', INSTANTE + 40_100_000));
      assert.equal(gemeo.lancamento, 'transactions/cap-gem');
      assert.equal((await doLancamento('gemeo-1'))?.status, 'previsto');
      assert.equal((await doLancamento('gemeo-2'))?.status, 'previsto');
      const longe = await interpretada('lon', debito('88,00', INSTANTE + 40_200_000));
      assert.equal(longe.lancamento, 'transactions/cap-lon');
      assert.equal((await doLancamento('longe'))?.status, 'previsto');
    });

    test('o aviso que paga o previsto tira da caixa a Carteira que chegou antes dele', async () => {
      const instante = INSTANTE + 41_000_000;
      await previsto('escola', { valorCentavos: -33300, data: '2026-12-15' });
      assert.equal((await interpretada('esc-w', carteira('333,00', instante - 30_000))).status, 'naoEntendida');
      assert.equal((await interpretada('esc', debito('333,00', instante))).lancamento, 'transactions/escola');
      const daCarteira = (await casa.collection('captures').doc('esc-w').get()).data();
      assert.equal(daCarteira?.status, 'duplicada');
      assert.equal(daCarteira?.duplicadaDe, 'esc');
    });
  });

  describe('com uma compra prevista do mesmo valor no cartão', () => {
    const prevista = (id: string, extra: Record<string, unknown> = {}) => casa.collection('purchases').doc(id).set({
      cartao: 'nu-gold', final: '1234', data: '2026-12-18', descricao: 'Anuidade', valorCentavos: -44400, parcelas: 1, origem: 'manual',
      prevista: true, ...extra,
    });
    const daCompra = async (id: string) => (await casa.collection('purchases').doc(id).get()).data();
    const credito = (valor: string, instante: number) => captura({
      texto: `Compra de R$ ${valor} APROVADA em LOJA EXEMPLO para o cartão com final 1234.`, postedAt: Timestamp.fromMillis(instante),
    });

    test('a do aviso toma o lugar dela, com a categoria e a marca da média, e a releitura não muda nada', async () => {
      await prevista('anuidade', { categoria: 'moradia', foraDaMedia: true });
      await prevista('anuidade-seguinte', { data: '2027-01-18' });
      const d = await interpretada('anu', credito('444,00', INSTANTE + 50_000_000));
      assert.equal(d.status, 'lancada');
      assert.equal(d.lancamento, 'purchases/cap-anu');
      const confirmada = {
        cartao: 'nu-gold', final: '1234', data: '2026-12-16', descricao: 'LOJA EXEMPLO', valorCentavos: -44400, parcelas: 1, origem: 'captura',
        captura: 'anu', categoria: 'moradia', foraDaMedia: true,
      };
      assert.deepEqual(await daCompra('cap-anu'), confirmada);
      assert.equal(await daCompra('anuidade'), undefined);
      assert.equal((await daCompra('anuidade-seguinte'))?.prevista, true);

      // O casal lançou outra prevista igual: a releitura do mesmo aviso não a confirma.
      await prevista('anuidade');
      const ref = casa.collection('captures').doc('anu');
      await ref.update({ status: 'nova', reprocessarEm: Timestamp.now() });
      assert.equal((await esperar(ref)).status, 'lancada');
      assert.deepEqual(await daCompra('cap-anu'), confirmada);
      assert.equal((await daCompra('anuidade'))?.prevista, true);
    });

    test('duas à mesma distância, a longe, a de outro final e a compra já feita deixam o aviso lançar', async () => {
      const intactas = {
        'par-1': { valorCentavos: -55500, data: '2026-12-15' },
        'par-2': { valorCentavos: -55500, data: '2026-12-17' },
        'a-4-dias': { valorCentavos: -55600, data: '2026-12-20' },
        'outro-final': { valorCentavos: -55700, final: '5678' },
      };
      for (const [id, campos] of Object.entries(intactas)) await prevista(id, campos);
      await casa.collection('purchases').doc('ja-feita').set({
        cartao: 'nu-gold', final: '1234', data: '2026-12-16', descricao: 'Anuidade', valorCentavos: -55800, parcelas: 1, origem: 'manual',
      });
      const avisos = ['555,00', '556,00', '557,00', '558,00'];
      for (const [i, valor] of avisos.entries()) {
        const d = await interpretada(`sol-${i}`, credito(valor, INSTANTE + 51_000_000 + i * 60_000));
        assert.equal(d.lancamento, `purchases/cap-sol-${i}`);
        assert.ok(await daCompra(`cap-sol-${i}`));
      }
      for (const id of Object.keys(intactas)) assert.equal((await daCompra(id))?.prevista, true, id);
      assert.ok(await daCompra('ja-feita'));
    });
  });

  test('a Carteira que cita o cartão do banco espera por ele por mais de 60 s', async () => {
    const instante = INSTANTE + 42_000_000;
    const texto = 'R$\u00a045,60 com Nubank Mastercard ••1234';
    assert.equal((await interpretada('adi-w', carteira('45,60', instante - 90_000, { texto }))).status, 'naoEntendida');
    await interpretada('adi', captura({
      texto: 'Compra de R$ 45,60 APROVADA em LOJA EXEMPLO para o cartão com final 1234.', postedAt: Timestamp.fromMillis(instante),
    }));
    assert.equal((await casa.collection('captures').doc('adi-w').get()).data()?.duplicadaDe, 'adi');
  });

  test('a Carteira que reposta o aviso da compra anterior vira duplicada, com o nome da loja trocado', async () => {
    const base = INSTANTE + 45_000_000;
    const texto = 'Compra de R$ 9,87 APROVADA em LOJA EXEMPLO para o cartão com final 1234.';
    assert.equal((await interpretada('rpt-banco', captura({ texto, postedAt: Timestamp.fromMillis(base) }))).status, 'lancada');
    assert.equal((await interpretada('rpt-w1', carteira('9,87', base + 3_000))).duplicadaDe, 'rpt-banco');
    const depois = base + 42 * 60_000;
    const w = await interpretada('rpt-w2', carteira('9,87', depois, { titulo: 'Loja Exemplo Comércio Ltda' }));
    assert.equal(w.status, 'duplicada');
    assert.equal(w.duplicadaDe, 'rpt-w1');
    assert.equal((w.expiraEm as Timestamp).toMillis(), depois + VIDA_DA_IGNORADA_MS);
    // Longe da primeira, com o mesmo texto, é outra compra: sem o aviso do banco, vai para a caixa.
    assert.equal((await interpretada('rpt-w3', carteira('9,87', base + 5 * 3_600_000))).status, 'naoEntendida');
  });

  test('duas compras iguais entram as duas, mesmo com a segunda Carteira antes do aviso do banco', async () => {
    const base = INSTANTE + 90_000_000;
    const texto = 'Compra de R$ 9,65 APROVADA em LOJA EXEMPLO para o cartão com final 1234.';
    await interpretada('igu-b1', captura({ texto, postedAt: Timestamp.fromMillis(base) }));
    const noCartao = { texto: 'R$\u00a09,65 com Nubank Mastercard ••1234' };
    await interpretada('igu-w1', carteira('9,65', base + 3_000, noCartao));
    const segunda = base + 20 * 60_000;
    assert.equal((await interpretada('igu-w2', carteira('9,65', segunda, noCartao))).status, 'duplicada');
    assert.equal((await interpretada('igu-b2', captura({ texto, postedAt: Timestamp.fromMillis(segunda + 30_000) }))).status, 'lancada');
    // O aviso do banco toma para si a Carteira dele, e não fica livre para a de outra compra.
    assert.equal((await casa.collection('captures').doc('igu-w2').get()).data()?.duplicadaDe, 'igu-b2');
    for (const id of ['cap-igu-b1', 'cap-igu-b2']) assert.ok((await casa.collection('purchases').doc(id).get()).exists, id);
  });

  test('o reprocessamento não troca o que já foi lançado, nem a categoria posta', async () => {
    const compra = casa.collection('purchases').doc('cap-compra1');
    await compra.update({ categoria: 'lazer' });
    const ref = casa.collection('captures').doc('compra1');
    await ref.update({ status: 'nova', reprocessarEm: Timestamp.now() });
    assert.equal((await esperar(ref)).status, 'lancada');
    assert.equal((await compra.get()).data()?.categoria, 'lazer');
  });
});
