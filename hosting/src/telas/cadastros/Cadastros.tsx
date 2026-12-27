import { useState } from 'react';
import type { Gravacao } from '../../casa/gravacao.ts';
import type { Cadastro } from '../../regras/cadastros.ts';
import type { Casa } from '../../regras/modelos.ts';
import { type Avisos, BarraDeAviso } from '../comum/BarraDeAviso.tsx';
import { usePaineis } from '../comum/usePaineis.ts';
import type { Parte } from './formulario.ts';
import { Formulario } from './Formulario.tsx';
import { ABAS, LISTA_VAZIA, linhasDe, oQueFalta } from './textos.ts';

type Props = { casa: Casa; gravacao: Gravacao; avisos: Avisos };

/** O formulário de um cadastro, como estava ao abrir, ou de um novo. */
type Aberto = { parte: Parte; id: string; aoAbrir: Cadastro | null };

/** Pessoas, contas, cartões e categorias da casa, uma aba para cada. Nada se apaga: o que sai de uso é arquivado. */
export function Cadastros({ casa, gravacao, avisos }: Props) {
  const [aba, setAba] = useState<Parte>('pessoas');
  const [comArquivados, setComArquivados] = useState(false);
  const { pilha, abrir, fechar } = usePaineis<Aberto>();

  const linhas = linhasDe(aba, casa, comArquivados);
  const falta = oQueFalta(aba, casa);
  const recado = falta ?? (linhas.length === 0 ? LISTA_VAZIA[aba] : null);

  return (
    <section className="tela cadastros" aria-label="Cadastros">
      <div className="topo">
        <div role="group" aria-label="Tipo de cadastro" className="abas">
          {(Object.keys(ABAS) as Parte[]).map((parte) => (
            <button key={parte} type="button" className="aba" aria-pressed={parte === aba} onClick={() => setAba(parte)}>
              {ABAS[parte]}
            </button>
          ))}
        </div>
        {falta === null && (
          <button
            type="button"
            className="adicionar"
            aria-haspopup="dialog"
            onClick={() => abrir({ parte: aba, id: gravacao.novoId(), aoAbrir: null })}
          >
            Adicionar
          </button>
        )}
      </div>
      {recado && <p className="fraco">{recado}</p>}
      {casa[aba].some((c) => c.arquivada) && (
        <label className="marca">
          <input type="checkbox" checked={comArquivados} onChange={(e) => setComArquivados(e.target.checked)} />
          Mostrar arquivados
        </label>
      )}
      {linhas.length > 0 && (
        <ul aria-label={ABAS[aba]} className="quadro linhas">
          {linhas.map(({ cadastro, detalhe, sub }) => (
            <li key={cadastro.valor.id} className={sub ? 'sub' : undefined}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => abrir({ parte: aba, id: cadastro.valor.id, aoAbrir: cadastro })}
              >
                <span className={cadastro.valor.arquivada ? 'fraco' : undefined}>{cadastro.valor.nome}</span>
                <small>{detalhe}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {pilha.map(({ parte, id, aoAbrir }, i) => (
        <Formulario
          key={id}
          parte={parte}
          id={id}
          aoAbrir={aoAbrir}
          casa={casa}
          gravacao={gravacao}
          avisar={avisos.avisar}
          aoFechar={() => fechar(i)}
        />
      ))}
      <BarraDeAviso avisos={avisos} />
    </section>
  );
}
