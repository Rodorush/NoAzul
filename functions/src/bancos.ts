import type { Parser } from './tipos.js';
import { bradesco } from './parsers/bradesco.js';
import { inter } from './parsers/inter.js';
import { mercadoPago } from './parsers/mercadopago.js';
import { nubank } from './parsers/nubank.js';
import { xp } from './parsers/xp.js';

/** O que a Function sabe de um pacote da allowlist do app. */
export interface Banco {
  /**
   * O id do banco, o mesmo do campo `banco` da conta e do cartão. Tem de bater com o enum `Banco` do
   * app (`app/.../cadastro/Cadastro.kt`).
   */
  banco: string;
  /** Os canais da notificação que só trazem propaganda. A captura deles é ignorada sem ler o texto. */
  propaganda?: string[];
  /** Os canais que só trazem aviso sem dinheiro movido, como o lembrete de pagamento. */
  informativos?: string[];
  /**
   * Como a Carteira do Google chama o cartão do banco, depois do valor. Só para o nome visto numa captura
   * real. Sem ele, o aviso dela não diz de que banco é.
   */
  naCarteira?: RegExp;
  /** O parser dos avisos do banco. Sem ele, a captura com valor fica para a caixa de entrada. */
  parser?: Parser;
}

/**
 * Os bancos de `captura/Allowlist.kt`, pelo pacote. Os canais vêm das capturas reais e da lista de
 * canais de cada app nos ajustes do Android. O parser só existe para o banco que já avisou.
 */
export const BANCOS: Record<string, Banco> = {
  'com.nu.production': {
    banco: 'nubank',
    propaganda: ['NUBANK_NOTIFICATION_CHANNEL_PROMOTIONS', 'NUBANK_NOTIFICATION_CHANNEL_DEFAULT'],
    informativos: ['NUBANK_NOTIFICATION_CHANNEL_TRANSACTION_REMINDERS'],
    naCarteira: / com Nubank\b/,
    parser: nubank,
  },
  'br.com.intermedium': { banco: 'inter', propaganda: ['sales_force_channel'], parser: inter },
  'com.mercadopago.wallet': {
    banco: 'mercadopago', propaganda: ['500', '700'], naCarteira: / com Cartão Mercado Pago\b/, parser: mercadoPago,
  },
  'com.bradesco': { banco: 'bradesco', propaganda: ['crm_notifications'], naCarteira: / com Bradesco\b/, parser: bradesco },
  'br.com.xp.carteira': { banco: 'xp', propaganda: ['AJOPushChannel'], parser: xp },
  'br.com.bb.android': { banco: 'bb' },
  'com.itau': { banco: 'itau' },
  'com.itaucard.activity': { banco: 'itau' },
  'br.gov.caixa.tem': { banco: 'caixa' },
  'com.picpay': { banco: 'picpay' },
  'com.paypal.android.p2pmobile': { banco: 'paypal' },
};

/**
 * A Carteira do Google, que repete o aviso do banco da compra e do Pix por aproximação. A captura
 * dela não lança: vira duplicada do aviso do banco (`vizinhas.ts`) ou vai para a caixa de entrada.
 */
export const CARTEIRA = 'com.google.android.apps.walletnfcrel';

/** O pacote do `adb shell cmd notification post`, que o app grava só no build debug. */
export const SHELL = 'com.android.shell';
