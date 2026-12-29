import type { FalhaDeLogin } from '../sessao/login.ts';
import { VERSAO } from '../versao.ts';

const TEXTO_DA_FALHA: Record<FalhaDeLogin, string> = {
  janelaBloqueada: 'O navegador bloqueou a janela do Google. Libere as janelas deste endereço e tente de novo.',
  semConexao: 'Sem conexão. Confira a internet e tente de novo.',
  erro: 'Não foi possível entrar. Tente de novo.',
};

type Props = { entrando: boolean; falha: FalhaDeLogin | null; aoEntrar: () => void };

export function Login({ entrando, falha, aoEntrar }: Props) {
  return (
    <main className="login">
      <img src="/icone.svg" alt="" width="72" height="72" />
      <h1>No Azul</h1>
      <p>Fluxo de caixa da casa</p>
      <button type="button" onClick={aoEntrar}>
        Entrar com Google
      </button>
      <p role="status">{entrando && 'Continue na janela do Google.'}</p>
      {falha && (
        <p role="alert" className="erro">
          {TEXTO_DA_FALHA[falha]}
        </p>
      )}
      <small>versão {VERSAO}</small>
    </main>
  );
}
