import { useId, useMemo } from 'react';
import type { Gravacao, Item } from '../../casa/gravacao.ts';
import { useHoje } from '../../casa/useHoje.ts';
import { casaNoDia } from '../../regras/casaNoDia.ts';
import { mesDe } from '../../regras/dias.ts';
import { COLUNAS, type ColunaDoFechamento, type FechamentoDoMes, fechamentoDoMes } from '../../regras/fechamentoDoMes.ts';
import { type ItensDoFechamento, itensDoFechamento, type LinhaDoFechamento } from '../../regras/itensDoFechamento.ts';
import type { Casa, Categoria } from '../../regras/modelos.ts';
import { type Bloco, confirmadoDe, relatorioDoMes, type SaldoDaCategoria, type Soma } from '../../regras/relatorio.ts';
import { sugestaoDe } from '../../regras/sugestaoDeCategoria.ts';
import { Formulario as FormularioDoCadastro } from '../cadastros/Formulario.tsx';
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
import { PainelDoFechamento } from './PainelDoFechamento.tsx';
import { PainelDoGrupo } from './PainelDoGrupo.tsx';
import { PainelDoSaldo } from './PainelDoSaldo.tsx';
import {
  type Lado,
  linhasDoFechamento,
  NOME_DA_COLUNA,
  nomeDoGrupo,
  notasDoFechamento,
  PERGUNTA,
  SALDO_POR_CATEGORIA,
  SEM_NADA,
  SEM_SALDO,
  textoDaMedia,
  textoEm12Meses,
  textoMedia,
  textoProjetado,
  TITULO,
} from './textos.ts';
import { useFormaQueCabe } from './useFormaQueCabe.ts';

type Props = { casa: Casa; gravacao: Gravacao; avisos: Avisos; vista: Vista };

/**
 * Um total mês a mês, um valor do quadro, o saldo de uma categoria ou uma linha do relatório por dentro, ou o formulário de um item, como estava ao
 * abrir. Por cima do formulário, o cadastro da categoria nova, que ele recebe pelo `aoSalva`.
 */
type PainelAberto =
  | { tipo: 'total'; qual: keyof typeof TITULO }
  | { tipo: 'fechamento'; linha: LinhaDoFechamento; coluna: ColunaDoFechamento }
  | { tipo: 'saldo'; id: string }
  | { tipo: 'grupo'; lado: Lado; id: string }
  | { tipo: 'formulario'; aoAbrir: Item }
  | { tipo: 'categoria'; id: string; aoSalva: (nova: Categoria) => void };

