// A leitura das capturas vizinhas: a repetição e o par da Carteira do Google com o aviso do banco.
// Fixtures sintéticas, no formato dos avisos reais: nomes, valores e finais são inventados.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  CARTEIRA_ANTES_MS, CARTEIRA_ANTES_NO_MESMO_BANCO_MS, CARTEIRA_DEPOIS_MS, CARTEIRA_REPOSTA_MS, carteiraSemPar, parDaCarteira, repeticaoDe,
  repostaDaCarteira, valorDoAviso, type Vizinha,
} from '../vizinhas.js';

const T0 = Date.UTC(2026, 11, 16, 12, 0, 0);

function carteira(id: string, segundos: number, valor = '4,20', extra: Partial<Vizinha> = {}): Vizinha {
  return {
    id,
    pacote: 'com.google.android.apps.walletnfcrel',
    titulo: 'PADARIA EXEMPLO',
    texto: `R$\u00a0${valor} com Banco Exemplo Mastercard ••1234`,
    canal: 'tapandpay.transactions.low',
    postedAtMs: T0 + segundos * 1000,
    status: 'nova',
    ...extra,
  };
}

function nubank(id: string, segundos: number, valor = '4,20', extra: Partial<Vizinha> = {}): Vizinha {
  return {
    id,
    pacote: 'com.nu.production',
    titulo: 'Compra no crédito aprovada',
    texto: `Compra de R$ ${valor} APROVADA em PADARIA EXEMPLO para o cartão com final 1234.`,
    canal: 'NUBANK_NOTIFICATION_CHANNEL_TRANSACTION_UPDATES',
    postedAtMs: T0 + segundos * 1000,
    status: 'lancada',
    ...extra,
  };
}

function mercadoPago(id: string, segundos: number, extra: Partial<Vizinha> = {}): Vizinha {
  return {
    id,
    pacote: 'com.mercadopago.wallet',
    titulo: 'Você pagou R$ 4,20 a PADARIA EXEMPLO',
    texto: 'O valor vai entrar na próxima fatura do seu Cartão Mercado Pago.',
    canal: '100',
    postedAtMs: T0 + segundos * 1000,
    status: 'lancada',
    ...extra,
  };
}

function pixDaCarteira(id: string, segundos: number, valor: string): Vizinha {
  return carteira(id, segundos, valor, { titulo: `Seu Pix de R$\u00a0${valor} foi concluído`, texto: 'Você pagou Fulana Exemplo', canal: 'wallet.updates' });
}

function pixDoBradesco(id: string, segundos: number, valor: string): Vizinha {
  return {
    id,
    pacote: 'com.bradesco',
    titulo: 'Pix enviado',
    texto: `Você enviou um Pix de R$ ${valor} pra Fulana Exemplo`,
    postedAtMs: T0 + segundos * 1000,
    status: 'lancada',
  };
}

describe('repetição', () => {
  test('o mesmo aviso em até 10 s repete o primeiro, e em 25 s é outro', () => {
    const a = carteira('a', 0);
    const b = carteira('b', 1);
    const c = carteira('c', 5);
    assert.equal(repeticaoDe(c, [c, b, a])?.id, 'a');
    assert.equal(repeticaoDe(a, [a, b, c]), null);
    const d = carteira('d', 25);
    assert.equal(repeticaoDe(d, [a, d]), null);
  });

  test('no empate do instante, a de id menor é a original', () => {
    const a = carteira('a', 0);
    const b = carteira('b', 0);
    assert.equal(repeticaoDe(b, [a, b])?.id, 'a');
    assert.equal(repeticaoDe(a, [a, b]), null);
  });
});

