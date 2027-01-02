import type { Item } from '../../casa/gravacao.ts';
import type { Dia } from '../../regras/dias.ts';
import { centavosDe, paraEditar } from '../../regras/dinheiro.ts';
import { faltaOFinal, finaisParaEscolher, finalDaCompra, SEM_FINAL } from '../../regras/finalDoCartao.ts';
import type { Cartao, Casa, Compra, Lancamento } from '../../regras/modelos.ts';
import { deEPara, transferencia } from '../../regras/transferencia.ts';
import { parcelasValidas } from '../../regras/validacao.ts';
import type { Opcao } from '../comum/campos.tsx';
import { dataValida } from '../comum/datas.ts';

/* O formulário do lançamento e da compra no cartão, sem a tela: o que cada campo guarda e o que sai dele. */

/** O tipo no formulário: a natureza do lançamento, ou `cartao`, que faz dele uma compra. */
export type Tipo = Lancamento['natureza'] | 'cartao';

/**
 * Os campos como estão na tela. Os vazios são `''`.
 *
 * @property final um dos finais do cartão, [SEM_FINAL] ou `''`, até ser escolhido. O campo só aparece se há o que escolher
 * ([opcoesDeFinal]).
 * @property status `null` até ser escolhido: no lançamento e na compra novos, ele segue a data.
 * @property valorConfirmado só vale no previsto. Ele fica como foi escolhido se o status vai e volta.
 * @property foraDaMedia só vale na compra à vista, e também fica como foi escolhido se as parcelas vão e voltam.
 */
export type Campos = {
  tipo: Tipo;
  valor: string;
  data: string;
  descricao: string;
  status: Lancamento['status'] | null;
  conta: string;
  categoria: string;
  de: string;
  para: string;
  cartao: string;
  final: string;
  parcelas: string;
  estornadaEm: string | null;
  foraDaMedia: boolean;
  valorConfirmado: boolean;
};

const VAZIOS: Campos = {
  tipo: 'despesa',
  valor: '',
  data: '',
  descricao: '',
  status: null,
  conta: '',
  categoria: '',
  de: '',
  para: '',
  cartao: '',
  final: '',
  parcelas: '1',
  estornadaEm: null,
  foraDaMedia: false,
  valorConfirmado: false,
};

/** Os campos do lançamento novo, com os [iniciais] de quem o abre. O resto começa vazio. */
export function camposNovos(iniciais: Partial<Campos>): Campos {
  return { ...VAZIOS, ...iniciais };
}

/** Os campos de um lançamento ou de uma compra como estão gravados. */
export function camposDe({ parte, valor: v }: Item): Campos {
  const comuns = { ...VAZIOS, valor: paraEditar(v.valorCentavos), data: v.data, descricao: v.descricao, categoria: v.categoria ?? '' };
  if (parte === 'compras') {
    const { cartao, parcelas, estornadaEm, foraDaMedia } = v;
    const status = v.prevista ? 'previsto' : 'realizado';
    return { ...comuns, tipo: 'cartao', status, cartao, final: v.final ?? SEM_FINAL, parcelas: String(parcelas), estornadaEm, foraDaMedia };
  }
  const pontas = v.natureza === 'transferencia' ? deEPara(v) : { de: null, para: null };
  const { natureza: tipo, status, valorConfirmado } = v;
  return { ...comuns, tipo, status, valorConfirmado, conta: v.conta ?? '', de: pontas.de ?? '', para: pontas.para ?? '' };
}

/** Troca o tipo. A conta já escolhida vira a origem da transferência. */
export function comTipo(campos: Campos, tipo: Tipo): Campos {
  return { ...campos, tipo, de: tipo === 'transferencia' && campos.de === '' ? campos.conta : campos.de };
}

/** O status escolhido ou, sem escolha, o da data: o futuro é previsto. */
export function statusDe({ status, data }: Campos, hoje: Dia): Lancamento['status'] {
  return status ?? (data > hoje ? 'previsto' : 'realizado');
}

/** Se no [item] só a categoria muda, e na compra também o estorno e a marca da média: ele veio da planilha ou do push. */
export function soCategoria(item: Item | null): boolean {
  return item !== null && item.valor.origem !== 'manual';
}

/** As parcelas digitadas, ou `null` se não valem. */
export function parcelasDe({ parcelas }: Campos): number | null {
  const limpas = parcelas.trim();
  return /^\d+$/.test(limpas) && parcelasValidas(Number(limpas)) ? Number(limpas) : null;
}

