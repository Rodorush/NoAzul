import type { SugestaoNaTela } from './sugestoes.ts';
import { textoDasSugestoes } from './textos.ts';

type PropsDoBotao = { nome: string; disabled?: boolean; className?: string; aoAceitar: () => void };

/** A categoria sugerida, "Transporte › Uber?", num botão que a aceita. */
export function BotaoDaSugestao({ nome, disabled, className = '', aoAceitar }: PropsDoBotao) {
  return (
    <button
      type="button"
      className={`discreto sugestao ${className}`}
      aria-label={`Aceitar a categoria sugerida: ${nome}`}
      disabled={disabled}
      onClick={(e) => {
        // A linha em que ele fica se abre com o clique.
        e.stopPropagation();
        aoAceitar();
      }}
    >
      {nome}?
    </button>
  );
}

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
