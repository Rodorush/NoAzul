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
  /** Dinheiro que entrou na conta: Pix, TED ou transferência. */
  | ({ tipo: 'entrada'; valorCentavos: number; descricao: string } & OutroLado)
  /** Cashback, que entra na subconta marcada para ele ou, sem nenhuma, na conta corrente. */
  | { tipo: 'cashback'; valorCentavos: number; descricao: string }
  /** Dinheiro que saiu da conta por Pix ou transferência. */
  | ({ tipo: 'saida'; valorCentavos: number; descricao: string } & OutroLado)
  /** Saque no caixa eletrônico: o dinheiro passa da conta do banco para a conta Dinheiro. */
  | { tipo: 'saque'; valorCentavos: number }
  /** Compra no cartão de crédito que a loja devolveu. Não lança: marca a compra dela como estornada. */
  | { tipo: 'estorno'; valorCentavos: number; estabelecimento: string };

/** Quem está do outro lado de um Pix ou transferência, para reconhecer as pessoas da casa. */
export interface OutroLado {
  /**
   * O nome completo, como o banco escreve. Fica de fora na conta de empresa, que não está no app: é a
   * que traz o CPF ou o CNPJ dentro do nome, ou o CNPJ num campo à parte.
   */
  pessoa?: string;
  /** Se o aviso diz que o outro lado é o próprio titular da conta, sem dar o nome. */
  propria?: boolean;
}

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
  /** O id da pessoa dona da conta. */
  titular: string;
  banco?: string;
  fluxoDeCaixa: boolean;
  arquivada: boolean;
  /** O id da conta corrente em que ela fica, só na subconta. */
  mae?: string;
  /** Se é a subconta em que cai o cashback do banco da mãe. */
  recebeCashback?: boolean;
}

/** A pessoa da casa, com os campos que a Function usa. */
export interface Pessoa {
  id: string;
  nome: string;
  /** O nome como os bancos escrevem nos avisos. Sem ele, o Pix da pessoa é receita ou despesa. */
  nomeCompleto?: string;
}

/** O cartão da casa, com os campos que a Function usa. Os finais vêm do texto `"0001,5678"`. */
export interface Cartao {
  id: string;
  banco?: string;
  finais: string[];
  arquivada: boolean;
}
