import { type Dia, maisDias } from '../../regras/dias.ts';
import { ehProjecao, type FluxoDoMes, type LinhaDeConferencia } from '../../regras/fluxoDoMes.ts';
import type { Lancamento } from '../../regras/modelos.ts';
import { BotaoDaSugestao } from '../comum/BotaoDaSugestao.tsx';
import { corDoSaldo, corDoValor, diaEMes, mesPorExtenso, reais } from '../formatos.ts';
import type { SugestaoNaTela } from './sugestoes.ts';
import { type LinhaNaTela, TEXTO_DA_CONFERENCIA } from './textos.ts';

type Props = {
  fluxo: FluxoDoMes;
  hoje: Dia;
  linhas: readonly (LinhaNaTela | LinhaDeConferencia)[];
  /** A categoria sugerida para o que ainda não tem uma, pelo id. */
  sugestoes: ReadonlyMap<string, SugestaoNaTela>;
  /** O previsto em que o lançamento do aviso do banco pode dar baixa, pelo id do lançamento. */
  baixas: ReadonlyMap<string, Lancamento>;
  /** Os ids que esperam o servidor, pelo ✓, pelo valor confirmado, pela baixa ou pela categoria aceita. */
  gravando: ReadonlySet<string>;
  aoAbrir: (linha: LinhaNaTela) => void;
  aoRealizar: (id: string) => void;
  aoConfirmar: (id: string) => void;
  aoAceitar: (sugestao: SugestaoNaTela) => void;
  aoDarBaixa: (id: string) => void;
};

/**
 * O saldo anterior, os lançamentos do mês e o que cada conferência mudou, com o saldo depois de cada um. Na tela larga é uma tabela. Na
 * estreita, cada linha é como a do app, com o detalhe embaixo da descrição. Os papéis vão escritos porque o
 * navegador tira os da tabela quando o estilo muda a forma dela.
 */
export function ListaDoMes(props: Props) {
  const { fluxo, hoje, linhas, sugestoes, baixas, gravando, aoAbrir, aoRealizar, aoConfirmar, aoAceitar, aoDarBaixa } = props;
  return (
    <div className="quadro">
      <table role="table" aria-label={`Lançamentos de ${mesPorExtenso(fluxo.mes)}`}>
        <thead role="rowgroup">
          <tr role="row">
            <Titulo>Data</Titulo>
            <Titulo>Descrição</Titulo>
            <Titulo>Categoria</Titulo>
            <Titulo>Conta</Titulo>
            <Titulo>Situação</Titulo>
            <Titulo numero>Valor</Titulo>
            <Titulo numero>Saldo</Titulo>
            <th role="columnheader" scope="col" className="marcar" aria-label="Marcar" />
          </tr>
        </thead>
        <tbody role="rowgroup">
          <SaldoAnterior fluxo={fluxo} hoje={hoje} />
          {linhas.map((linha) =>
            'lancamento' in linha ? (
              <DaConferencia key={linha.data + linha.coluna} linha={linha} />
            ) : (
              <Linha
                key={linha.id}
                linha={linha}
                sugestao={sugestoes.get(linha.id)}
                baixa={baixas.get(linha.id)}
                gravando={gravando.has(linha.id)}
                aoAbrir={() => aoAbrir(linha)}
                aoRealizar={() => aoRealizar(linha.id)}
                aoConfirmar={() => aoConfirmar(linha.id)}
                aoAceitar={aoAceitar}
                aoDarBaixa={() => aoDarBaixa(linha.id)}
              />
            ),
          )}
        </tbody>
      </table>
      {linhas.length === 0 && <p className="vazio">Nenhum lançamento neste mês.</p>}
    </div>
  );
}

function Titulo({ numero = false, children }: { numero?: boolean; children: string }) {
  return (
    <th role="columnheader" scope="col" className={numero ? 'numero' : undefined}>
      {children}
    </th>
  );
}

/** O saldo do fim do mês anterior, de onde o das linhas parte. Diz quando ele é calculado e, sem conferência, o que falta. */
function SaldoAnterior({ fluxo, hoje }: { fluxo: FluxoDoMes; hoje: Dia }) {
  const { mes, saldoAnterior, calculado, conta } = fluxo;
  const projecao = ehProjecao({ data: maisDias(`${mes}-01`, -1), temPrevisto: fluxo.anteriorTemPrevisto }, hoje);
  const falta = conta === null ? 'Nenhum saldo conferido até o fim deste mês.' : 'Esta conta não tem saldo conferido até o fim deste mês.';
  return (
    <tr role="row" className="anterior">
      <td role="cell" className="larga" />
      <td role="cell" className="descricao" colSpan={5}>
        Saldo anterior
        {saldoAnterior === null && <small>{falta}</small>}
        {calculado && <small>calculado pelos lançamentos, sem conferência antes deste mês</small>}
      </td>
      <td role="cell" className="numero valor">
        {saldoAnterior !== null && <span className={corDoSaldo(saldoAnterior, projecao)}>{reais(saldoAnterior)}</span>}
      </td>
      <td role="cell" className="larga" />
    </tr>
  );
}

