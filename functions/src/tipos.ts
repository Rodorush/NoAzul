/** A captura como o coletor do app grava em `households/{hid}/captures`, com o texto bruto do aviso. */
export interface Captura {
  pacote: string;
  titulo?: string;
  texto: string;
  canal?: string;
  postedAt: Date;
}

/**
 * O que o parser de um banco reconheceu num aviso. O valor vem sempre positivo, em centavos: o sinal
 * sai do tipo, na hora de lançar.
 */
export type Aviso =
  /** Compra no cartão de crédito, que vai para a fatura. O final é o do cartão, quando o aviso traz. */
  | { tipo: 'credito'; valorCentavos: number; estabelecimento: string; final?: string }
  /** Compra no débito, que sai da conta corrente. */
  | { tipo: 'debito'; valorCentavos: number; estabelecimento: string; final?: string }
  /** Dinheiro que entrou na conta: Pix, TED, transferência ou cashback. */
  | { tipo: 'entrada'; valorCentavos: number; descricao: string }
  /** Dinheiro que saiu da conta por Pix ou transferência. */
  | { tipo: 'saida'; valorCentavos: number; descricao: string };

/** O que o parser devolve: o aviso reconhecido, `'informativo'` para o aviso sem dinheiro, ou `null`. */
export type Leitura = Aviso | 'informativo' | null;

/** O parser de um banco: lê o título e o texto da notificação. */
export type Parser = (titulo: string, texto: string) => Leitura;

/** Por que a captura foi ignorada. */
export type Motivo = 'propaganda' | 'informativo' | 'teste';

/** O resultado da leitura de uma captura, antes de procurar a conta ou o cartão. */
export type Classificacao =
  | { status: 'reconhecida'; banco: string; aviso: Aviso }
  | { status: 'ignorada'; motivo: Motivo }
  | { status: 'naoEntendida' }
  /**
   * O aviso da Carteira do Google, com o valor. Ele não lança: repete o aviso do banco da mesma
   * operação, que a Function procura entre as capturas vizinhas.
   */
  | { status: 'carteira'; valorCentavos: number };

/** A conta da casa, com os campos que a Function usa. */
export interface Conta {
  id: string;
  tipo: string;
  banco?: string;
  fluxoDeCaixa: boolean;
  arquivada: boolean;
}

/** O cartão da casa, com os campos que a Function usa. Os finais vêm do texto `"0001,5678"`. */
export interface Cartao {
  id: string;
  banco?: string;
  finais: string[];
  arquivada: boolean;
}
