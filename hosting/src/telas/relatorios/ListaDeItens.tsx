import { reais } from '../formatos.ts';
import type { ItemNaTela } from './textos.ts';

/** Os lançamentos e as compras que formam um valor do relatório. O que não tem id não se abre. */
export function ListaDeItens({ itens, aoAbrirItem }: { itens: ItemNaTela[]; aoAbrirItem: (id: string) => void }) {
  return (
    <ul className="compras">
      {itens.map(({ chave, id, nome, detalhe, valorCentavos }) => (
        <li key={chave} onClick={() => id !== null && aoAbrirItem(id)}>
          <div>
            {id === null ? (
              nome
            ) : (
              <button type="button" className="abrir" aria-haspopup="dialog">
                {nome}
              </button>
            )}
            <small>{detalhe}</small>
          </div>
          <span className="numero">{reais(valorCentavos)}</span>
        </li>
      ))}
    </ul>
  );
}
