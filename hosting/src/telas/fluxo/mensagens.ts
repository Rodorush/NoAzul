import type { Item, Resultado } from '../../casa/gravacao.ts';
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
  origemInvalida: 'Na compra que veio do aviso do banco, só a categoria e o estorno mudam.',
  estornoAntesDaCompra: 'O estorno não pode ser de antes da compra.',
};

export function textoDoErro(erro: ErroDoLancamento, natureza?: string): string {
  if (erro === 'contaInvalida' && natureza === 'transferencia') return 'Uma das duas contas tem de ser do fluxo de caixa.';
  return DO_LANCAMENTO[erro];
}

export function textoDoErroDaCompra(erro: ErroDaCompra): string {
  return DA_COMPRA[erro];
}

/** O que se pede ao servidor. O `voltar` apaga o valor do banco de uma fatura, que volta à soma das compras. */
export type Acao = 'salvar' | 'apagar' | 'voltar' | 'desfazer';

const NADA_MUDOU: Record<Acao, string> = {
  salvar: 'Nada foi salvo.',
  apagar: 'Nada foi apagado.',
  voltar: 'A fatura continua como estava.',
  desfazer: 'Nada foi desfeito.',
};

const SE_VALEU: Record<Acao, string> = { salvar: 'salvou', apagar: 'apagou', voltar: 'a fatura mudou', desfazer: 'desfez' };

/** O que dizer quando a [acao] não terminou em `feito`. Repetir qualquer uma delas não duplica nada. */
export function textoDaFalha(acao: Acao, resultado: Exclude<Resultado, 'feito'>, { parte }: Pick<Item, 'parte'>): string {
  switch (resultado) {
    case 'semConexao':
      return `Sem conexão. ${NADA_MUDOU[acao]}`;
    case 'semResposta':
      return `O servidor não respondeu, e não dá para saber se ${SE_VALEU[acao]}. Tente de novo: nada se repete.`;
    case 'recusado':
      return `O servidor recusou. ${NADA_MUDOU[acao]}`;
    case 'sumiu':
      return textoSumiu({ parte });
  }
}

export function textoSumiu({ parte }: Pick<Item, 'parte'>): string {
  return parte === 'compras' ? 'Esta compra foi apagada em outro aparelho.' : 'Este lançamento foi apagado em outro aparelho.';
}
