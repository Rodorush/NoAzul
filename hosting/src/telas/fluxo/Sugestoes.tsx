import { type ReactNode, useState } from 'react';
import { Painel } from '../comum/Painel.tsx';
import { corDoValor, diaEMes, reais } from '../formatos.ts';
import type { SugestaoNaTela } from './sugestoes.ts';
import { textoDasSugestoes } from './textos.ts';

type PropsDaFaixa = {
  sugestoes: ReadonlyMap<string, SugestaoNaTela>;
  /** Os ids que esperam o servidor. */
  gravando: ReadonlySet<string>;
  disabled?: boolean;
  aoVer: () => void;
};

/** Quantas sugestões estão à vista. O clique abre a lista delas. Com uma só, basta o botão dela. */
export function FaixaDeSugestoes({ sugestoes, gravando, disabled = false, aoVer }: PropsDaFaixa) {
  if (sugestoes.size < 2) return null;
  const todasIndo = [...sugestoes.keys()].every((id) => gravando.has(id));
  return (
    <button type="button" className="faixa" aria-haspopup="dialog" disabled={disabled || todasIndo} onClick={aoVer}>
      <span>{todasIndo ? 'Aceitando…' : textoDasSugestoes(sugestoes.size)}</span>
      <span aria-hidden="true">›</span>
    </button>
  );
}

type PropsDoPainel = {
  sugestoes: ReadonlyMap<string, SugestaoNaTela>;
  /** Os ids que esperam o servidor. */
  gravando: ReadonlySet<string>;
  /** Recebe só as marcadas. */
  aoAceitar: (marcadas: SugestaoNaTela[]) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/**
 * As categorias sugeridas, para ver do que se trata antes de aceitar. Todas abrem marcadas, e só as marcadas são
 * aceitas. A que chega com o painel aberto, ou que muda de categoria, vem desmarcada: ninguém a viu ainda.
 */
export function PainelDasSugestoes({ sugestoes, gravando, aoAceitar, aoFechar, children }: PropsDoPainel) {
  // A categoria que estava à vista ao marcar, pelo id.
  const [vistas, setVistas] = useState<ReadonlyMap<string, string>>(
    () => new Map([...sugestoes].map(([id, { categoria }]) => [id, categoria])),
  );
  const marcada = ([id, { categoria }]: [string, SugestaoNaTela]) => vistas.get(id) === categoria && !gravando.has(id);
  const marcadas = [...sugestoes].filter(marcada).map(([, sugestao]) => sugestao);
  const marcar = (id: string, categoria: string, valor: boolean) =>
    setVistas((antes) => new Map([...antes].filter(([outro]) => outro !== id).concat(valor ? [[id, categoria]] : [])));

  return (
    <Painel
      titulo="Categorias sugeridas"
      ocupado={false}
      foraFecha
      aoFechar={aoFechar}
      aoEnviar={() => {
        if (marcadas.length === 0) return;
        aoAceitar(marcadas);
        aoFechar();
      }}
    >
      <p>{sugestoes.size === 0 ? 'Nenhuma categoria sugerida agora.' : 'Desmarque a que não serve. Ela continua sem categoria.'}</p>
      <ul className="aMarcar">
        {[...sugestoes].map(([id, sugestao]) => (
          <li key={id}>
            <label>
              <input
                type="checkbox"
                checked={marcada([id, sugestao])}
                disabled={gravando.has(id)}
                onChange={(e) => marcar(id, sugestao.categoria, e.target.checked)}
              />
              <span>
                {sugestao.descricao}
                <small>{[diaEMes(sugestao.dia), sugestao.push, sugestao.nome].filter((parte) => parte !== null).join(' · ')}</small>
              </span>
              <span className={`numero ${corDoValor(sugestao.valorCentavos) ?? ''}`}>{reais(sugestao.valorCentavos)}</span>
            </label>
          </li>
        ))}
      </ul>
      <footer className="acoes">
        <button type="button" className="discreto" onClick={aoFechar}>
          Cancelar
        </button>
        <button type="submit" disabled={marcadas.length === 0}>
          {`Aceitar selecionadas (${marcadas.length})`}
        </button>
      </footer>
      {children}
    </Painel>
  );
}
