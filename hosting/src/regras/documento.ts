import type { Compra, Lancamento } from './modelos.ts';

/*
 * Os documentos do Firestore, com os campos que `firestore.rules` aceita. O id não vai, porque é o do
 * documento, e o campo `null` também não: gravado inteiro, o documento perde o que foi tirado.
 */

type Valor = string | number;
export type Documento = Record<string, Valor>;

export function documentoDoLancamento({ id: _, ...campos }: Lancamento): Documento {
  return semVazios(campos);
}

export function documentoDaCompra({ id: _, ...campos }: Compra): Documento {
  return semVazios(campos);
}

function semVazios(campos: Record<string, Valor | null>): Documento {
  return Object.fromEntries(Object.entries(campos).filter((par): par is [string, Valor] => par[1] !== null));
}
