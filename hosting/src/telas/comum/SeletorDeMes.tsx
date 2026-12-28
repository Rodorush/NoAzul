import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { type Mes, maisMeses } from '../../regras/dias.ts';
import { mesPorExtenso } from '../formatos.ts';

type Props = { mes: Mes; aoMudar: Dispatch<SetStateAction<Mes>>; children?: ReactNode };

/** O mês à vista, com as setas para o anterior e o próximo. */
export function SeletorDeMes({ mes, aoMudar, children }: Props) {
  return (
    <div className="mes">
      <button type="button" className="seta" aria-label="Mês anterior" onClick={() => aoMudar((m) => maisMeses(m, -1))}>
        ‹
      </button>
      <h2 aria-live="polite">{mesPorExtenso(mes)}</h2>
      <button type="button" className="seta" aria-label="Próximo mês" onClick={() => aoMudar((m) => maisMeses(m, 1))}>
        ›
      </button>
      {children}
    </div>
  );
}
