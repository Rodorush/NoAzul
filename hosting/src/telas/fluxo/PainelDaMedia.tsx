import type { ReactNode } from 'react';
import type { Compra } from '../../regras/modelos.ts';
import type { ProjecaoDaFatura } from '../../regras/projecaoDaFatura.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { reais } from '../formatos.ts';
import { SOBRE_A_MEDIA, textoDaCompra, textoDaMedia } from './textos.ts';

type Props = {
  projecao: ProjecaoDaFatura;
  nomes: Nomes;
  aoAbrirCompra: (compra: Compra) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/** As compras de onde vem a média por dia da estimativa, da maior para a menor. A que se marca para não contar sai daqui. */
export function PainelDaMedia({ projecao, nomes, aoAbrirCompra, aoFechar, children }: Props) {
  return (
    <Painel titulo="De onde vem a estimativa" ocupado={false} foraFecha aoFechar={aoFechar}>
      <p>{textoDaMedia(projecao)}</p>
      <p className="fraco">{SOBRE_A_MEDIA}</p>
      <ul className="compras">
        {projecao.media.compras.map((compra) => {
          const { nome, detalhe } = textoDaCompra(compra, nomes);
          return (
            <li key={compra.id} onClick={() => aoAbrirCompra(compra)}>
              <div>
                <button type="button" className="abrir" aria-haspopup="dialog">
                  {nome}
                </button>
                <small>{detalhe}</small>
              </div>
              <span className="numero">{reais(compra.valorCentavos)}</span>
            </li>
          );
        })}
      </ul>
      <footer className="acoes">
        <button type="button" className="discreto" onClick={aoFechar}>
          Fechar
        </button>
      </footer>
      {children}
    </Painel>
  );
}
