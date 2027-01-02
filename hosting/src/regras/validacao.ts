import type { Dia } from './dias.ts';
import { mesDaGravada } from './faturas.ts';
import type { Casa, Compra, Lancamento } from './modelos.ts';

/*
 * As mesmas regras de `firestore.rules`, para o erro aparecer no formulário em vez de o servidor recusar a
 * gravação.
 */

/** Tamanho máximo da descrição, em caracteres. */
export const DESCRICAO_MAX = 200;

/** Em quantas faturas, no máximo, uma compra se divide. */
export const PARCELAS_MAX = 48;

export type ErroDaDescricao = 'descricaoVazia' | 'descricaoLonga';

/**
 * O que impede um lançamento de ser salvo.
 *
 * - `valorInvalido`: zero, ou com o sinal contrário ao da natureza. A transferência aceita os dois sinais.
 * - `realizadoFuturo`: o realizado é o que já está no banco.
 * - `contaInvalida`: a conta não é do fluxo de caixa, ou falta na transferência.
 * - `contraContaInvalida`: na transferência, a outra conta falta, não existe ou é a mesma da conta.
 * - `naturezaInvalida`: à mão se lança receita, despesa e transferência, e só a transferência tem a
 *   contraConta. A fatura, e só ela, tem o cartão.
 * - `cartaoInvalido`: na fatura, o cartão não é da casa, ou o id e a conta não são os da fatura dele.
 */
export type ErroDoLancamento =
  | ErroDaDescricao
  | 'valorInvalido'
  | 'realizadoFuturo'
  | 'contaInvalida'
  | 'contraContaInvalida'
  | 'categoriaInvalida'
  | 'naturezaInvalida'
  | 'cartaoInvalido'
  | 'importadoImutavel'
  | 'doPushImutavel'
  | 'recorrenciaImutavel';

/**
 * O que impede uma compra de ser salva.
 *
 * - `parcelasInvalidas`: fora de 1 a [PARCELAS_MAX], ou mais parcelas que centavos.
 * - `cartaoInvalido`: o cartão não é da casa, ou o cartão novo está arquivado.
 * - `finalInvalido`: o final não é um dos do cartão, nem o que a compra já tinha nele.
 * - `origemInvalida`: à mão se cria só a compra manual. Na do push mudam só a categoria, o estorno e a marca da média.
 * - `realizadaFutura`: a compra feita é a que o banco já cobrou. A de data futura é prevista.
 * - `previstaEstornada`: o que o banco não cobrou, a loja não devolve.
 */
export type ErroDaCompra =
  | ErroDaDescricao
  | 'valorInvalido'
  | 'parcelasInvalidas'
  | 'cartaoInvalido'
  | 'finalInvalido'
  | 'categoriaInvalida'
  | 'origemInvalida'
  | 'realizadaFutura'
  | 'previstaEstornada'
  | 'estornoAntesDaCompra';

type Cadastros = Pick<Casa, 'contas' | 'cartoes' | 'categorias'>;

/**
 * Primeiro erro do lançamento [l] diante dos cadastros da casa, ou `null` se ele pode ser salvo. A conta e a
 * categoria arquivadas continuam valendo, para o lançamento antigo que aponta para elas poder ser salvo de
 * novo, e pelo mesmo motivo vale a conta que saiu do fluxo de caixa, se o lançamento já estava nela.
 *
 * @param original o lançamento como está gravado, ou `null` num lançamento novo.
 */
export function validarLancamento(l: Lancamento, base: Cadastros, original: Lancamento | null, hoje: Dia): ErroDoLancamento | null {
  if (original?.origem === 'import' || original?.origem === 'captura') {
    if (!iguais({ ...l, categoria: original.categoria }, original)) {
      return original.origem === 'import' ? 'importadoImutavel' : 'doPushImutavel';
    }
    return categoriaExiste(l.categoria, base) ? null : 'categoriaInvalida';
  }
  const daTransferencia = l.natureza === 'transferencia';
  const daFatura = l.natureza === 'fatura';
  if (l.origem !== 'manual' || daFatura !== (l.cartao !== null)) return 'naturezaInvalida';
  if (l.contraConta !== null && !daTransferencia) return 'naturezaInvalida';
  if (l.recorrencia !== (original?.recorrencia ?? null)) return 'recorrenciaImutavel';
  if (daFatura && !ehAFaturaDoCartao(l, base, original)) return 'cartaoInvalido';
  const daDescricao = erroDaDescricao(l.descricao);
  if (daDescricao !== null) return daDescricao;
  if (!sinalCerto(l)) return 'valorInvalido';
  if (l.status === 'realizado' && l.data > hoje) return 'realizadoFuturo';
  if (daTransferencia && l.conta === null) return 'contaInvalida';
  if (l.conta !== null && l.conta !== original?.conta && !base.contas.some((c) => c.id === l.conta && c.fluxoDeCaixa)) {
    return 'contaInvalida';
  }
  if (daTransferencia && (l.contraConta === l.conta || !base.contas.some((c) => c.id === l.contraConta))) {
    return 'contraContaInvalida';
  }
  return categoriaExiste(l.categoria, base) ? null : 'categoriaInvalida';
}

