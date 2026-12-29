import type { ReactNode } from 'react';
import type { Usuario } from '../sessao/situacao.ts';
import { VERSAO } from '../versao.ts';

type Props = {
  usuario?: Usuario | null;
  aoSair?: () => void;
  /** O menu das telas, com a casa aberta. */
  menu?: ReactNode;
  children: ReactNode;
};

/** O cabeçalho com o nome e a versão da página, quem está logado e o Sair, em volta da tela da vez. */
export function Moldura({ usuario, aoSair, menu, children }: Props) {
  return (
    <>
      <header className="cabecalho">
        <div>
          <h1>No Azul</h1>
          <small>versão {VERSAO}</small>
        </div>
        {menu}
        {usuario && (
          <div className="sessao">
            {/* Na tela estreita, só o nome. */}
            <span>
              {usuario.nome && <span className="larga">Conectado como </span>}
              {usuario.nome || 'Conectado'}
            </span>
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
