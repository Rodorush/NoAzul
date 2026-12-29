/** Posta no build pelo `vite.config.ts`. */
declare const __VERSAO__: string;

/** A versão desta página: a tag do git sem o "v" ou, num build entre duas versões, a última tag e o commit. */
export const VERSAO = __VERSAO__;

/**
 * A versão da página que está no ar, que a publicação grava em `versao.json`, ou `null` sem resposta que se leia, como
 * sem internet. A falha não é notícia: ela só adia o aviso.
 */
export async function versaoNoAr(): Promise<string | null> {
  try {
    const resposta = await fetch('/versao.json', { cache: 'no-store' });
    const corpo = (await resposta.json()) as { versao?: unknown } | null;
    return resposta.ok && typeof corpo?.versao === 'string' ? corpo.versao : null;
  } catch {
    return null;
  }
}