/** O final gravado na compra [original], ou [SEM_FINAL]. `null` na compra nova e fora do cartão dela. */
function finalGravado({ cartao }: Campos, original: Item | null): string | null {
  return original?.parte === 'compras' && original.valor.cartao === cartao ? (original.valor.final ?? SEM_FINAL) : null;
}

/**
 * Os finais entre os quais o casal escolhe, e a opção de nenhum deles. Vazio quando o campo não aparece
 * ([finaisParaEscolher]).
 */
export function opcoesDeFinal(campos: Campos, original: Item | null, cartoes: readonly Cartao[]): Opcao[] {
  const cartao = cartoes.find((c) => c.id === campos.cartao);
  const finais = cartao === undefined ? [] : finaisParaEscolher(cartao, finalGravado(campos, original));
  return finais.length === 0 ? [] : [...finais.map((final) => ({ id: final, nome: final })), { id: SEM_FINAL, nome: 'Sem final' }];
}

/** Se os [campos] têm o que o Salvar precisa. O resto a validação confere ao salvar. */
export function podeSalvar(campos: Campos, original: Item | null, cartoes: readonly Cartao[]): boolean {
  if (campos.estornadaEm !== null && campos.status !== 'previsto' && !dataValida(campos.estornadaEm)) return false;
  if (soCategoria(original)) return true;
  if ((centavosDe(campos.valor) ?? 0) === 0 || campos.descricao.trim() === '' || !dataValida(campos.data)) return false;
  if (campos.tipo === 'transferencia') return campos.de !== '' && campos.para !== '' && campos.de !== campos.para;
  if (campos.tipo === 'cartao') {
    const cartao = cartoes.find((c) => c.id === campos.cartao);
    if (cartao && faltaOFinal(cartao, campos.final, finalGravado(campos, original))) return false;
    return campos.cartao !== '' && parcelasDe(campos) !== null;
  }
  return true;
}

/**
 * O que os [campos] gravam.
 *
 * @param id o do documento, que o novo já tem antes de ser salvo.
 * @param original como o item está gravado, ou `null` no novo.
 */
export function itemDe(campos: Campos, id: string, original: Item | null, { contas, cartoes }: Pick<Casa, 'contas' | 'cartoes'>, hoje: Dia): Item {
  const categoria = campos.categoria || null;
  const { estornadaEm } = campos;
  const foraDaMedia = campos.foraDaMedia && parcelasDe(campos) === 1;
  if (original !== null && soCategoria(original)) {
    return original.parte === 'compras'
      ? { parte: 'compras', valor: { ...original.valor, categoria, estornadaEm, foraDaMedia } }
      : { parte: 'lancamentos', valor: { ...original.valor, categoria } };
  }
  const centavos = centavosDe(campos.valor) ?? 0;
  const status = statusDe(campos, hoje);
  const comuns = { id, data: campos.data, descricao: campos.descricao.trim(), origem: 'manual', captura: null } as const;
  if (campos.tipo === 'cartao') {
    const cartao = cartoes.find((c) => c.id === campos.cartao);
    const prevista = status === 'previsto';
    const valor: Compra = {
      ...comuns,
      cartao: campos.cartao,
      final: cartao === undefined ? null : finalDaCompra(cartao, campos.final, finalGravado(campos, original)),
      valorCentavos: 0 - centavos,
      parcelas: parcelasDe(campos) ?? 0,
      categoria,
      // O campo do estorno some na prevista, e a marca sai com ele.
      estornadaEm: prevista ? null : estornadaEm,
      foraDaMedia,
      prevista,
    };
    return { parte: 'compras', valor };
  }
  const gravado = original?.parte === 'lancamentos' ? original.valor : null;
  const doTipo =
    campos.tipo === 'transferencia'
      ? { ...transferencia(campos.de, campos.para, centavos, contas, gravado), categoria: null }
      : {
          valorCentavos: campos.tipo === 'receita' ? centavos : 0 - centavos,
          conta: campos.conta || null,
          contraConta: null,
          categoria,
        };
  const valor: Lancamento = {
    ...comuns,
    ...doTipo,
    status,
    natureza: campos.tipo,
    recorrencia: gravado?.recorrencia ?? null,
    cartao: null,
    valorConfirmado: status === 'previsto' && campos.valorConfirmado,
  };
  return { parte: 'lancamentos', valor };
}

/** Os cartões ativos da casa, mais o [atual] se ele foi arquivado. */
export function opcoesDeCartao(cartoes: readonly Cartao[], atual: string | null): Opcao[] {
  return cartoes.filter((c) => c.id === atual || !c.arquivada);
}
