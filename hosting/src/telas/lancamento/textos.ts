import { type Dia, maisMeses } from '../../regras/dias.ts';
import { diaNaFatura, itensDe, mesDaCompra, vencimento } from '../../regras/faturas.ts';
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

/** "final 1111", como o banco escreve. */
export const textoDoFinal = (final: string) => `final ${final}`;

/** Tudo o que o toque no [lugar] preenche além do nome: o tipo, a conta ou o cartão com o final e a categoria. */
export function textoDoLugar({ natureza, conta, para, cartao, final, categoria }: LugarConhecido, nomes: Nomes): string {
  const daConta = conta === null ? null : nomes.conta(conta);
  const forma = para === null ? (daConta ?? nomes.cartao(cartao)) : `${daConta} → ${nomes.conta(para)}`;
  const doFinal = final === null ? null : textoDoFinal(final);
  return [TEXTO_DO_TIPO[natureza ?? 'cartao'], forma, doFinal, nomes.categoria(categoria)].filter((parte) => parte !== null).join(' · ');
}

/** A fatura em que a compra do dia [data] cai, ou as da primeira e da última parcela. */
export function textoDasParcelas(cartao: Cartao, data: Dia, parcelas: number): string {
  const primeira = mesDaCompra(cartao, data);
  const venceEm = (i: number) => diaMesEAno(vencimento(cartao, maisMeses(primeira, i)));
  if (parcelas === 1) return `Entra na fatura que vence em ${venceEm(0)}.`;
  return `Uma parcela em cada fatura, de ${venceEm(0)} a ${venceEm(parcelas - 1)}.`;
}

/** A fatura em que a [compra] salva caiu, quando não é a que está aberta [hoje]: a lista das abertas não a mostra. */
export function textoDeOndeCaiu(compra: Compra, cartao: Cartao, hoje: Dia): string | null {
  const mes = mesDaCompra(cartao, diaNaFatura(compra, hoje));
  if (mes === mesDaCompra(cartao, hoje)) return null;
  const oQue = compra.parcelas > 1 ? 'A primeira parcela' : compra.prevista ? 'A compra prevista' : 'A compra';
  return `${oQue} está na fatura ${cartao.nome} que vence em ${diaMesEAno(vencimento(cartao, mes))}.`;
}

/** O que o estorno da [compra] faz nas faturas do [cartao], ou `null` se ele é de antes dela. */
export function textoDoEstorno(compra: Compra, cartao: Cartao): string | null {
  if (compra.estornadaEm === null || compra.estornadaEm < compra.data) return null;
  const credito = itensDe(compra, cartao).find(({ item }) => item.situacao === 'credito');
  if (credito === undefined) return 'A compra fica riscada e sai da soma da fatura.';
  const venceEm = diaMesEAno(vencimento(cartao, credito.mes));
  return `A fatura da compra já tinha fechado nesse dia: o crédito de ${reais(credito.item.valorCentavos)} entra na que vence em ${venceEm}.`;
}