describe('valor do aviso do banco', () => {
  test('o reconhecido, o não entendido com valor, e nada da propaganda nem da Carteira', () => {
    assert.equal(valorDoAviso(nubank('n', 0, '12,34')), 1234);
    const itau: Vizinha = { id: 'i', pacote: 'com.itau', titulo: 'Compra aprovada', texto: 'Compra de R$ 4,20 em LOJA EXEMPLO', postedAtMs: T0, status: 'naoEntendida' };
    assert.equal(valorDoAviso(itau), 420);
    assert.equal(valorDoAviso(nubank('p', 0, '4,20', { canal: 'NUBANK_NOTIFICATION_CHANNEL_PROMOTIONS' })), null);
    assert.equal(valorDoAviso(carteira('w', 0)), null);
  });

  test('o estorno não disputa o aviso da Carteira com a compra', () => {
    const estorno: Vizinha = {
      id: 'e', pacote: 'com.mercadopago.wallet', titulo: 'PADARIA EXEMPLO te devolveu R$ 4,20', texto: 'Para mais detalhes, acesse aqui.',
      canal: '100', postedAtMs: T0 + 2_000, status: 'nova',
    };
    assert.equal(valorDoAviso(estorno), null);
    const w = carteira('w', 0);
    assert.equal(carteiraSemPar(estorno, [w, estorno]), null);
    assert.equal(parDaCarteira(w, [w, estorno, nubank('b', 30)])?.id, 'b');
  });
});

describe('só o pagamento é par da Carteira', () => {
  const doBanco = (titulo: string, texto: string): Vizinha =>
    ({ id: 'b', pacote: 'com.bradesco', titulo, texto, postedAtMs: T0, status: 'lancada' });

  test('a entrada e o saque de mesmo valor não tomam o aviso de uma compra que o banco não avisou', () => {
    const w = carteira('w', 20 * 60, '50,00');
    for (const b of [
      doBanco('Pix recebido', 'Você recebeu um Pix de R$ 50,00 de Fulana Exemplo'),
      doBanco('BRADESCO', 'Você fez um saque com o cartão de débito final 9876 de R$ 50,00 no caixa eletrônico 1234567.'),
    ]) {
      assert.equal(valorDoAviso(b), null);
      assert.equal(parDaCarteira(w, [b, w]), null);
      assert.equal(carteiraSemPar({ ...b, status: 'nova' }, [b, { ...w, status: 'naoEntendida' }]), null);
    }
  });

  test('a compra no débito e o Pix enviado são', () => {
    const debito = doBanco('BRADESCO', 'Você fez uma compra com seu cartão de débito final 9876, de R$ 50,00, em: PADARIA EXEMPLO.');
    assert.equal(parDaCarteira(carteira('w', 4, '50,00'), [debito])?.id, 'b');
    assert.equal(parDaCarteira(pixDaCarteira('w', 4, '50,00'), [pixDoBradesco('b', 0, '50,00')])?.id, 'b');
  });
});

