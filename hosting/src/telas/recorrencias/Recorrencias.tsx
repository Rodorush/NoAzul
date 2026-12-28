import { useState } from 'react';
import type { Gravacao } from '../../casa/gravacao.ts';
import type { Casa, Recorrencia } from '../../regras/modelos.ts';
import { type Avisos, BarraDeAviso } from '../comum/BarraDeAviso.tsx';
import { usePaineis } from '../comum/usePaineis.ts';
import { reais } from '../formatos.ts';
import { Formulario } from './Formulario.tsx';
import { linhasDe, NENHUMA_ATIVA } from './textos.ts';

type Props = { casa: Casa; gravacao: Gravacao; avisos: Avisos };

/** O formulário de uma recorrência, como estava ao abrir, ou de uma nova. */
type Aberto = { id: string; aoAbrir: Recorrencia | null };

/** As recorrências da casa, de onde o previsto nasce. Nada se apaga: a que sai de uso é arquivada. */
export function Recorrencias({ casa, gravacao, avisos }: Props) {
  const [comArquivadas, setComArquivadas] = useState(false);
  const { pilha, abrir, fechar } = usePaineis<Aberto>();
  const linhas = linhasDe(casa, comArquivadas);

  return (
    <section className="tela recorrencias" aria-label="Recorrências">
      <div className="topo">
        <h2>Recorrências</h2>
        <button
          type="button"
          className="adicionar"
          aria-haspopup="dialog"
          onClick={() => abrir({ id: gravacao.novoId(), aoAbrir: null })}
        >
          Adicionar
        </button>
      </div>
      {casa.recorrencias.every((r) => r.arquivada) && <p className="fraco">{NENHUMA_ATIVA}</p>}
      {casa.recorrencias.some((r) => r.arquivada) && (
        <label className="marca">
          <input type="checkbox" checked={comArquivadas} onChange={(e) => setComArquivadas(e.target.checked)} />
          Mostrar arquivadas
        </label>
      )}
      {linhas.length > 0 && (
        <ul aria-label="Recorrências" className="quadro linhas">
          {linhas.map(({ recorrencia: r, detalhe, foraDoFluxo }) => (
            <li key={r.id}>
              <button type="button" aria-haspopup="dialog" onClick={() => abrir({ id: r.id, aoAbrir: r })}>
                <span className={r.arquivada ? 'fraco' : undefined}>{r.descricao}</span>
                <span className={r.arquivada ? 'numero fraco' : 'numero'}>{reais(r.valorCentavos)}</span>
                <small>{detalhe}</small>
                {foraDoFluxo && (
                  <small className="negativo">A conta saiu do fluxo de caixa, e o previsto não nasce. Escolha outra conta.</small>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {pilha.map(({ id, aoAbrir }, i) => (
        <Formulario
          key={id}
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
