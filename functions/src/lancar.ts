import type { Aviso, Cartao, Conta } from './tipos.js';

/** Tamanho máximo da descrição, como na regra do Firestore. */
const DESCRICAO_MAX = 200;

/** Por que o aviso reconhecido não achou onde cair. */
export type SemCadastro =
  | 'semCartao'
  | 'cartaoAmbiguo'
  | 'semConta'
  | 'contaAmbigua'
  | 'contaForaDoFluxo'
  /** É um Pix de uma pessoa da casa que tem mais de uma conta corrente, e o outro banco não avisou. */
  | 'contraContaAmbigua'
  /** É um saque, e a casa não tem a conta Dinheiro, a conta corrente sem banco, ou tem mais de uma. */
  | 'semContaDinheiro'
  /** É um estorno, e nenhuma compra do cartão tem a loja e o valor dele. */
  | 'semCompra';

/** O documento que o aviso vira, ou o motivo de ele não virar nada ainda. */
export type Lancamento =
  | { colecao: 'purchases' | 'transactions'; id: string; dados: Record<string, string | number> }
  | { semCadastro: SemCadastro };

/** O dia do aviso no fuso de Brasília, como "AAAA-MM-DD". */
export function diaDe(instante: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instante);
}

/** A descrição sem espaço a mais e no tamanho da regra, ou o [padrao] se ela é vazia. */
export function descricao(texto: string, padrao: string): string {
  const limpa = texto.trim().replace(/\s+/g, ' ');
  return (limpa || padrao).slice(0, DESCRICAO_MAX);
}

/**
 * O cartão ativo do banco. Com o final no aviso, é o que tem esse final entre os dele. Sem o final, como
 * no Mercado Pago, é o único cartão ativo do banco.
 */
export function cartaoDo(banco: string, final: string | undefined, cartoes: Cartao[]): Cartao | SemCadastro {
  const doBanco = cartoes.filter((k) => !k.arquivada && k.banco === banco);
  const candidatos = final ? doBanco.filter((k) => k.finais.includes(final)) : doBanco;
  if (candidatos.length === 1) return candidatos[0];
  return candidatos.length === 0 ? 'semCartao' : 'cartaoAmbiguo';
}

/** A conta corrente ativa do banco, que tem de estar no fluxo de caixa: a conta fora dele não paga despesa. */
export function contaDo(banco: string, contas: Conta[]): Conta | SemCadastro {
  const doBanco = contas.filter((c) => !c.arquivada && c.tipo === 'caixa' && c.banco === banco);
  const noFluxo = doBanco.filter((c) => c.fluxoDeCaixa);
  if (noFluxo.length === 1) return noFluxo[0];
  if (noFluxo.length > 1) return 'contaAmbigua';
  return doBanco.length === 0 ? 'semConta' : 'contaForaDoFluxo';
}

/**
 * Onde cai o cashback do banco: na subconta ativa marcada para ele, dentro de uma conta corrente ativa do banco. Com
 * uma marcada em cada corrente, vale a da que está no fluxo de caixa. A subconta pode estar fora dele. Sem nenhuma, o
 * cashback cai na conta corrente.
 */
export function contaDoCashback(banco: string, contas: Conta[]): Conta | SemCadastro {
  const maes = new Map(contas.filter((c) => !c.arquivada && c.tipo === 'caixa' && c.banco === banco).map((c) => [c.id, c]));
  const marcadas = contas.filter((c) => !c.arquivada && c.recebeCashback && c.mae !== undefined && maes.has(c.mae));
  const daMaeNoFluxo = marcadas.filter((c) => maes.get(c.mae!)?.fluxoDeCaixa);
  const candidatas = daMaeNoFluxo.length > 0 ? daMaeNoFluxo : marcadas;
  if (candidatas.length === 1) return candidatas[0];
  return candidatas.length === 0 ? contaDo(banco, contas) : 'contaAmbigua';
}

/**
 * O documento que o [aviso] da captura [captura] vira, com os campos que a regra do Firestore aceita.
 * A compra no crédito vai para `purchases`, à vista, com o final que o aviso diz ou, sem ele, o único do cartão. O
 * resto vai para `transactions`, realizado. O id é `cap-{captura}`, para a mesma captura nunca gravar dois. O estorno
 * não passa por aqui, porque marca a compra que já existe (`estorno.ts`), nem o saque, que é transferência
 * (`transferencia.ts`).
 */
export function lancar(
  captura: string,
  banco: string,
  aviso: Exclude<Aviso, { tipo: 'estorno' | 'saque' }>,
  postedAt: Date,
  contas: Conta[],
  cartoes: Cartao[],
): Lancamento {
  const id = `cap-${captura}`;
  const data = diaDe(postedAt);
  if (aviso.tipo === 'credito') {
    const cartao = cartaoDo(banco, aviso.final, cartoes);
    if (typeof cartao === 'string') return { semCadastro: cartao };
    const final = aviso.final ?? (cartao.finais.length === 1 ? cartao.finais[0] : undefined);
    return {
      colecao: 'purchases',
      id,
      dados: {
        cartao: cartao.id,
        ...(final !== undefined && { final }),
        data,
        descricao: descricao(aviso.estabelecimento, 'Compra'),
        valorCentavos: -aviso.valorCentavos,
        parcelas: 1,
        origem: 'captura',
        captura,
      },
    };
  }
  const cashback = aviso.tipo === 'cashback';
  const conta = cashback ? contaDoCashback(banco, contas) : contaDo(banco, contas);
  if (typeof conta === 'string') return { semCadastro: conta };
  const entrada = cashback || aviso.tipo === 'entrada';
  const texto = aviso.tipo === 'debito' ? aviso.estabelecimento : aviso.descricao;
  return {
    colecao: 'transactions',
    id,
    dados: {
      data,
      descricao: descricao(texto, entrada ? 'Entrada' : 'Saída'),
      valorCentavos: entrada ? aviso.valorCentavos : -aviso.valorCentavos,
      status: 'realizado',
      natureza: entrada ? 'receita' : 'despesa',
      origem: 'captura',
      conta: conta.id,
      captura,
    },
  };
}