/** O que a conferência de um dia mudou no saldo sem lançamento nenhum. Não se abre: some conforme se lança o que falta. */
function DaConferencia({ linha: { data, valor, saldo, coluna, temPrevisto } }: { linha: LinhaDeConferencia }) {
  const { nome, detalhe } = TEXTO_DA_CONFERENCIA[coluna];
  return (
    <tr role="row">
      <td role="cell" className="larga curta">
        {diaEMes(data)}
      </td>
      <td role="cell" className="descricao" colSpan={4}>
        {nome}
        <small className="larga">{detalhe}</small>
        <small className="estreita">{`${diaEMes(data)} · ${detalhe}`}</small>
      </td>
      <td role="cell" className="numero valor">
        <span className={corDoValor(valor)}>{reais(valor)}</span>
      </td>
      <td role="cell" className="numero saldo">
        <span className={corDoSaldo(saldo, temPrevisto)}>{reais(saldo)}</span>
      </td>
      <td role="cell" className="larga" />
    </tr>
  );
}

type PropsDaLinha = {
  linha: LinhaNaTela;
  sugestao: SugestaoNaTela | undefined;
  baixa: Lancamento | undefined;
  gravando: boolean;
  aoAbrir: () => void;
  aoRealizar: () => void;
  aoConfirmar: () => void;
  aoAceitar: (sugestao: SugestaoNaTela) => void;
  aoDarBaixa: () => void;
};

/** O clique que abre a linha vale nela toda, e o teclado chega pelo botão da descrição. */
function Linha({ linha, sugestao, baixa, gravando, aoAbrir, aoRealizar, aoConfirmar, aoAceitar, aoDarBaixa }: PropsDaLinha) {
  const daSugestao = (onde: string) =>
    sugestao && <BotaoDaSugestao nome={sugestao.nome} className={onde} disabled={gravando} aoAceitar={() => aoAceitar(sugestao)} />;
  return (
    <tr role="row" className={linha.fundo} onClick={aoAbrir}>
      <td role="cell" className="larga curta">
        {linha.dia}
      </td>
      <td role="cell" className="descricao">
        <button type="button" className="abrir" aria-haspopup="dialog">
          {linha.descricao}
        </button>
        {linha.marcas.length > 0 && <small className="larga">{linha.marcas.join(' · ')}</small>}
        <small className="estreita">{linha.detalhe}</small>
        {baixa && (
          <button
            type="button"
            className="discreto sugestao"
            disabled={gravando}
            onClick={(e) => {
              e.stopPropagation();
              aoDarBaixa();
            }}
          >
            Dar baixa em {baixa.descricao} de {diaEMes(baixa.data)}?
          </button>
        )}
        {daSugestao('estreita')}
      </td>
      <td role="cell" className="larga media">
        {linha.categoria ?? daSugestao('')}
      </td>
      <td role="cell" className="larga media">
        {linha.conta}
      </td>
      <td role="cell" className="larga situacao">
        {linha.situacao}
      </td>
      <td role="cell" className="numero valor">
        <span className={linha.cor}>{reais(linha.valor)}</span>
      </td>
      <td role="cell" className="numero saldo">
        {linha.saldo !== null && <span className={linha.corDoSaldo}>{reais(linha.saldo)}</span>}
      </td>
      <td role="cell" className="marcar">
        {/* À esquerda do ✓, que assim não sai do lugar quando este some. */}
        {linha.aConfirmar && (
          <button
            type="button"
            aria-label={`Confirmar o valor: ${linha.descricao}`}
            title="Confirmar o valor"
            disabled={gravando}
            onClick={(e) => {
              e.stopPropagation();
              aoConfirmar();
            }}
          >
            <Cadeado />
          </button>
        )}
        {linha.aRealizar && (
          <button
            type="button"
            aria-label={`Marcar como realizado: ${linha.descricao}`}
            title="Marcar como realizado"
            disabled={gravando}
            onClick={(e) => {
              e.stopPropagation();
              aoRealizar();
            }}
          >
            {gravando ? '…' : '✓'}
          </button>
        )}
      </td>
    </tr>
  );
}

/** O cadeado fechado dos Material Icons (Apache-2.0), o mesmo do app. */
function Cadeado() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1v2z" />
    </svg>
  );
}