describe('par da Carteira', () => {
  test('é o aviso do banco de mesmo valor mais próximo, antes ou depois', () => {
    const w = carteira('w', 0);
    assert.equal(parDaCarteira(w, [nubank('b1', -20), w, nubank('b2', 5)])?.id, 'b2');
    assert.equal(parDaCarteira(w, [nubank('b1', -3), w, nubank('b2', 5)])?.id, 'b1');
  });

  test('só dentro da janela, que vai mais longe para trás, e com o mesmo valor', () => {
    const w = carteira('w', 0);
    const banco = (ms: number) => ({ ...nubank('b', 0), postedAtMs: T0 + ms });
    assert.equal(parDaCarteira(w, [w, banco(CARTEIRA_ANTES_MS)])?.id, 'b');
    assert.equal(parDaCarteira(w, [w, banco(CARTEIRA_ANTES_MS + 1)]), null);
    assert.equal(parDaCarteira(w, [w, banco(-CARTEIRA_DEPOIS_MS)])?.id, 'b');
    assert.equal(parDaCarteira(w, [w, banco(-CARTEIRA_DEPOIS_MS - 1)]), null);
    assert.equal(parDaCarteira(w, [w, nubank('b', 2, '2,31')]), null);
  });

  test('a que cita o cartão do banco espera por ele mais tempo, nas duas ordens de leitura', () => {
    const banco = (ms: number) => ({ ...nubank('b', 0), postedAtMs: T0 + ms });
    const doMercadoPago = (ms: number): Vizinha => ({
      id: 'mp', pacote: 'com.mercadopago.wallet', titulo: 'Você pagou R$ 4,20 a PADARIA EXEMPLO', texto: 'O valor vai entrar na próxima fatura do seu Cartão Mercado Pago.',
      canal: '100', postedAtMs: T0 + ms, status: 'lancada',
    });
    const w = carteira('w', 0, '4,20', { texto: 'R$\u00a04,20 com Nubank Mastercard Exemplo ••1234' });
    const naCaixa = { ...w, status: 'naoEntendida' };
    const limite = CARTEIRA_ANTES_NO_MESMO_BANCO_MS;
    assert.equal(parDaCarteira(w, [w, banco(limite)])?.id, 'b');
    assert.equal(parDaCarteira(w, [w, banco(limite + 1)]), null);
    assert.equal(carteiraSemPar(banco(limite), [naCaixa, banco(limite)])?.id, 'w');
    assert.equal(carteiraSemPar(banco(limite + 1), [naCaixa, banco(limite + 1)]), null);
    // A tentativa num banco que não seguiu, e a compra paga em outro 85 s depois.
    assert.equal(parDaCarteira(w, [w, doMercadoPago(85_000)]), null);
    assert.equal(carteiraSemPar(doMercadoPago(85_000), [naCaixa, doMercadoPago(85_000)]), null);
    const noMercadoPago = { ...w, texto: 'R$\u00a04,20 com Cartão Mercado Pago ••5678' };
    assert.equal(parDaCarteira(noMercadoPago, [noMercadoPago, doMercadoPago(85_000)])?.id, 'mp');
  });

  test('a que cita o cartão de um banco não serve ao aviso de outro, nas duas ordens de leitura', () => {
    const doNubank = (id: string, segundos: number, extra: Partial<Vizinha> = {}) =>
      carteira(id, segundos, '4,20', { texto: 'R$\u00a04,20 com Nubank Mastercard Exemplo ••1234', ...extra });
    const doMercadoPago = (id: string, segundos: number, extra: Partial<Vizinha> = {}) =>
      carteira(id, segundos, '4,20', { texto: 'R$\u00a04,20 com Cartão Mercado Pago ••5678', ...extra });
    // A mesma compra, no Nubank e 20 min depois no Mercado Pago. Na segunda, a Carteira reposta antes a da primeira.
    const b1 = nubank('b1', 0);
    const w1 = doNubank('w1', 3, { status: 'duplicada', duplicadaDe: 'b1' });
    const b2 = mercadoPago('b2', 20 * 60);
    const reposta = doNubank('r', 20 * 60 + 2);
    const w2 = doMercadoPago('w2', 20 * 60 + 6);
    assert.equal(parDaCarteira(reposta, [b1, w1, b2, reposta]), null);
    assert.equal(repostaDaCarteira(reposta, [w1, reposta])?.id, 'w1');
    const repostaLida = { ...reposta, status: 'duplicada', duplicadaDe: 'w1' };
    assert.equal(parDaCarteira(w2, [b1, w1, b2, repostaLida, w2])?.id, 'b2');
    // O aviso do banco lido por último: a reposta, ainda não lida ou na caixa, não é a dele, mesmo mais perto.
    for (const status of ['nova', 'naoEntendida']) {
      const naoLido = { ...b2, status: 'nova' };
      const outra = { ...reposta, status };
      assert.equal(carteiraSemPar(naoLido, [b1, w1, naoLido, outra, { ...w2, status }])?.id, 'w2');
      assert.equal(carteiraSemPar(naoLido, [b1, w1, naoLido, outra]), null);
    }
  });

  test('a tentativa num banco que não seguiu não toma o aviso do outro, mesmo paga em menos de 60 s', () => {
    const tentativa = carteira('t', 0, '4,20', { texto: 'R$\u00a04,20 com Nubank Mastercard Exemplo ••1234' });
    const paga = mercadoPago('mp', 40);
    const w = carteira('w', 43, '4,20', { texto: 'R$\u00a04,20 com Cartão Mercado Pago ••5678' });
    assert.equal(parDaCarteira(tentativa, [tentativa, paga, w]), null);
    assert.equal(carteiraSemPar({ ...paga, status: 'nova' }, [{ ...tentativa, status: 'naoEntendida' }, paga]), null);
    assert.equal(parDaCarteira(w, [{ ...tentativa, status: 'naoEntendida' }, paga, w])?.id, 'mp');
  });

  test('o cartão do Bradesco também se reconhece na Carteira', () => {
    const debito = (ms: number): Vizinha => ({
      id: 'b', pacote: 'com.bradesco', titulo: 'BRADESCO', texto: 'Você fez uma compra com seu cartão de débito final 9876, de R$ 4,20, em: PADARIA EXEMPLO.',
      postedAtMs: T0 + ms, status: 'lancada',
    });
    const w = carteira('w', 0, '4,20', { texto: 'R$\u00a04,20 com Bradesco Elo Internacional' });
    assert.equal(parDaCarteira(w, [w, debito(CARTEIRA_ANTES_NO_MESMO_BANCO_MS)])?.id, 'b');
    assert.equal(parDaCarteira(w, [w, debito(CARTEIRA_ANTES_NO_MESMO_BANCO_MS + 1)]), null);
    assert.equal(parDaCarteira(w, [w, nubank('n', 2)]), null);
  });

  test('a que cita um cartão ainda não visto serve ao aviso de qualquer banco', () => {
    const w = carteira('w', 0, '4,20', { texto: 'R$\u00a04,20 com Inter Exemplo ••5678' });
    assert.equal(parDaCarteira(w, [w, nubank('n', 2)])?.id, 'n');
    assert.equal(parDaCarteira(w, [w, mercadoPago('mp', 2)])?.id, 'mp');
  });

  test('a atrasada, que chega 17 min depois do banco', () => {
    const w = carteira('w', 17 * 60);
    assert.equal(parDaCarteira(w, [nubank('b', 0), w])?.id, 'b');
  });

  test('duas compras de mesmo valor na janela têm cada uma o seu par, em qualquer ordem de leitura', () => {
    // As duas da Carteira atrasam e chegam juntas, depois das duas compras.
    const b1 = nubank('b1', 0);
    const b2 = nubank('b2', 10 * 60);
    const w1 = carteira('w1', 16 * 60);
    const w2 = carteira('w2', 16 * 60 + 20);
    for (const [primeira, segunda] of [[w1, w2], [w2, w1]]) {
      const par1 = parDaCarteira(primeira, [b1, b2, w1, w2]);
      const lida = { ...primeira, status: 'duplicada', duplicadaDe: par1?.id };
      const par2 = parDaCarteira(segunda, [b1, b2, lida, segunda]);
      assert.deepEqual([par1?.id, par2?.id].sort(), ['b1', 'b2']);
    }
    // Só a primeira atrasa: a segunda, em dia, já ficou com a compra dela.
    const emDia = carteira('w2', 10 * 60 + 4, '4,20', { status: 'duplicada', duplicadaDe: 'b2' });
    assert.equal(parDaCarteira(w1, [b1, b2, emDia, w1])?.id, 'b1');
  });

  test('o aviso do banco ainda não lido também serve, mas a duplicada não', () => {
    const w = carteira('w', 0);
    assert.equal(parDaCarteira(w, [w, nubank('b', 4, '4,20', { status: 'nova' })])?.id, 'b');
    assert.equal(parDaCarteira(w, [w, nubank('b', 4, '4,20', { status: 'duplicada', duplicadaDe: 'x' })]), null);
  });

  test('o aviso do banco sem parser também serve de par', () => {
    const w = carteira('w', 0);
    const itau: Vizinha = { id: 'i', pacote: 'com.itau', titulo: 'Compra aprovada', texto: 'Compra de R$ 4,20 em LOJA EXEMPLO', postedAtMs: T0 + 3000, status: 'naoEntendida' };
    assert.equal(parDaCarteira(w, [w, itau])?.id, 'i');
  });

  test('o Pix da Carteira acha o Pix enviado do banco', () => {
    const w = pixDaCarteira('w', 0, '47,00');
    assert.equal(parDaCarteira(w, [w, pixDoBradesco('b', 6, '47,00')])?.id, 'b');
  });

  test('a compra recusada não toma a Carteira da que deu certo depois, em outro banco', () => {
    const negada = nubank('n', 0, '4,20', {
      titulo: 'Compra no crédito negada', texto: 'Compra de R$ 4,20 NEGADA em PADARIA EXEMPLO para o cartão com final 1234, pois o limite disponível não é suficiente.', status: 'ignorada',
    });
    const paga: Vizinha = {
      id: 'mp', pacote: 'com.mercadopago.wallet', titulo: 'Você pagou R$ 4,20 a PADARIA EXEMPLO', texto: 'O valor vai entrar na próxima fatura do seu Cartão Mercado Pago.',
      canal: '100', postedAtMs: T0 + 90_000, status: 'lancada',
    };
    const recusada = carteira('r', 4, '4,20', { texto: 'RECUSADA: R$\u00a04,20 com Banco Exemplo Mastercard ••1234' });
    const w = carteira('w', 91);
    assert.equal(parDaCarteira(w, [negada, recusada, paga, w])?.id, 'mp');
    assert.equal(parDaCarteira(w, [negada, recusada, w]), null);
    assert.equal(parDaCarteira(recusada, [negada, recusada, paga, w]), null);
    assert.equal(carteiraSemPar(paga, [negada, { ...recusada, status: 'naoEntendida' }, paga]), null);
  });

  test('o Pix enviado que é duplicado da entrada em outro banco também serve, e a repetição do mesmo banco não', () => {
    const entrada: Vizinha = {
      id: 'e', pacote: 'com.nu.production', titulo: 'Transferência recebida', texto: 'Você recebeu uma transferência de R$ 47,00 de BETO DE TAL.', postedAtMs: T0 + 1000, status: 'lancada',
    };
    const saida: Vizinha = { ...pixDoBradesco('s', 0, '47,00'), status: 'duplicada', duplicadaDe: 'e' };
    const w = pixDaCarteira('w', 6, '47,00');
    assert.equal(parDaCarteira(w, [entrada, saida, w])?.id, 's');
    const repetida: Vizinha = { ...pixDoBradesco('s2', 5, '47,00'), status: 'duplicada', duplicadaDe: 's' };
    assert.equal(parDaCarteira(w, [entrada, saida, repetida, w])?.id, 's');
  });

  test('é de um para um: dois Pix iguais acham cada um o seu aviso', () => {
    const w1 = pixDaCarteira('w1', 0, '47,00');
    const w2 = pixDaCarteira('w2', 32, '47,00');
    const b1 = pixDoBradesco('b1', 6, '47,00');
    const b2 = pixDoBradesco('b2', 31, '47,00');
    assert.equal(parDaCarteira(w1, [w1, b1, b2, w2])?.id, 'b1');
    const w1Pareada = { ...w1, status: 'duplicada', duplicadaDe: 'b1' };
    assert.equal(parDaCarteira(w2, [w1Pareada, b1, b2, w2])?.id, 'b2');
    assert.equal(parDaCarteira(w2, [w1Pareada, b1, w2]), null);
    // A própria captura, lida de novo, não se conta como a que já pareou.
    assert.equal(parDaCarteira(w1Pareada, [w1Pareada, b1])?.id, 'b1');
  });
});

