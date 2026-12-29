import type { ReactNode } from 'react';
import { somar } from '../../regras/centavos.ts';
import type { ColunaDoFechamento } from '../../regras/fechamentoDoMes.ts';
import type { GrupoDoFechamento, LinhaDoFechamento } from '../../regras/itensDoFechamento.ts';
import type { Mes } from '../../regras/dias.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { corDoValor, mesPorExtenso, reais } from '../formatos.ts';
import { ListaDeItens } from './ListaDeItens.tsx';
import { detalheDaFatura, itemDoFechamentoNaTela, NOME_DA_COLUNA, NOME_DA_LINHA, notaDaLista } from './textos.ts';

type Props = {
  mes: Mes;
  linha: LinhaDoFechamento;
  coluna: ColunaDoFechamento;
  /** Vazio quando o que havia no valor saiu dele com a lista aberta. */
  grupos: GrupoDoFechamento[];
  nomes: Nomes;
  /** Abre o lançamento ou a compra com este id. */
  aoAbrirItem: (id: string) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/** Um valor do quadro "Como o mês fecha" por dentro: o que saiu direto das contas e, depois, cada fatura. */
export function PainelDoFechamento({ mes, linha, coluna, grupos, nomes, aoAbrirItem, aoFechar, children }: Props) {
  const total = somar(grupos.map((g) => g.valorCentavos));
  return (
    <Painel titulo={`${NOME_DA_LINHA[linha]} · ${NOME_DA_COLUNA[coluna]}`} ocupado={false} foraFecha aoFechar={aoFechar}>
      <p className="totalDaLista">
        <span>{mesPorExtenso(mes)}</span>
        <strong className={corDoValor(total)}>{reais(total)}</strong>
      </p>
      <p className="fraco">{notaDaLista(linha, coluna)}</p>
      {grupos.length === 0 && <p>Nada aqui neste mês.</p>}
      {grupos.map(({ fatura, valorCentavos, itens }) => {
        const nome = fatura === null ? 'Lançamentos' : fatura.lancamento.descricao;
        return (
          <div key={fatura?.id ?? 'contas'} role="group" aria-label={nome} className="parte">
            <div className="daParte">
              <h3>{nome}</h3>
              {/* Sem fatura nenhuma, o subtotal é o total, que já está em cima. */}
              {(fatura !== null || grupos.length > 1) && <strong className="numero">{reais(valorCentavos)}</strong>}
              {fatura !== null && <small className="daFatura">{detalheDaFatura(fatura, itens)}</small>}
            </div>
            <ListaDeItens itens={itens.map((item) => itemDoFechamentoNaTela(item, linha, nomes))} aoAbrirItem={aoAbrirItem} />
          </div>
        );
      })}
      <footer className="acoes">
        <button type="button" className="discreto" onClick={aoFechar}>
          Fechar
        </button>
      </footer>
      {children}
    </Painel>
  );
}
