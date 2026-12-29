import { useMemo, useState } from 'react';
import type { Gravacao } from '../../casa/gravacao.ts';
import { useHoje } from '../../casa/useHoje.ts';
import type { Cadastro } from '../../regras/cadastros.ts';
import { conferenciaDaConta } from '../../regras/conferencia.ts';
import type { Dia } from '../../regras/dias.ts';
import type { Casa, Conta } from '../../regras/modelos.ts';
import { type Avisos, BarraDeAviso } from '../comum/BarraDeAviso.tsx';
import { nomesDe } from '../comum/opcoes.ts';
import { usePaineis } from '../comum/usePaineis.ts';
import { PainelDaConferencia } from '../fluxo/PainelDaConferencia.tsx';
import type { Parte } from './formulario.ts';
import { Formulario } from './Formulario.tsx';
import { ABAS, LISTA_VAZIA, linhasDe, oQueFalta } from './textos.ts';

type Props = { casa: Casa; gravacao: Gravacao; avisos: Avisos };

/** O formulário de um cadastro, como estava ao abrir, ou de um novo, e a conferência da conta por cima do dela. */
type Aberto = { tipo: 'formulario'; parte: Parte; id: string; aoAbrir: Cadastro | null } | { tipo: 'conferencia'; conta: Conta };

/** Pessoas, contas, cartões e categorias da casa, uma aba para cada. Nada se apaga: o que sai de uso é arquivado. */
export function Cadastros({ casa, gravacao, avisos }: Props) {
  const [aba, setAba] = useState<Parte>('pessoas');
  const [comArquivados, setComArquivados] = useState(false);
  const { pilha, abrir, fechar } = usePaineis<Aberto>();

  const hoje = useHoje();
  const nomes = useMemo(() => nomesDe(casa), [casa]);
  const foraDoFluxo = useMemo(() => {
    const contas = casa.contas.filter((c) => !c.fluxoDeCaixa);
    return new Map(contas.map((c) => [c.id, conferenciaDaConta(casa, c, hoje).contas[0]]));
  }, [casa, hoje]);

  const linhas = linhasDe(aba, casa, comArquivados, foraDoFluxo);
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
            onClick={() => abrir({ tipo: 'formulario', parte: aba, id: gravacao.novoId(), aoAbrir: null })}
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
                onClick={() => abrir({ tipo: 'formulario', parte: aba, id: cadastro.valor.id, aoAbrir: cadastro })}
              >
                <span className={cadastro.valor.arquivada ? 'fraco' : undefined}>{cadastro.valor.nome}</span>
                <small>{detalhe}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {pilha.map((painel, i) => {
        const comuns = { gravacao, avisar: avisos.avisar, aoFechar: () => fechar(i) };
        if (painel.tipo === 'conferencia') {
          const { conta } = painel;
          const conferirEm = (dia: Dia) => conferenciaDaConta(casa, conta, dia);
          return (
            <PainelDaConferencia
              key="conferencia"
              {...comuns}
              conta={conta}
              conferencia={conferirEm(hoje)}
              nomes={nomes}
              conferirEm={conferirEm}
            />
          );
        }
        const { parte, id, aoAbrir } = painel;
        const saldo = parte === 'contas' ? foraDoFluxo.get(id) : undefined;
        return (
          <Formulario
            key={id}
            {...comuns}
            parte={parte}
            id={id}
            aoAbrir={aoAbrir}
            casa={casa}
            saldo={saldo}
            aoConferir={() => saldo && abrir({ tipo: 'conferencia', conta: saldo.conta })}
          />
        );
      })}
      <BarraDeAviso avisos={avisos} />
    </section>
  );
}