/**
 * Primeiro erro da compra [c] diante dos cadastros da casa, ou `null` se ela pode ser salva. O cartão e a
 * categoria arquivados continuam valendo na compra que já apontava para eles, e o final que saiu do cadastro, na que já
 * o tinha.
 *
 * @param original a compra como está gravada, ou `null` numa compra nova.
 */
export function validarCompra(c: Compra, base: Cadastros, original: Compra | null, hoje: Dia): ErroDaCompra | null {
  const estornoInvalido = c.estornadaEm !== null && c.estornadaEm < c.data;
  if (original?.origem === 'captura') {
    const { categoria, estornadaEm, foraDaMedia } = original;
    if (!iguais({ ...c, categoria, estornadaEm, foraDaMedia }, original)) return 'origemInvalida';
    if (estornoInvalido) return 'estornoAntesDaCompra';
    return categoriaExiste(c.categoria, base) ? null : 'categoriaInvalida';
  }
  if (c.origem !== 'manual' || (original !== null && original.origem !== 'manual')) return 'origemInvalida';
  const daDescricao = erroDaDescricao(c.descricao);
  if (daDescricao !== null) return daDescricao;
  if (c.valorCentavos >= 0) return 'valorInvalido';
  // A feita com a data que já tinha vale: o aparelho de outro fuso pode ainda não ter chegado ao dia dela.
  const jaTinhaADataFeita = original !== null && !original.prevista && c.data === original.data;
  if (!c.prevista && c.data > hoje && !jaTinhaADataFeita) return 'realizadaFutura';
  if (!parcelasValidas(c.parcelas) || c.parcelas > -c.valorCentavos) return 'parcelasInvalidas';
  const cartao = base.cartoes.find((k) => k.id === c.cartao && (!k.arquivada || k.id === original?.cartao));
  if (cartao === undefined) return 'cartaoInvalido';
  const jaTinha = c.cartao === original?.cartao && c.final === original.final;
  if (c.final !== null && !cartao.finais.includes(c.final) && !jaTinha) return 'finalInvalido';
  if (c.prevista && c.estornadaEm !== null) return 'previstaEstornada';
  if (estornoInvalido) return 'estornoAntesDaCompra';
  return categoriaExiste(c.categoria, base) ? null : 'categoriaInvalida';
}

export function parcelasValidas(parcelas: number): boolean {
  return Number.isInteger(parcelas) && parcelas >= 1 && parcelas <= PARCELAS_MAX;
}

/** Erro da descrição, que já chega sem espaço nas pontas, ou `null` se ela vale. */
export function erroDaDescricao(descricao: string): ErroDaDescricao | null {
  if (descricao.trim() === '') return 'descricaoVazia';
  return descricao.length > DESCRICAO_MAX ? 'descricaoLonga' : null;
}

/** Se o valor tem o sinal da natureza. O da transferência pode ter os dois. */
export function sinalCerto({ natureza, valorCentavos }: Pick<Lancamento, 'natureza' | 'valorCentavos'>): boolean {
  switch (natureza) {
    case 'receita':
      return valorCentavos > 0;
    case 'despesa':
    case 'fatura':
      return valorCentavos < 0;
    case 'transferencia':
      return valorCentavos !== 0;
  }
}

/**
 * O cartão da fatura é da casa, arquivado ou não, o id é o da fatura dele num mês e a conta é a de débito do
 * cartão, ou a que a fatura gravada já tinha.
 */
function ehAFaturaDoCartao(l: Lancamento, { cartoes }: Cadastros, original: Lancamento | null): boolean {
  const cartao = cartoes.find((c) => c.id === l.cartao);
  if (cartao === undefined || mesDaGravada(l) === null) return false;
  return l.conta === cartao.contaDebito || (original !== null && l.conta === original.conta);
}

export function categoriaExiste(id: string | null, { categorias }: Pick<Casa, 'categorias'>): boolean {
  return id === null || categorias.some((c) => c.id === id);
}

/** Se os dois têm os mesmos campos com os mesmos valores. */
export function iguais<T extends Lancamento | Compra>(a: T, b: T): boolean {
  const campos = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof T>;
  return [...campos].every((campo) => a[campo] === b[campo]);
}
