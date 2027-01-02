import type { Item, Resultado } from '../../casa/gravacao.ts';
import { DIA_MAX, DIA_MIN, type ErroDoCadastro, FINAIS_MAX, NOME_COMPLETO_MAX, NOME_MAX } from '../../regras/cadastros.ts';
import type { Recorrencia } from '../../regras/modelos.ts';
import { DIA_MAX as DIA_MAX_DA_REGRA, type ErroDaRecorrencia } from '../../regras/recorrencias.ts';
import { DESCRICAO_MAX, type ErroDaCompra, type ErroDoLancamento, PARCELAS_MAX } from '../../regras/validacao.ts';

/* O que impede uma gravação e o que ela deixou, com as palavras do app (`strings.xml`) onde ele as tem. */

const COMUNS = {
  descricaoVazia: 'Escreva a descrição.',
  descricaoLonga: `A descrição tem até ${DESCRICAO_MAX} caracteres.`,
  valorInvalido: 'Digite um valor maior que zero.',
  categoriaInvalida: 'Escolha uma categoria que exista.',
};

const DO_LANCAMENTO: Record<ErroDoLancamento, string> = {
  ...COMUNS,
  realizadoFuturo: 'O realizado já está no banco: a data vai até hoje.',
  contaInvalida: 'Escolha uma conta do fluxo de caixa.',
  contraContaInvalida: 'Escolha duas contas diferentes.',
  naturezaInvalida: 'À mão se lança receita, despesa e transferência.',
  cartaoInvalido: 'Esta fatura não bate com um cartão da casa.',
  importadoImutavel: 'No lançamento da planilha, só a categoria muda.',
  doPushImutavel: 'No que veio do aviso do banco, só a categoria muda.',
  recorrenciaImutavel: 'O vínculo com a recorrência não muda.',
};

const DA_COMPRA: Record<ErroDaCompra, string> = {
  ...COMUNS,
  parcelasInvalidas: `As parcelas vão de 1 a ${PARCELAS_MAX}, com pelo menos um centavo cada.`,
  cartaoInvalido: 'Escolha um cartão ativo da casa.',
  finalInvalido: 'Escolha um dos finais deste cartão.',
  origemInvalida: 'Na compra que veio do aviso do banco, só a categoria, o estorno e a marca da média mudam.',
  realizadaFutura: DO_LANCAMENTO.realizadoFuturo,
  previstaEstornada: 'A compra prevista ainda não foi cobrada, e não tem estorno.',
  estornoAntesDaCompra: 'O estorno não pode ser de antes da compra.',
};

const DA_RECORRENCIA: Record<Exclude<ErroDaRecorrencia, 'diaInvalido' | 'contaInvalida'>, string> = {
  ...COMUNS,
  naturezaInvalida: 'Só receita, despesa e transferência se repetem.',
  inicioInvalido: 'Escolha a partir de quando ela se repete.',
  contraContaInvalida: DO_LANCAMENTO.contraContaInvalida,
};

const DO_CADASTRO: Record<ErroDoCadastro, string> = {
  nomeVazio: 'Dê um nome.',
  nomeLongo: `O nome tem até ${NOME_MAX} caracteres.`,
  nomeCompletoLongo: `O nome tem até ${NOME_COMPLETO_MAX} caracteres.`,
  titularInvalido: 'Escolha o titular.',
  contaDebitoInvalida: 'Escolha uma conta corrente do fluxo de caixa para o débito.',
  contaDebitaCartao: 'Esta conta debita a fatura de um cartão ativo e não sai do fluxo de caixa.',
  diaInvalido: `O dia vai de ${DIA_MIN} a ${DIA_MAX}.`,
  finaisInvalidos: `O cartão tem até ${FINAIS_MAX} finais, de 4 dígitos cada.`,
  finalRepetido: 'Um destes finais já é de outro cartão ativo do mesmo banco.',
  maeInvalida: 'Escolha uma categoria de primeiro nível.',
  subcontaInvalida: 'A subconta é um investimento dentro de uma conta corrente.',
  cashbackRepetido: 'Outra subconta desta conta já recebe o cashback.',
  chequeEspecialInvalido: 'O cheque especial é maior que zero e só da conta corrente.',
  limiteInvalido: 'O limite do cartão é maior que zero.',
  tipoImutavel: 'O tipo da conta não muda depois de criada.',
  temSubcategoria: 'Esta categoria tem subcategorias, mesmo que arquivadas. Mova-as antes de pôr esta dentro de outra.',
  nomeRepetido: 'Já existe uma categoria com este nome no mesmo nível.',
};

export function textoDoErro(erro: ErroDoLancamento, natureza?: string): string {
  if (erro === 'contaInvalida' && natureza === 'transferencia') return 'Uma das duas contas tem de ser do fluxo de caixa.';
  return DO_LANCAMENTO[erro];
}

export function textoDoErroDaCompra(erro: ErroDaCompra): string {
  return DA_COMPRA[erro];
}

