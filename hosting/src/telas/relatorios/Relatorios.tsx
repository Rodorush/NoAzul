import { useMemo } from 'react';
import type { Gravacao, Item } from '../../casa/gravacao.ts';
import { useHoje } from '../../casa/useHoje.ts';
import type { Casa } from '../../regras/modelos.ts';
import { type Bloco, relatorioDoMes, type Soma } from '../../regras/relatorio.ts';
import { sugestaoDe } from '../../regras/sugestaoDeCategoria.ts';
import { type Avisos, BarraDeAviso } from '../comum/BarraDeAviso.tsx';
import { nomesDe } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { SeletorDeMes } from '../comum/SeletorDeMes.tsx';
import { usePaineis } from '../comum/usePaineis.ts';
import type { Vista } from '../fluxo/useVista.ts';
import { corDoSaldo, corDoValor, reais } from '../formatos.ts';
import { Formulario } from '../lancamento/Formulario.tsx';
import { Medida } from './Medida.tsx';
import { MesAMes } from './MesAMes.tsx';
import { PainelDoGrupo } from './PainelDoGrupo.tsx';
import { type Lado, nomeDoGrupo, SEM_NADA, textoDaMedia, textoMedia, textoPrevisto, TITULO } from './textos.ts';

type Props = { casa: Casa; gravacao: Gravacao; avisos: Avisos; vista: Vista };

/** Um total mês a mês, uma linha do relatório por dentro, ou o formulário de um item dela, como estava ao abrir. */
type PainelAberto =
  | { tipo: 'total'; qual: keyof typeof TITULO }
  | { tipo: 'grupo'; lado: Lado; id: string }
  | { tipo: 'formulario'; aoAbrir: Item };

/** As receitas e as despesas de um mês, por categoria, com a média dos meses anteriores ao lado. */
export function Relatorios({ casa, gravacao, avisos, vista: { mes, mudarMes } }: Props) {
  const hoje = useHoje();
  const { pilha, abrir, fechar } = usePaineis<PainelAberto>();
  const relatorio = useMemo(() => relatorioDoMes(casa, mes, hoje), [casa, mes, hoje]);
  const nomes = useMemo(() => nomesDe(casa), [casa]);
  const sugestao = useMemo(() => sugestaoDe(casa), [casa]);

  const abrirItem = (id: string) => {
    const compra = casa.compras.find((c) => c.id === id);
    if (compra) return abrir({ tipo: 'formulario', aoAbrir: { parte: 'compras', valor: compra } });
    const lancamento = casa.lancamentos.find((l) => l.id === id);
    if (lancamento) abrir({ tipo: 'formulario', aoAbrir: { parte: 'lancamentos', valor: lancamento } });
  };

  return (
    <section className="tela relatorios" aria-label="Relatórios">
      <SeletorDeMes mes={mes} aoMudar={mudarMes} />
      <div role="group" aria-label="Totais" className="totais">
        {(['receitas', 'despesas', 'sobra'] as const).map((qual) => (
          <Total key={qual} qual={qual} soma={relatorio[qual]} aoAbrir={() => abrir({ tipo: 'total', qual })} />
        ))}
      </div>
      <p className="fraco">{textoDaMedia(relatorio, hoje)}</p>
      {(['despesas', 'receitas'] as const).map((lado) => (
        <PorCategoria
          key={lado}
          lado={lado}
          bloco={relatorio[lado]}
          casa={casa}
          aoAbrir={(id) => abrir({ tipo: 'grupo', lado, id })}
        />
      ))}
      {pilha.map((painel, i) => {
        const aoFechar = () => fechar(i);
        if (painel.tipo === 'formulario') {
          const { aoAbrir } = painel;
          return (
            <Formulario
              key={aoAbrir.valor.id}
              id={aoAbrir.valor.id}
              abertoCom={aoAbrir}
              casa={casa}
              nomes={nomes}
              sugestao={sugestao}
              // Só o lançamento novo completa a descrição, e aqui não se cria nenhum.
              lugares={[]}
              hoje={hoje}
              gravacao={gravacao}
              avisar={avisos.avisar}
              aoApagar={(item) => avisos.apagou(item, item.parte === 'compras' ? 'Compra apagada.' : 'Lançamento apagado.')}
              aoFechar={aoFechar}
            />
          );
        }
        if (painel.tipo === 'grupo') {
          const { lado, id } = painel;
          return (
            <PainelDoGrupo
              key={`${lado}-${id}`}
              id={id}
              relatorio={relatorio}
              grupo={relatorio[lado].grupos.find((g) => g.id === id)}
              casa={casa}
              nomes={nomes}
              aoAbrirItem={abrirItem}
              aoFechar={aoFechar}
            >
              <BarraDeAviso avisos={avisos} />
            </PainelDoGrupo>
          );
        }
        return (
          <Painel key={painel.qual} titulo={TITULO[painel.qual]} ocupado={false} foraFecha aoFechar={aoFechar}>
            <MesAMes relatorio={relatorio} soma={relatorio[painel.qual]} semBarras={painel.qual === 'sobra'} />
            <footer className="acoes">
              <button type="button" className="discreto" onClick={aoFechar}>
                Fechar
              </button>
            </footer>
            <BarraDeAviso avisos={avisos} />
          </Painel>
        );
      })}
      {pilha.length === 0 && <BarraDeAviso avisos={avisos} />}
    </section>
  );
}

/** A cor de cada total. A despesa vem somada sem o sinal, e é ele que dá a cor. */
const COR: Record<keyof typeof TITULO, (centavos: number) => string | undefined> = {
  receitas: corDoValor,
  despesas: (centavos) => corDoValor(0 - centavos),
  sobra: corDoSaldo,
};

function Total({ qual, soma, aoAbrir }: { qual: keyof typeof TITULO; soma: Soma; aoAbrir: () => void }) {
  // O previsto da sobra já está dito nos outros dois.
  const previsto = qual === 'sobra' ? null : textoPrevisto(soma.previstoCentavos);
  const detalhes = [previsto, textoMedia(soma.mediaCentavos)].filter((texto) => texto !== null);
  return (
    <button type="button" className="total" aria-haspopup="dialog" onClick={aoAbrir}>
      <span>{TITULO[qual]}</span>
      <strong className={COR[qual](soma.valorCentavos)}>{reais(soma.valorCentavos)}</strong>
      {detalhes.map((texto) => (
        <small key={texto}>{texto}</small>
      ))}
    </button>
  );
}

type PropsDoBloco = { lado: Lado; bloco: Bloco; casa: Casa; aoAbrir: (id: string) => void };

/** Uma linha por categoria, da maior para a menor. */
function PorCategoria({ lado, bloco: { grupos }, casa, aoAbrir }: PropsDoBloco) {
  const titulo = `${TITULO[lado]} por categoria`;
  const maximo = Math.max(0, ...grupos.flatMap((g) => [g.valorCentavos, g.mediaCentavos ?? 0]));
  return (
    <>
      <h3>{titulo}</h3>
      {grupos.length === 0 ? (
        <p className="fraco">{SEM_NADA[lado]}</p>
      ) : (
        <ul aria-label={titulo} className="quadro linhas">
          {grupos.map((g) => (
            <li key={g.id}>
              <button type="button" aria-haspopup="dialog" onClick={() => aoAbrir(g.id)}>
                <span>{nomeDoGrupo(g.id, casa.categorias)}</span>
                <Medida valor={g.valorCentavos} media={g.mediaCentavos} maximo={maximo} />
                <span className="numero">{reais(g.valorCentavos)}</span>
                <small className="numero">{textoMedia(g.mediaCentavos)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
