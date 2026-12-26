// A ordem da leitura: pacote, canal, parser e valor. Fixtures sintéticas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classificar } from '../classificar.js';

const NUBANK = 'com.nu.production';
const CARTEIRA = 'com.google.android.apps.walletnfcrel';
const COMPRA = 'Compra de R$ 6,70 APROVADA em PADARIA EXEMPLO para o cartão com final 1234.';

test('a Carteira do Google leva só o valor, e o aviso do teste é ignorado', () => {
  assert.deepEqual(classificar({ pacote: CARTEIRA, titulo: 'LOJA', texto: 'R$\u00a04,20 com Cartão ••1234' }), { status: 'carteira', valorCentavos: 420 });
  assert.deepEqual(classificar({ pacote: 'com.android.shell', texto: 'Compra de R$ 1,00' }), { status: 'ignorada', motivo: 'teste' });
});

test('o aviso da Carteira em outro formato vai para a caixa com valor e é informativo sem ele', () => {
  assert.deepEqual(classificar({ pacote: CARTEIRA, titulo: 'Reembolso', texto: 'Você recebeu R$ 5,00 de volta' }), { status: 'naoEntendida' });
  assert.deepEqual(classificar({ pacote: CARTEIRA, titulo: 'Cartão adicionado', texto: 'Seu cartão está pronto para usar' }), { status: 'ignorada', motivo: 'informativo' });
});

test('a compra recusada é informativa, no banco e na Carteira do Google', () => {
  assert.deepEqual(classificar({ pacote: CARTEIRA, titulo: 'LOJA', texto: 'RECUSADA: R$\u00a04,20 com Cartão ••1234' }), { status: 'ignorada', motivo: 'informativo' });
  const negada = 'Compra de R$ 4,20 NEGADA em LOJA para o cartão com final 1234, pois o limite disponível não é suficiente.';
  assert.deepEqual(classificar({ pacote: NUBANK, titulo: 'Compra no crédito negada', texto: negada }), { status: 'ignorada', motivo: 'informativo' });
});

test('o canal de propaganda é ignorado sem ler o texto, mesmo com cara de compra', () => {
  assert.deepEqual(classificar({ pacote: NUBANK, texto: COMPRA, canal: 'NUBANK_NOTIFICATION_CHANNEL_PROMOTIONS' }), { status: 'ignorada', motivo: 'propaganda' });
  assert.deepEqual(classificar({ pacote: 'com.mercadopago.wallet', texto: 'R$ 5', canal: '700' }), { status: 'ignorada', motivo: 'propaganda' });
});

test('o canal de lembrete é informativo', () => {
  assert.deepEqual(
    classificar({ pacote: NUBANK, titulo: 'Pagar conta', texto: 'Você tem um lembrete para hoje.', canal: 'NUBANK_NOTIFICATION_CHANNEL_TRANSACTION_REMINDERS' }),
    { status: 'ignorada', motivo: 'informativo' },
  );
});

test('o aviso reconhecido leva o banco, com ou sem canal', () => {
  const esperado = { status: 'reconhecida', banco: 'nubank', aviso: { tipo: 'credito', valorCentavos: 670, estabelecimento: 'PADARIA EXEMPLO', final: '1234' } };
  assert.deepEqual(classificar({ pacote: NUBANK, titulo: 'Compra no crédito aprovada', texto: COMPRA, canal: 'NUBANK_NOTIFICATION_CHANNEL_TRANSACTION_UPDATES' }), esperado);
  assert.deepEqual(classificar({ pacote: NUBANK, titulo: 'Compra no crédito aprovada', texto: ` ${COMPRA} ` }), esperado);
});

test('o aviso sem valor é informativo, e o com valor que ninguém reconhece vai para a caixa de entrada', () => {
  assert.deepEqual(classificar({ pacote: NUBANK, titulo: 'Mais limite', texto: 'Aumente seu limite.' }), { status: 'ignorada', motivo: 'informativo' });
  assert.deepEqual(classificar({ pacote: NUBANK, titulo: 'Novo aviso', texto: 'Algo de R$ 50,00 aconteceu.' }), { status: 'naoEntendida' });
});

test('o banco sem parser também separa o aviso sem valor do com valor', () => {
  assert.deepEqual(classificar({ pacote: 'com.itau', titulo: 'Itaú', texto: 'Conheça o novo app.' }), { status: 'ignorada', motivo: 'informativo' });
  assert.deepEqual(classificar({ pacote: 'com.itau', titulo: 'Compra aprovada', texto: 'Compra de R$ 11,00 em LOJA' }), { status: 'naoEntendida' });
});

test('o pacote fora da tabela vai para a caixa de entrada', () => {
  assert.deepEqual(classificar({ pacote: 'com.outro.app', texto: 'R$ 1,00' }), { status: 'naoEntendida' });
});
