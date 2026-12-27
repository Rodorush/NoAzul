import type { Ancora, Compra, Lancamento } from './modelos.ts';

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

export function documentoDaAncora(ancora: Ancora): Documento {
  return semVazios(ancora);
}

/** O id da âncora junta a conta e a data: conferir de novo no mesmo dia troca a daquele dia. */
export function idDaAncora({ conta, data }: Ancora): string {
  return conta === null ? `caixa-${data}` : `conta-${conta}-${data}`;
}

function semVazios(campos: Record<string, Valor | null>): Documento {
  return Object.fromEntries(Object.entries(campos).filter((par): par is [string, Valor] => par[1] !== null));
}
