import type { Compra, Lancamento, NomeDeLugar } from './modelos.ts';
import { lugarDe } from './sugestaoDeCategoria.ts';

/** O tamanho máximo do nome, que a regra do Firestore também confere. */
export const NOME_DO_LUGAR_MAX = 60;

/** O nome que o casal deu a cada lugar, pela chave dele ([lugarDe]). */
export type NomesPorLugar = ReadonlyMap<string, string>;

/** O que diz de que lugar é um lançamento ou uma compra. A compra não tem a natureza. */
export type DoLugar = Pick<Compra, 'descricao' | 'origem'> & Partial<Pick<Lancamento, 'natureza'>>;

/**
 * O que se grava no lugar [lugar], no documento [id].
 *
 * @property nome `null` tira o nome que havia, e volta o texto do banco.
 */
export type MudancaDeNome = { id: string; lugar: string; nome: string | null };

export function nomesPorLugar(nomes: readonly NomeDeLugar[]): NomesPorLugar {
  return new Map(nomes.map(({ lugar, nome }) => [lugar, nome]));
}

/**
 * Se o lugar do [item] pode ter um nome dado pelo casal: só o que veio do push, em que o texto é do banco. A
 * transferência é entre contas da casa, e a fatura é do cartão.
 */
export function aceitaNome({ origem, natureza }: DoLugar): boolean {
  return origem === 'captura' && natureza !== 'transferencia' && natureza !== 'fatura';
}

/** O nome que o casal deu ao lugar do [item], ou `null` quando vale o texto dele. */
export function nomeDado(nomes: NomesPorLugar, item: DoLugar): string | null {
  return aceitaNome(item) ? (nomes.get(lugarDe(item.descricao)) ?? null) : null;
}

/**
 * O que gravar com o nome [digitado] no formulário do [item], ou `null` quando nada muda. O vazio e o texto do banco
 * tiram o nome.
 *
 * @param semResposta uma gravação ficou sem resposta, e o servidor pode ter um nome que os [nomes] ainda não têm. Aí o
 * digitado vai sempre.
 */
export function mudancaDeNome(nomes: NomesPorLugar, item: DoLugar, digitado: string, semResposta = false): MudancaDeNome | null {
  const nome = nomeNovo(item, digitado);
  if (!semResposta && nome === nomeDado(nomes, item)) return null;
  const lugar = lugarDe(item.descricao);
  return { id: idDoLugar(lugar), lugar, nome };
}

/** Se o nome [digitado] passa do limite. O texto do banco, que pode ser maior, não é um nome. */
export function nomeLongo(item: DoLugar, digitado: string): boolean {
  return (nomeNovo(item, digitado)?.length ?? 0) > NOME_DO_LUGAR_MAX;
}

function nomeNovo({ descricao }: DoLugar, digitado: string): string | null {
  const nome = digitado.trim();
  return nome === '' || nome === descricao.trim() ? null : nome;
}

/**
 * O id do documento do [lugar]: a chave em base64 de URL, porque ela pode ter uma "/", que o Firestore não aceita. O
 * mesmo lugar tem sempre o mesmo id, e por isso um nome só.
 */
function idDoLugar(lugar: string): string {
  const bytes = String.fromCharCode(...new TextEncoder().encode(lugar));
  return btoa(bytes).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
