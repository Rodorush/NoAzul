import { type Auth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { codigoDoErro } from '../registro.ts';

/** O que impediu o login, para a tela dizer o que fazer. */
export type FalhaDeLogin = 'janelaBloqueada' | 'semConexao' | 'erro';

/** Abre a janela do Google, sempre com a escolha da conta. Quem troca de tela é o usuário observado. */
export async function entrarComGoogle(auth: Auth): Promise<void> {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(auth, google);
}

export const sair = (auth: Auth): Promise<void> => signOut(auth);

/**
 * A falha que a tela mostra, ou `null` quando foi o usuário que desistiu.
 *
 * @param conectado se o navegador tem rede. Sem ela, a janela do Google nem carrega, e o Firebase devolve um
 * erro interno, que não diz a causa.
 */
export function falhaDoLogin(erro: unknown, conectado: boolean): FalhaDeLogin | null {
  switch (codigoDoErro(erro)) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return null;
    case 'auth/popup-blocked':
      return 'janelaBloqueada';
    case 'auth/network-request-failed':
      return 'semConexao';
    default:
      return conectado ? 'erro' : 'semConexao';
  }
}
