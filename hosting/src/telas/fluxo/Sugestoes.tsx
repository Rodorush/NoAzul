import type { SugestaoNaTela } from './sugestoes.ts';
import { textoDasSugestoes } from './textos.ts';

type PropsDaFaixa = {
  sugestoes: ReadonlyMap<string, SugestaoNaTela>;
  /** Os ids que esperam o servidor. */
  gravando: ReadonlySet<string>;
  disabled?: boolean;
  aoAceitar: (sugestoes: SugestaoNaTela[]) => void;
};

/** Quantas sugestões estão à vista, com o botão que aceita todas. Com uma só, basta o botão dela. */
export function FaixaDeSugestoes({ sugestoes, gravando, disabled = false, aoAceitar }: PropsDaFaixa) {
  if (sugestoes.size < 2) return null;
  const todasIndo = [...sugestoes.keys()].every((id) => gravando.has(id));
  return (
    <div className="faixa">
      <span>{textoDasSugestoes(sugestoes.size)}</span>
      <button type="button" className="discreto" disabled={disabled || todasIndo} onClick={() => aoAceitar([...sugestoes.values()])}>
        {todasIndo ? 'Aceitando…' : 'Aceitar todas'}
      </button>
    </div>
  );
}