/** O texto do [erro], com a natureza e a regra do formulário: a conta da transferência tem o texto dela, e o dia, o limite da regra. */
export function textoDoErroDaRecorrencia(erro: ErroDaRecorrencia, { natureza, regra }: Pick<Recorrencia, 'natureza' | 'regra'>): string {
  if (erro === 'diaInvalido') return regra === 'semanas' ? `De 1 a ${DIA_MAX_DA_REGRA.semanas} semanas.` : `O dia vai de 1 a ${DIA_MAX_DA_REGRA[regra]}.`;
  return erro === 'contaInvalida' ? textoDoErro(erro, natureza) : DA_RECORRENCIA[erro];
}

export function textoDoErroDoCadastro(erro: ErroDoCadastro): string {
  return DO_CADASTRO[erro];
}

/**
 * O que se pede ao servidor. O `voltar` apaga o valor do banco de uma fatura, que volta à soma das compras. O
 * `descartar` e o `lerDeNovo` são do aviso na caixa de entrada. O `arquivar` é do cadastro, que se restaura, e da
 * recorrência, que se reativa.
 */
export type Acao =
  | 'salvar'
  | 'apagar'
  | 'voltar'
  | 'desfazer'
  | 'descartar'
  | 'lerDeNovo'
  | 'arquivar'
  | 'restaurar'
  | 'reativar';

/**
 * Em que se mexe: um lançamento, uma compra, um aviso da caixa de entrada, o valor de um previsto, a baixa dele, a compra
 * prevista que o aviso confirma, o saldo conferido de uma conta, um cadastro ou uma recorrência.
 */
export type Alvo = { parte: Item['parte'] | 'aviso' | 'previsto' | 'baixa' | 'compraPrevista' | 'saldo' | 'cadastro' | 'recorrencia' };

const NADA_MUDOU: Record<Acao, string> = {
  salvar: 'Nada foi salvo.',
  apagar: 'Nada foi apagado.',
  voltar: 'A fatura continua como estava.',
  desfazer: 'Nada foi desfeito.',
  descartar: 'O aviso continua na caixa.',
  lerDeNovo: 'O aviso continua na caixa.',
  arquivar: 'O cadastro continua como estava.',
  restaurar: 'O cadastro continua como estava.',
  reativar: 'A recorrência continua como estava.',
};

const SE_VALEU: Record<Acao, string> = {
  salvar: 'salvou',
  apagar: 'apagou',
  voltar: 'a fatura mudou',
  desfazer: 'desfez',
  descartar: 'descartou',
  lerDeNovo: 'o aviso foi para leitura',
  arquivar: 'arquivou',
  restaurar: 'restaurou',
  reativar: 'reativou',
};

/** O que dizer quando a [acao] não terminou em `feito`. Repetir qualquer uma delas não duplica nada. */
export function textoDaFalha(acao: Acao, resultado: Exclude<Resultado, 'feito'>, { parte }: Alvo): string {
  const nadaMudou = NADA_MUDOU[acao === 'arquivar' && parte === 'recorrencia' ? 'reativar' : acao];
  switch (resultado) {
    case 'semConexao':
      return `Sem conexão. ${nadaMudou}`;
    case 'semResposta':
      return `O servidor não respondeu, e não dá para saber se ${SE_VALEU[acao]}. Tente de novo: nada se repete.`;
    case 'recusado':
      return `O servidor recusou. ${nadaMudou}`;
    case 'sumiu':
      return textoSumiu({ parte });
    case 'mudou':
      return SUMIU.previsto;
  }
}

/**
 * O que dizer depois de aceitar uma ou mais categorias sugeridas, ou `null` se deu tudo certo. O que foi apagado
 * em outro aparelho não é falha quando havia mais: ele só some da lista.
 */
export function textoDasNaoAceitas(resultados: readonly Resultado[], alvo: Alvo): string | null {
  const [unico] = resultados;
  const falhas = resultados.filter((r) => r !== 'feito' && (r !== 'sumiu' || resultados.length === 1));
  if (falhas.length === 0) return null;
  if (unico !== 'feito' && falhas.length === resultados.length && new Set(falhas).size === 1) return textoDaFalha('salvar', unico, alvo);
  return `Nem tudo foi salvo: ${falhas.length} de ${resultados.length} categorias sem confirmação do servidor. Tente de novo: nada se repete.`;
}

const SUMIU: Record<Alvo['parte'], string> = {
  lancamentos: 'Este lançamento foi apagado em outro aparelho.',
  compras: 'Esta compra foi apagada em outro aparelho.',
  aviso: 'Este aviso já saiu da caixa de entrada. Se foi lançado, está na lista.',
  previsto: 'Este previsto já foi pago, mudou ou foi apagado em outro aparelho. Nada foi salvo.',
  baixa: 'O previsto ou o lançamento do aviso mudou em outro aparelho. Nada foi salvo.',
  compraPrevista: 'A compra prevista ou a do aviso mudou em outro aparelho. Nada foi salvo.',
  saldo: 'Esta conta saiu do fluxo de caixa em outro aparelho.',
  cadastro: 'Este cadastro não existe mais.',
  recorrencia: 'Esta recorrência não existe mais.',
};

export function textoSumiu({ parte }: Alvo): string {
  return SUMIU[parte];
}
