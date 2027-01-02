import { useMemo } from 'react';
import type { Gravacao } from '../../casa/gravacao.ts';
import { useHoje } from '../../casa/useHoje.ts';
import { type ContaNaConferencia, conferenciaDaConta } from '../../regras/conferencia.ts';
import type { Dia } from '../../regras/dias.ts';
import type { Casa, Conta } from '../../regras/modelos.ts';
import { patrimonioDe, somaDosSaldos } from '../../regras/patrimonio.ts';
import { LISTA_VAZIA } from '../cadastros/textos.ts';
import { type Avisos, BarraDeAviso } from '../comum/BarraDeAviso.tsx';
import { type Nomes, nomesDe } from '../comum/opcoes.ts';
import { usePaineis } from '../comum/usePaineis.ts';
import { PainelDaConferencia } from '../fluxo/PainelDaConferencia.tsx';
import { corDoSaldo, reais } from '../formatos.ts';
import { detalheDa, GRUPOS, textoSemConferencia } from './textos.ts';

type Props = { casa: Casa; gravacao: Gravacao; avisos: Avisos };

/**
 * O saldo de hoje de todas as contas da casa, as correntes e os investimentos, com o que está no fluxo de caixa e o que
 * está fora dele. A conta de fora se confere aqui, e a do fluxo, no fluxo de caixa.
 */
export function Patrimonio({ casa, gravacao, avisos }: Props) {
  const { pilha, abrir, fechar } = usePaineis<Conta>();
  const hoje = useHoje();
  const nomes = useMemo(() => nomesDe(casa), [casa]);
  const { contas, total, noFluxo, foraDoFluxo, semConta, semConferencia } = useMemo(() => patrimonioDe(casa, hoje), [casa, hoje]);
  const temDeFora = contas.some(({ conta }) => !conta.fluxoDeCaixa);

  return (
    <section className="tela patrimonio" aria-label="Patrimônio">
      <div className="quadro doTotal">
        <div className="soma">
          <span>Patrimônio</span>
          {total === null ? <strong>Nenhum saldo conferido</strong> : <Saldo centavos={total} />}
        </div>
        {temDeFora && (
          <>
            <div className="soma">
              <span>No fluxo de caixa</span>
              <Saldo centavos={noFluxo} />
            </div>
            <div className="soma">
              <span>Fora dele</span>
              <Saldo centavos={foraDoFluxo} />
            </div>
          </>
        )}
      </div>
      {semConferencia > 0 && <p>{textoSemConferencia(semConferencia)}</p>}
      {contas.length === 0 && <p className="fraco">{LISTA_VAZIA.contas}</p>}
      {(Object.keys(GRUPOS) as Conta['tipo'][]).map((tipo) => (
        <Grupo
          key={tipo}
          titulo={GRUPOS[tipo]}
          contas={contas.filter(({ conta }) => conta.tipo === tipo)}
          nomes={nomes}
          aoConferir={abrir}
        />
      ))}
      {semConta !== 0 && (
        <ul aria-label="Sem conta" className="quadro linhas">
          <li>
            <div className="linha">
              <span>Sem conta</span>
              <Saldo centavos={semConta} />
              <small>no fluxo de caixa · o que se lançou sem conta, ou numa conta sem conferência</small>
            </div>
          </li>
        </ul>
      )}
      {temDeFora && (
        <p className="fraco">
          A conta fora do fluxo de caixa se confere aqui, na linha dela. A do fluxo, no fluxo de caixa. A fatura do cartão e o cheque especial não
          entram no patrimônio.
        </p>
      )}
      {pilha.map((conta, i) => {
        const conferirEm = (dia: Dia) => conferenciaDaConta(casa, conta, dia);
        return (
          <PainelDaConferencia
            key={conta.id}
            conta={conta}
            conferencia={conferirEm(hoje)}
            nomes={nomes}
            conferirEm={conferirEm}
            gravacao={gravacao}
            avisar={avisos.avisar}
            aoFechar={() => fechar(i)}
          />
        );
      })}
      <BarraDeAviso avisos={avisos} />
    </section>
  );
}

type PropsDoGrupo = { titulo: string; contas: ContaNaConferencia[]; nomes: Nomes; aoConferir: (conta: Conta) => void };

/** As contas de um tipo, com a soma delas. Sem nenhuma, nada aparece. */
function Grupo({ titulo, contas, nomes, aoConferir }: PropsDoGrupo) {
  if (contas.length === 0) return null;
  return (
    <>
      <div className="soma">
        <h3>{titulo}</h3>
        <Saldo centavos={somaDosSaldos(contas)} />
      </div>
      <ul aria-label={titulo} className="quadro linhas">
        {contas.map((naConferencia) => {
          const { conta, esperadoNoBanco } = naConferencia;
          const conteudo = (
            <>
              <span>{nomes.conta(conta.id)}</span>
              <Saldo centavos={esperadoNoBanco} />
              <small>{detalheDa(naConferencia)}</small>
            </>
          );
          return (
            <li key={conta.id}>
              {conta.fluxoDeCaixa ? (
                <div className="linha">{conteudo}</div>
              ) : (
                <button type="button" aria-haspopup="dialog" onClick={() => aoConferir(conta)}>
                  {conteudo}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Um saldo real, na cor dele, ou um traço se ainda não há nenhum. */
function Saldo({ centavos }: { centavos: number | null }) {
  if (centavos === null) return <strong className="numero fraco">—</strong>;
  return <strong className={`numero ${corDoSaldo(centavos, false) ?? ''}`}>{reais(centavos)}</strong>;
}
