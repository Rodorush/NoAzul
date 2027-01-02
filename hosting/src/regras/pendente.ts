import type { Dia } from './dias.ts';
import { DESCRICAO_MAX } from './validacao.ts';

/**
 * Por que o aviso espera na caixa de entrada, com os valores que a Cloud Function grava.
 *
 * - `naoEntendida`: o parser do banco não o reconheceu.
 * - `semCadastro`: reconhecido, mas sem a conta ou o cartão onde cair, ou sem a compra que o estorno desfaz.
 */
export const STATUS_PENDENTES = ['naoEntendida', 'semCadastro'] as const;

/** O que faltou no aviso `semCadastro`: o tipo `SemCadastro` de `functions/src/lancar.ts`, mais a leitura que falhou. */
export const MOTIVOS = [
  'semCartao',
  'cartaoAmbiguo',
  'semConta',
  'contaAmbigua',
  'contaForaDoFluxo',
  'contraContaAmbigua',
  'semContaDinheiro',
  'semCompra',
  'falhaNaLeitura',
] as const;

export type StatusPendente = (typeof STATUS_PENDENTES)[number];
export type Motivo = (typeof MOTIVOS)[number];

/**
 * Aviso do banco que a Cloud Function não conseguiu lançar, com o texto como chegou.
 *
 * @property postedAt o instante do aviso, em milissegundos, com a fração deles.
 * @property motivo o que faltou, só no `semCadastro`, ou `null` quando o motivo gravado não é conhecido.
 */
export type Pendente = {
  id: string;
  pacote: string;
  titulo: string | null;
  texto: string;
  postedAt: number;
  status: StatusPendente;
  motivo: Motivo | null;
};

/** O nome de cada app de `captura/Allowlist.kt`, pelo pacote. */
export const BANCOS: Readonly<Record<string, string>> = {
  'com.nu.production': 'Nubank',
  'br.com.intermedium': 'Inter',
  'com.mercadopago.wallet': 'Mercado Pago',
  'com.google.android.apps.walletnfcrel': 'Carteira do Google',
  'br.com.bb.android': 'Banco do Brasil',
  'com.bradesco': 'Bradesco',
  'com.itau': 'Itaú',
  'com.itaucard.activity': 'Itaucard',
  'br.com.xp.carteira': 'XP',
  'br.gov.caixa.tem': 'Caixa Tem',
  'com.picpay': 'PicPay',
  'com.paypal.android.p2pmobile': 'PayPal',
};

/** O fuso das datas do fluxo de caixa, o mesmo da Cloud Function, e não o do navegador. */
export const FUSO = 'America/Sao_Paulo';

// O formato do Canadá é "AAAA-MM-DD".
const DIA = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });

const VIDA_DA_DESCARTADA_S = 30 * 24 * 60 * 60;

/** O dia do aviso, como a Cloud Function data o que lança. */
export function diaDoAviso({ postedAt }: Pick<Pendente, 'postedAt'>): Dia {
  return DIA.format(postedAt);
}

/**
 * O dia de hoje para o que se lança do [aviso]: [hoje], do aparelho, ou o do aviso, no fuso em que ele ainda não chegou. O
 * banco já cobrou, e o lançamento com a data dele é realizado.
 */
export function hojeNoFormulario(aviso: Pick<Pendente, 'postedAt'>, hoje: Dia): Dia {
  const dia = diaDoAviso(aviso);
  return dia > hoje ? dia : hoje;
}

/** O título ou, sem ele, o texto, num espaço só entre as palavras e no tamanho que a descrição aceita. */
export function descricaoSugerida({ titulo, texto }: Pick<Pendente, 'titulo' | 'texto'>): string {
  return (titulo?.trim() || texto).trim().replace(/\s+/g, ' ').slice(0, DESCRICAO_MAX);
}

/** O id do lançamento ou da compra que o aviso vira, o mesmo que a Cloud Function daria. */
export function idDoLancamento({ id }: Pick<Pendente, 'id'>): string {
  return `cap-${id}`;
}

/** Quando o Firestore apaga o aviso descartado: 30 dias depois dele, com a fração de segundo que ele tem. */
export function expiraEm({ seconds, nanoseconds }: Instante): Instante {
  return { seconds: seconds + VIDA_DA_DESCARTADA_S, nanoseconds };
}

/** Um instante como o Firestore o guarda, com mais precisão que os milissegundos do JavaScript. */
export type Instante = { seconds: number; nanoseconds: number };