/** Como um mês fecha, do saldo inicial ao final, e as receitas e as despesas dele, por categoria, com a média dos meses anteriores ao lado. */
export function Relatorios({ casa, gravacao, avisos, vista: { mes, mudarMes } }: Props) {
  const hoje = useHoje();
  const { pilha, abrir, fechar } = usePaineis<PainelAberto>();
  const noDia = useMemo(() => casaNoDia(casa, hoje), [casa, hoje]);
  const relatorio = useMemo(() => relatorioDoMes(casa, noDia.faturas, mes, hoje), [casa, noDia, mes, hoje]);
  const fechamento = useMemo(() => fechamentoDoMes(noDia, mes), [noDia, mes]);
  const itens = useMemo(() => itensDoFechamento(noDia, relatorio), [noDia, relatorio]);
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
      <ComoFecha fechamento={fechamento} itens={itens} aoAbrir={(linha, coluna) => abrir({ tipo: 'fechamento', linha, coluna })} />
      <div role="group" aria-label="Totais" className="totais">
        {(['receitas', 'despesas', 'resultado'] as const).map((qual) => (
          <Total key={qual} qual={qual} soma={relatorio[qual]} encerrado={mes < mesDe(hoje)} aoAbrir={() => abrir({ tipo: 'total', qual })} />
        ))}
      </div>
      <p className="fraco">{textoDaMedia(relatorio, hoje)}</p>
      <SaldoPorCategoria saldos={relatorio.saldos} encerrado={mes < mesDe(hoje)} casa={casa} aoAbrir={(id) => abrir({ tipo: 'saldo', id })} />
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
              informar={avisos.informar}
              aoCadastrarCategoria={(aoSalva) => abrir({ tipo: 'categoria', id: gravacao.novoId(), aoSalva })}
              aoApagar={(item) => avisos.apagou(item, item.parte === 'compras' ? 'Compra apagada.' : 'Lançamento apagado.')}
              aoFechar={aoFechar}
            />
          );
        }
        if (painel.tipo === 'categoria') {
          return (
            <FormularioDoCadastro
              key={painel.id}
              parte="categorias"
              id={painel.id}
              aoAbrir={null}
              casa={casa}
              gravacao={gravacao}
              avisar={avisos.avisar}
              aoSalvo={({ parte, valor }) => parte === 'categorias' && painel.aoSalva(valor)}
              aoFechar={aoFechar}
            />
          );
        }
        if (painel.tipo === 'fechamento') {
          const { linha, coluna } = painel;
          return (
            <PainelDoFechamento
              key={`${linha}-${coluna}`}
              mes={mes}
              linha={linha}
              coluna={coluna}
              grupos={itens[coluna][linha]}
              nomes={nomes}
              aoAbrirItem={abrirItem}
              aoFechar={aoFechar}
            >
              <BarraDeAviso avisos={avisos} />
            </PainelDoFechamento>
          );
        }
        if (painel.tipo === 'saldo') {
          const { id } = painel;
          return (
            <PainelDoSaldo
              key={`saldo-${id}`}
              id={id}
              relatorio={relatorio}
              saldo={relatorio.saldos.find((s) => s.id === id)}
              casa={casa}
              nomes={nomes}
              mesDeHoje={mesDe(hoje)}
              aoAbrirItem={abrirItem}
              aoFechar={aoFechar}
            >
              <BarraDeAviso avisos={avisos} />
            </PainelDoSaldo>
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
            <MesAMes relatorio={relatorio} soma={relatorio[painel.qual]} saldoDesde={painel.qual === 'resultado' ? mesDe(hoje) : undefined} />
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

type PropsDoQuadro = {
  fechamento: FechamentoDoMes | null;
  itens: ItensDoFechamento;
  aoAbrir: (linha: LinhaDoFechamento, coluna: ColunaDoFechamento) => void;
};

/**
 * O caminho do saldo inicial ao final das contas do fluxo de caixa: o que aconteceu, com o confirmado e com tudo. O valor
 * que tem algum item se abre na lista deles.
 */
function ComoFecha({ fechamento, itens, aoAbrir }: PropsDoQuadro) {
  const id = useId();
  const quadro = useFormaQueCabe(fechamento);
  return (
    <>
      <hgroup>
        <h3 id={id}>Como o mês fecha</h3>
        <p className="fraco">{PERGUNTA.fechamento}</p>
      </hgroup>
      {fechamento === null ? (
        <p className="fraco">{SEM_SALDO}</p>
      ) : (
        <>
          <div ref={quadro} className="quadro">
            {/* Os papéis vão escritos porque o navegador tira os da tabela quando o estilo muda a forma dela. */}
            <table role="table" aria-labelledby={id} className="fechamento">
              <thead role="rowgroup">
                <tr role="row">
                  <td role="cell" />
                  {COLUNAS.map((coluna) => (
                    <th key={coluna} role="columnheader" scope="col">
                      {NOME_DA_COLUNA[coluna]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {linhasDoFechamento(fechamento).map(({ linha, nome, valores }) => (
                  <tr key={nome} role="row">
                    <th role="rowheader" scope="row">
                      {nome}
                    </th>
                    {COLUNAS.map((coluna, i) => (
                      <td
                        key={coluna}
                        role="cell"
                        data-coluna={NOME_DA_COLUNA[coluna]}
                        // Só o realizado é saldo real: as outras colunas têm previsto dentro.
                        className={linha === null ? corDoSaldo(valores[i], coluna !== 'realizado') : corDoValor(valores[i])}
                      >
                        {linha === null || itens[coluna][linha].length === 0 ? (
                          reais(valores[i])
                        ) : (
                          <button
                            type="button"
                            aria-haspopup="dialog"
                            aria-label={`${nome}, ${NOME_DA_COLUNA[coluna]}: ${reais(valores[i])}`}
                            onClick={() => aoAbrir(linha, coluna)}
                          >
                            {reais(valores[i])}
                          </button>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {notasDoFechamento(fechamento).map((nota) => (
            <p key={nota} className="fraco">
              {nota}
            </p>
          ))}
        </>
      )}
    </>
  );
}

/** A cor de cada total. A despesa vem somada sem o sinal, e é ele que dá a cor. O resultado é projeção até o mês encerrar. */
const COR: Record<keyof typeof TITULO, (centavos: number, encerrado: boolean) => string | undefined> = {
  receitas: corDoValor,
  despesas: (centavos) => corDoValor(0 - centavos),
  resultado: (centavos, encerrado) => corDoSaldo(centavos, !encerrado),
};

/** Um total do mês: o confirmado em destaque e, quando algo ainda pode mudar, o projetado embaixo. */
function Total({ qual, soma, encerrado, aoAbrir }: { qual: keyof typeof TITULO; soma: Soma; encerrado: boolean; aoAbrir: () => void }) {
  const confirmado = confirmadoDe(soma);
  const detalhes = [textoProjetado(soma), textoMedia(soma.mediaCentavos)].filter((texto) => texto !== null);
  return (
    <button type="button" className="total" aria-haspopup="dialog" onClick={aoAbrir}>
      <span>{TITULO[qual]}</span>
      <small className="pergunta">{PERGUNTA[qual]}</small>
      <strong className={COR[qual](confirmado, encerrado)}>{reais(confirmado)}</strong>
      {detalhes.map((texto) => (
        <small key={texto}>{texto}</small>
      ))}
    </button>
  );
}

type PropsDoSaldo = { saldos: SaldoDaCategoria[]; encerrado: boolean; casa: Casa; aoAbrir: (id: string) => void };

/** Uma linha por categoria que tem receita e despesa, do maior saldo para o menor. Sem nenhuma, nada aparece. */
function SaldoPorCategoria({ saldos, encerrado, casa, aoAbrir }: PropsDoSaldo) {
  if (saldos.length === 0) return null;
  const cor = (centavos: number) => `numero ${corDoSaldo(centavos, !encerrado) ?? ''}`;
  return (
    <>
      <hgroup>
        <h3>{SALDO_POR_CATEGORIA}</h3>
        <p className="fraco">{PERGUNTA.saldoPorCategoria}</p>
      </hgroup>
      <ul aria-label={SALDO_POR_CATEGORIA} className="quadro linhas semBarras">
        {saldos.map((s) => (
          <li key={s.id}>
            <button type="button" aria-haspopup="dialog" onClick={() => aoAbrir(s.id)}>
              <span>{nomeDoGrupo(s.id, casa.categorias)}</span>
              <span className={cor(s.valorCentavos)}>{reais(s.valorCentavos)}</span>
              <small className={cor(s.em12MesesCentavos)}>{textoEm12Meses(s)}</small>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

type PropsDoBloco = { lado: Lado; bloco: Bloco; casa: Casa; aoAbrir: (id: string) => void };

/** Uma linha por categoria, da maior para a menor. */
function PorCategoria({ lado, bloco: { grupos }, casa, aoAbrir }: PropsDoBloco) {
  const titulo = `${TITULO[lado]} por categoria`;
  const maximo = Math.max(0, ...grupos.flatMap((g) => [g.valorCentavos, g.mediaCentavos ?? 0]));
  return (
    <>
      <hgroup>
        <h3>{titulo}</h3>
        <p className="fraco">{lado === 'despesas' ? PERGUNTA.porDespesa : PERGUNTA.porReceita}</p>
      </hgroup>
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
