import type { Banco } from './cadastros.ts';
import type { Dia, Mes } from './dias.ts';

/**
 * Pessoa da casa, titular de contas e cartões. Ela existe antes de ter conta no app.
 *
 * @property nomeCompleto o nome como os bancos escrevem nos avisos, ou `null` quando não foi dito. É por ele que a
 * Cloud Function reconhece o Pix entre contas da casa.
 * @property entrouNoApp se a pessoa já está ligada a uma conta de login, o que só o script de admin faz.
 */
export type Pessoa = { id: string; nome: string; nomeCompleto: string | null; entrouNoApp: boolean; arquivada: boolean };

/**
 * Conta da casa. O tipo não muda depois de criado.
 *
 * @property titular id da pessoa dona dela.
 * @property banco `null` quando não foi dito. A conta corrente sem banco é a do dinheiro em espécie, e é nela que a
 * Cloud Function põe o saque.
 * @property fluxoDeCaixa se o saldo dela entra no fluxo de caixa. Não depende do tipo.
 * @property mae id da conta corrente de que esta é subconta, como a caixinha dentro da conta do banco, ou `null`. Só o
 * investimento é subconta. O saldo e a marca do fluxo de caixa continuam os dela, à parte dos da mãe.
 * @property recebeCashback se é nesta subconta que cai o cashback que o banco da mãe avisa. No máximo uma por mãe. Sem
 * nenhuma, o cashback cai na conta corrente.
 * @property chequeEspecialCentavos até quanto o banco cobre a conta corrente negativa, maior que zero, ou `null` sem ele.
 * É crédito, e não dinheiro da casa: nunca entra no saldo.
 */
export type Conta = {
  id: string;
  nome: string;
  tipo: 'caixa' | 'investimento';
  titular: string;
  banco: Banco | null;
  arquivada: boolean;
  fluxoDeCaixa: boolean;
  mae: string | null;
  recebeCashback: boolean;
  chequeEspecialCentavos: number | null;
};

/**
 * Cartão de crédito. A fatura fecha e vence nos dias dele, de 1 a 31, e é debitada na [contaDebito].
 *
 * @property titular id da pessoa dona dele.
 * @property banco o emissor, ou `null` quando não foi dito.
 * @property finais os 4 últimos dígitos de cada cartão da mesma fatura, como o físico e o virtual.
 * @property limiteCentavos o limite de crédito dado pelo banco, maior que zero, ou `null` quando não foi dito.
 */
export type Cartao = {
  id: string;
  nome: string;
  titular: string;
  banco: Banco | null;
  finais: readonly string[];
  contaDebito: string;
  diaFechamento: number;
  diaVencimento: number;
  arquivada: boolean;
  limiteCentavos: number | null;
};

/** De onde o lançamento ou a compra veio: do casal, da planilha de referência ou do aviso do banco. */
export type Origem = 'manual' | 'import' | 'captura';

/**
 * Linha do fluxo de caixa da casa, com os valores que o Firestore guarda.
 *
 * @property valorCentavos com o sinal do lado do caixa: positivo entra, negativo sai.
 * @property conta id da conta, ou `null` quando ele conta no caixa como um todo, como na planilha.
 * @property contraConta id da outra conta própria, só na transferência.
 * @property cartao id do cartão, só na fatura que nasce das compras dele.
 * @property valorConfirmado se o casal disse que o valor do previsto não muda mais. No realizado e na fatura é sempre
 * `false`.
 */
export type Lancamento = {
  id: string;
  data: Dia;
  descricao: string;
  valorCentavos: number;
  status: 'previsto' | 'realizado';
  natureza: 'receita' | 'despesa' | 'fatura' | 'transferencia';
  origem: Origem;
  conta: string | null;
  categoria: string | null;
  contraConta: string | null;
  recorrencia: string | null;
  cartao: string | null;
  captura: string | null;
  valorConfirmado: boolean;
};

/**
 * Compra no cartão. Ela não é linha do fluxo de caixa: quem entra nele é a fatura.
 *
 * @property final os 4 últimos dígitos do cartão em que ela foi feita, entre os [Cartao.finais], ou `null` quando não foi
 * dito ou não há, como no IOF e na anuidade.
 * @property valorCentavos a compra inteira, negativa como a despesa, mesmo na parcelada.
 * @property estornadaEm o dia em que a loja devolveu a compra inteira, ou `null` se ela vale.
 * @property foraDaMedia se ela não se repete, e por isso não conta na média que estima a fatura aberta. Só na à vista.
 * @property prevista se o banco ainda não a cobrou, e o aviso dele deve confirmá-la. Só na lançada à mão, e sem estorno.
 */
export type Compra = {
  id: string;
  cartao: string;
  final: string | null;
  data: Dia;
  descricao: string;
  valorCentavos: number;
  parcelas: number;
  categoria: string | null;
  origem: Origem;
  captura: string | null;
  estornadaEm: Dia | null;
  foraDaMedia: boolean;
  prevista: boolean;
};

/**
 * Saldo conferido no banco ao fim do dia [data]. O realizado com data até ele já está em [valorCentavos].
 *
 * @property conta id da conta, ou `null` para o caixa como um todo.
 */
export type Ancora = { conta: string | null; data: Dia; valorCentavos: number };

/** Categoria da casa, em dois níveis. A subcategoria tem o id da categoria em [mae]. */
export type Categoria = { id: string; nome: string; mae: string | null; arquivada: boolean };

/**
 * Lançamento que se repete todo mês, de onde o previsto nasce sozinho. Ninguém apaga uma recorrência: ela é
 * arquivada, e o previsto que ela gerou continua apontando para ela.
 *
 * @property valorCentavos com o sinal do lado do caixa, como no lançamento.
 * @property natureza só receita, despesa e transferência se repetem.
 * @property regra `fixo` é um dia do mês, `util`, o N-ésimo dia útil dele, e `semanas`, um dia a cada tantas semanas.
 * @property dia o dia do mês, o N ou o número de semanas, conforme a [regra].
 * @property inicio o primeiro dia da de `semanas`, de onde se contam os outros. Só ela o tem.
 * @property conta id da conta do fluxo de caixa, ou `null` para o caixa como um todo.
 * @property contraConta id da outra conta própria, só na transferência, como no lançamento.
 * @property geradoAte o último mês cujo previsto já nasceu, ou `null` antes da primeira geração. O previsto apagado
 * de um mês já gerado não renasce.
 * @property valorConfirmado se o previsto dela nasce com o valor confirmado, como o do aluguel.
 */
export type Recorrencia = {
  id: string;
  descricao: string;
  valorCentavos: number;
  natureza: Lancamento['natureza'];
  regra: 'fixo' | 'util' | 'semanas';
  dia: number;
  inicio: Dia | null;
  conta: string | null;
  contraConta: string | null;
  categoria: string | null;
  geradoAte: Mes | null;
  arquivada: boolean;
  valorConfirmado: boolean;
};

/** O nome que o casal deu a um lugar. O [lugar] é a chave que se compara, e não o texto do banco. */
export type NomeDeLugar = { lugar: string; nome: string };

/** O que a página lê da casa, de qualquer data, com os cadastros arquivados. */
export type Casa = {
  pessoas: readonly Pessoa[];
  contas: readonly Conta[];
  cartoes: readonly Cartao[];
  categorias: readonly Categoria[];
  nomesDosLugares: readonly NomeDeLugar[];
  lancamentos: readonly Lancamento[];
  compras: readonly Compra[];
  recorrencias: readonly Recorrencia[];
  ancoras: readonly Ancora[];
};
