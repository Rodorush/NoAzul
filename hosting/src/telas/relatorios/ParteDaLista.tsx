import { reais } from '../formatos.ts';
import { ListaDeItens } from './ListaDeItens.tsx';
import type { ItemNaTela } from './textos.ts';

type Props = {
  /** O da subcategoria, ou `null` quando a parte é a categoria toda, e o valor dela já está em cima. */
  nome: string | null;
  valorCentavos: number;
  /** A classe da cor do valor. */
  cor?: string;
  /** O que vem embaixo do valor, como a média, ou `null`. */
  detalhe: string | null;
  itens: ItemNaTela[];
  aoAbrirItem: (id: string) => void;
};

/** Uma subcategoria dentro do painel de uma categoria, com o que ela tem no mês à vista. */
export function ParteDaLista({ nome, valorCentavos, cor, detalhe, itens, aoAbrirItem }: Props) {
  return (
    <div role="group" aria-label={nome ?? 'Lançamentos'} className="parte">
      <div className="daParte">
        <h3>{nome ?? 'Lançamentos'}</h3>
        {nome !== null && <strong className={cor === undefined ? 'numero' : `numero ${cor}`}>{reais(valorCentavos)}</strong>}
        {nome !== null && detalhe && <small>{detalhe}</small>}
      </div>
      {itens.length === 0 && <p className="fraco">Nada neste mês.</p>}
      <ListaDeItens itens={itens} aoAbrirItem={aoAbrirItem} />
    </div>
  );
}
