import { type Dia, maisMeses } from '../../regras/dias.ts';
import { itensDe, mesDaCompra, vencimento } from '../../regras/faturas.ts';
import type { LugarConhecido } from '../../regras/lugaresConhecidos.ts';
import type { Cartao, Compra } from '../../regras/modelos.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { diaMesEAno, reais } from '../formatos.ts';

/* Os textos do formulário do lançamento e da compra, com as palavras do app (`strings.xml`). */

/** O tipo no formulário: a natureza do lançamento, ou `cartao`, que faz dele uma compra. */
export const TEXTO_DO_TIPO = {
  despesa: 'Despesa',
  receita: 'Receita',
  transferencia: 'Transferência',
  cartao: 'Cartão',
  fatura: 'Fatura',
};

/** Tudo o que o toque no [lugar] preenche além do nome: o tipo, a conta ou o cartão e a categoria. */
export function textoDoLugar({ natureza, conta, para, cartao, categoria }: LugarConhecido, nomes: Nomes): string {
  const daConta = conta === null ? null : nomes.conta(conta);
  const forma = para === null ? (daConta ?? nomes.cartao(cartao)) : `${daConta} → ${nomes.conta(para)}`;
  return [TEXTO_DO_TIPO[natureza ?? 'cartao'], forma, nomes.categoria(categoria)].filter((parte) => parte !== null).join(' · ');
}

/** A fatura em que a compra do dia [data] cai, ou as da primeira e da última parcela. */
export function textoDasParcelas(cartao: Cartao, data: Dia, parcelas: number): string {
  const primeira = mesDaCompra(cartao, data);
  const venceEm = (i: number) => diaMesEAno(vencimento(cartao, maisMeses(primeira, i)));
  if (parcelas === 1) return `Entra na fatura que vence em ${venceEm(0)}.`;
  return `Uma parcela em cada fatura, de ${venceEm(0)} a ${venceEm(parcelas - 1)}.`;
}

/** O que o estorno da [compra] faz nas faturas do [cartao], ou `null` se ele é de antes dela. */
export function textoDoEstorno(compra: Compra, cartao: Cartao): string | null {
  if (compra.estornadaEm === null || compra.estornadaEm < compra.data) return null;
  const credito = itensDe(compra, cartao).find(({ item }) => item.situacao === 'credito');
  if (credito === undefined) return 'A compra fica riscada e sai da soma da fatura.';
  const venceEm = diaMesEAno(vencimento(cartao, credito.mes));
  return `A fatura da compra já tinha fechado nesse dia: o crédito de ${reais(credito.item.valorCentavos)} entra na que vence em ${venceEm}.`;
}