describe('Carteira sem par absorvida pelo aviso do banco', () => {
  test('a que ficou na caixa e a ainda não lida', () => {
    const b = nubank('b', 0, '4,20', { status: 'nova' });
    assert.equal(carteiraSemPar(b, [carteira('w', -5, '4,20', { status: 'naoEntendida' }), b])?.id, 'w');
    assert.equal(carteiraSemPar(b, [carteira('w', -5), b])?.id, 'w');
  });

  test('a repetição da Carteira fica de fora, e a primeira é absorvida', () => {
    const b = nubank('b', 0, '4,20', { status: 'nova' });
    const w1 = carteira('w1', -5);
    const w2 = carteira('w2', -4);
    assert.equal(carteiraSemPar(b, [w1, w2, b])?.id, 'w1');
  });

  test('nada se o aviso já tem a sua Carteira, e nada fora da janela, do valor ou já resolvida', () => {
    const b = nubank('b', 0, '4,20', { status: 'nova' });
    const pareada = carteira('w1', -5, '4,20', { status: 'duplicada', duplicadaDe: 'b' });
    assert.equal(carteiraSemPar(b, [pareada, carteira('w2', -3, '4,20', { status: 'naoEntendida' }), b]), null);
    const naCaixa = (ms: number) => ({ ...carteira('w', 0, '4,20', { status: 'naoEntendida' }), postedAtMs: T0 + ms });
    assert.equal(carteiraSemPar(b, [naCaixa(-CARTEIRA_ANTES_MS), b])?.id, 'w');
    assert.equal(carteiraSemPar(b, [naCaixa(-CARTEIRA_ANTES_MS - 1), b]), null);
    // O aviso do banco lido fora de ordem: ele veio antes, mas subiu depois da Carteira atrasada.
    assert.equal(carteiraSemPar(b, [naCaixa(CARTEIRA_DEPOIS_MS), b])?.id, 'w');
    assert.equal(carteiraSemPar(b, [naCaixa(CARTEIRA_DEPOIS_MS + 1), b]), null);
    assert.equal(carteiraSemPar(b, [carteira('w', -5, '2,31', { status: 'naoEntendida' }), b]), null);
    assert.equal(carteiraSemPar(b, [carteira('w', -5, '4,20', { status: 'lancada' }), b]), null);
  });

  test('a que ficou como reposta de uma compra igual, lida antes do aviso do banco dela', () => {
    const texto = 'R$\u00a04,20 com Nubank Mastercard Exemplo ••1234';
    const b1 = nubank('b1', -20 * 60);
    const w1 = carteira('w1', -20 * 60 + 3, '4,20', { texto, status: 'duplicada', duplicadaDe: 'b1' });
    const w2 = carteira('w2', -30, '4,20', { texto, status: 'duplicada', duplicadaDe: 'w1' });
    const b2 = nubank('b2', 0, '4,20', { status: 'nova' });
    assert.equal(carteiraSemPar(b2, [b1, w1, w2, b2])?.id, 'w2');
    // A primeira pode estar longe demais para ser vizinha.
    assert.equal(carteiraSemPar(b2, [w2, b2])?.id, 'w2');
    // A que tem o aviso do banco fica com ele, e a que espera na caixa vem antes da reposta.
    assert.equal(carteiraSemPar(b2, [b1, { ...w1, postedAtMs: w2.postedAtMs }, b2]), null);
    const naCaixa = carteira('w0', -50, '4,20', { status: 'naoEntendida' });
    assert.equal(carteiraSemPar(b2, [naCaixa, { ...w2, duplicadaDe: 'w0' }, b2])?.id, 'w0');
  });

  test('a reposta só vai para o banco que ela cita, e a de outro cartão, com o mesmo valor, acha o aviso livre', () => {
    const reposta = carteira('w2', -30, '4,20', { texto: 'R$\u00a04,20 com Nubank Mastercard Exemplo ••1234', status: 'duplicada', duplicadaDe: 'w1' });
    const doInter: Vizinha = {
      id: 'b2', pacote: 'br.com.intermedium', titulo: 'Compra no crédito', postedAtMs: T0, status: 'nova',
      texto: 'Olá, Fulana. Você acaba de comprar R$ 4,20 em PADARIA EXEMPLO. A compra foi no crédito nacional, com o cartão final 5678.',
    };
    assert.equal(valorDoAviso(doInter), 420);
    assert.equal(carteiraSemPar(doInter, [reposta, doInter]), null);
    const verdadeira = carteira('w3', 5, '4,20', { texto: 'R$\u00a04,20 com Inter Exemplo ••5678' });
    assert.equal(parDaCarteira(verdadeira, [reposta, { ...doInter, status: 'lancada' }, verdadeira])?.id, 'b2');
    // A que não diz de que banco é não se absorve depois de resolvida.
    assert.equal(carteiraSemPar(nubank('b', 0), [{ ...reposta, texto: carteira('w', 0).texto }]), null);
  });

  test('a repetição de até 10 s não conta como reposta', () => {
    const b = nubank('b', 0, '4,20', { status: 'nova' });
    const texto = 'R$\u00a04,20 com Nubank Mastercard Exemplo ••1234';
    const lancada = carteira('w1', -5, '4,20', { texto, status: 'lancada' });
    assert.equal(carteiraSemPar(b, [lancada, carteira('w2', -4, '4,20', { texto, status: 'duplicada', duplicadaDe: 'w1' }), b]), null);
  });

  test('a propaganda não absorve nada', () => {
    const p = nubank('p', 0, '4,20', { canal: 'NUBANK_NOTIFICATION_CHANNEL_PROMOTIONS', status: 'nova' });
    assert.equal(carteiraSemPar(p, [carteira('w', -5, '4,20', { status: 'naoEntendida' }), p]), null);
  });
});

