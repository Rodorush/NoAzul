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
