import { descricao } from './lancar.js';
import { nomeComparavel } from './valor.js';

/** A compra da casa, com os campos que o estorno usa. */
export interface Compra {
  id: string;
  /** O dia da compra, como "AAAA-MM-DD". */
  data: string;
  descricao: string;
  /** A compra inteira, negativa, mesmo na parcelada. */
  valorCentavos: number;
  /** O dia do estorno, na compra que já foi estornada. */
  estornadaEm?: string;
  /** A compra que o banco ainda não cobrou, e por isso não tem o que estornar. */
  prevista?: boolean;
}

/**
 * A compra que o estorno da [loja] desfaz: a de mesmo valor e mesma loja, de até o [dia] do estorno, que
 * ainda não foi estornada nem é prevista. Entre duas iguais, vale a mais recente e, no mesmo dia, a de id menor. `null`
 * sem nenhuma: é um estorno parcial, uma compra que o app não tem ou um dinheiro que não veio do cartão.
 *
 * @param compras as compras do cartão do aviso.
 * @param valorCentavos o valor do estorno, positivo.
 */
export function compraDoEstorno(compras: Compra[], loja: string, valorCentavos: number, dia: string): Compra | null {
  const nome = nomeComparavel(descricao(loja, ''));
  const candidatas = compras.filter((c) =>
    c.valorCentavos === -valorCentavos && !c.estornadaEm && !c.prevista && c.data <= dia && nomeComparavel(c.descricao) === nome);
  return candidatas.reduce<Compra | null>((a, c) =>
    (!a || c.data > a.data || (c.data === a.data && c.id < a.id) ? c : a), null);
}