describe('Carteira que reposta o aviso de uma compra anterior', () => {
  const primeira = carteira('w1', 0, '4,20', { status: 'duplicada', duplicadaDe: 'b1' });

  test('é a repetição do aviso anterior, com o mesmo nome da loja ou com outro', () => {
    const w = carteira('w2', 12 * 60);
    assert.equal(repostaDaCarteira(w, [primeira, w])?.id, 'w1');
    const comOutroNome = { ...w, titulo: 'Padaria Exemplo e Confeitaria' };
    assert.equal(repostaDaCarteira(comOutroNome, [primeira, comOutroNome])?.id, 'w1');
  });

  test('a terceira também, e aponta para a mais próxima', () => {
    const segunda = carteira('w2', 6 * 60, '4,20', { status: 'duplicada', duplicadaDe: 'w1' });
    const w = carteira('w3', 12 * 60);
    assert.equal(repostaDaCarteira(w, [primeira, segunda, w])?.id, 'w2');
  });

  test('só dentro da janela', () => {
    const aos = (ms: number) => ({ ...carteira('w2', 0), postedAtMs: T0 + ms });
    assert.equal(repostaDaCarteira(aos(CARTEIRA_REPOSTA_MS), [primeira])?.id, 'w1');
    assert.equal(repostaDaCarteira(aos(CARTEIRA_REPOSTA_MS + 1), [primeira]), null);
  });

  test('outro cartão e outro valor são outra compra, também no Pix, que só diz o valor no título', () => {
    const w = carteira('w2', 60);
    assert.equal(repostaDaCarteira({ ...w, texto: 'R$\u00a04,20 com Outro Banco Visa ••5678' }, [primeira]), null);
    assert.equal(repostaDaCarteira(carteira('w2', 60, '4,21'), [primeira]), null);
    const pix = { ...pixDaCarteira('p1', 0, '48,00'), status: 'duplicada', duplicadaDe: 'b1' };
    assert.equal(repostaDaCarteira(pixDaCarteira('p2', 60, '48,00'), [pix])?.id, 'p1');
    assert.equal(repostaDaCarteira(pixDaCarteira('p2', 60, '15,00'), [pix]), null);
  });

  test('a que o casal descartou ou lançou à mão, e a que ainda espera na caixa, também são a primeira', () => {
    const w = carteira('w2', 12 * 60);
    for (const status of ['ignorada', 'lancada', 'naoEntendida', 'nova']) {
      assert.equal(repostaDaCarteira(w, [carteira('w1', 0, '4,20', { status })])?.id, 'w1', status);
    }
  });

  test('lida antes da primeira, ela fica com o par do banco, e a primeira vira a repetição', () => {
    const w1 = carteira('w1', 0);
    const comPar = carteira('w2', 12 * 60, '4,20', { status: 'duplicada', duplicadaDe: 'b1' });
    assert.equal(repostaDaCarteira(w1, [w1, comPar])?.id, 'w2');
    // Sem o par do banco, a de depois não tira a primeira da caixa.
    assert.equal(repostaDaCarteira(w1, [w1, carteira('w2', 12 * 60, '4,20', { status: 'naoEntendida' })]), null);
  });

  test('duas nunca apontam uma para a outra: a primeira lida de novo continua na caixa', () => {
    const w1 = carteira('w1', 0);
    const w2 = carteira('w2', 6 * 60, '4,20', { status: 'duplicada', duplicadaDe: 'w1' });
    const w3 = carteira('w3', 12 * 60, '4,20', { status: 'duplicada', duplicadaDe: 'w2' });
    assert.equal(repostaDaCarteira(w1, [w1, w2, w3]), null);
  });

  test('o aviso do banco e a compra recusada não são a primeira', () => {
    const w = carteira('w2', 60);
    assert.equal(repostaDaCarteira(w, [nubank('b1', 0, '4,20', { texto: w.texto })]), null);
    const recusada = carteira('w1', 0, '4,20', { texto: 'RECUSADA: R$\u00a04,20 com Banco Exemplo Mastercard ••1234', status: 'ignorada' });
    assert.equal(repostaDaCarteira(w, [recusada]), null);
    assert.equal(repostaDaCarteira(nubank('b2', 60), [primeira]), null);
  });
});
