import type { ReactNode } from 'react';
import type { Usuario } from '../sessao/situacao.ts';

type Props = { usuario?: Usuario | null; aoSair?: () => void; children: ReactNode };

/** O cabeçalho com o nome da página, quem está logado e o Sair, em volta da tela da vez. */
export function Moldura({ usuario, aoSair, children }: Props) {
  return (
    <>
      <header className="cabecalho">
        <h1>No Azul</h1>
        {usuario && (
          <div className="sessao">
            <span>{usuario.nome ? `Conectado como ${usuario.nome}` : 'Conectado'}</span>
            <button type="button" className="discreto" onClick={aoSair}>
              Sair
            </button>
          </div>
        )}
      </header>
      <main>{children}</main>
    </>
  );
}
