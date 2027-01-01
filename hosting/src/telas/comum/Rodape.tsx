import type { ReactNode } from 'react';

type Props = {
  /** O que impediu a última tentativa, ou `null`. */
  erro: string | null;
  /** Os botões. */
  children: ReactNode;
};

/** O fim do painel que grava, sempre à vista: a recusa logo acima dos botões, qualquer que seja a rolagem. */
export function Rodape({ erro, children }: Props) {
  return (
    <footer className="acoes">
      <p role="alert" className="erro">
        {erro}
      </p>
      {children}
    </footer>
  );
}
