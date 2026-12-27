import type { FalhaDeLogin } from './login.ts';

/** Quem está logado. O e-mail fica de fora de propósito, para não aparecer em tela nem em log. */
export type Usuario = { uid: string; nome: string | null };

/** Uma etapa que espera o servidor. */
export type Etapa = 'esperando' | 'semConexao' | 'erro';

/** O que a página sabe da sessão, na ordem em que descobre. */
export type Sessao = {
  /** A ligação com o Firebase, sem a qual não há login. */
  firebase: Etapa | 'pronto';
  /** `undefined` até o Firebase dizer se há login salvo, e `null` sem login. */
  usuario: Usuario | null | undefined;
  login: 'parado' | 'entrando' | FalhaDeLogin;
  /** `hid` é `null` quando o servidor respondeu que o usuário não está em nenhuma casa. */
  casa: Etapa | { hid: string | null };
};

export const SESSAO_INICIAL: Sessao = {
  firebase: 'esperando',
  usuario: undefined,
  login: 'parado',
  casa: 'esperando',
};

export type Tela =
  | { nome: 'carregando' }
  | { nome: 'login'; entrando: boolean; falha: FalhaDeLogin | null }
  /** A etapa que falhou. Com `usuario`, dá para sair da conta. */
  | { nome: 'falha'; motivo: 'semConexao' | 'erro'; usuario: Usuario | null }
  | { nome: 'semCasa'; usuario: Usuario }
  | { nome: 'casa'; usuario: Usuario; hid: string };

/** A tela da [sessao]. "Sem casa" só sai da resposta do servidor, nunca da falta dela. */
export function telaDe({ firebase, usuario, login, casa }: Sessao): Tela {
  if (firebase === 'semConexao' || firebase === 'erro') return { nome: 'falha', motivo: firebase, usuario: null };
  if (firebase === 'esperando' || usuario === undefined) return { nome: 'carregando' };
  if (usuario === null) {
    const falha = login === 'parado' || login === 'entrando' ? null : login;
    return { nome: 'login', entrando: login === 'entrando', falha };
  }
  if (casa === 'esperando') return { nome: 'carregando' };
  if (casa === 'semConexao' || casa === 'erro') return { nome: 'falha', motivo: casa, usuario };
  return casa.hid === null ? { nome: 'semCasa', usuario } : { nome: 'casa', usuario, hid: casa.hid };
}
