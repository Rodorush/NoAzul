import { useId, useLayoutEffect, useRef } from 'react';
import type { Dia } from '../../regras/dias.ts';
import type { Fatura } from '../../regras/faturas.ts';
import { diaMesEAno, reais } from '../formatos.ts';
import { type Nomes, semSinal, textoDaProjecao, textoDasDatas, textoDoItem, textoDoValor } from './textos.ts';

type Props = { fatura: Fatura; nomes: Nomes; hoje: Dia; aoFechar: () => void };

/**
 * A fatura de um cartão com as compras do ciclo, só de leitura. Na tela larga, um painel à direita; na
 * estreita, a tela toda. A compra estornada aparece riscada, e o crédito do estorno, numa linha própria.
 */
export function PainelDaFatura({ fatura, nomes, hoje, aoFechar }: Props) {
  const titulo = useId();
  const dialogo = useRef<HTMLDialogElement>(null);
  const { lancamento } = fatura;
  const projecao = textoDaProjecao(fatura);

  // O fechar antes de sair da página devolve o foco à linha que abriu a fatura.
  useLayoutEffect(() => {
    const aberto = dialogo.current;
    aberto?.showModal();
    return () => aberto?.close();
  }, []);

  return (
    <dialog
      ref={dialogo}
      className="painel"
      aria-labelledby={titulo}
      onClick={(e) => e.target === dialogo.current && aoFechar()}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onClose={() => !dialogo.current?.open && aoFechar()}
    >
      <div className="conteudo">
        <header>
          <h2 id={titulo}>{fatura.derivada.descricao}</h2>
          <button type="button" className="discreto" onClick={aoFechar}>
            Fechar
          </button>
        </header>
        <p>{textoDasDatas(fatura, nomes, hoje)}</p>
        <div>
          <p className="total">
            {semSinal(lancamento.valorCentavos)}
            {lancamento.status === 'realizado' && <span className="fraco"> paga em {diaMesEAno(lancamento.data)}</span>}
          </p>
          <p className="fraco">{textoDoValor(fatura)}</p>
          {projecao && <p className="fraco">{projecao}</p>}
        </div>
        <h3>Compras</h3>
        {fatura.itens.length === 0 && <p>Nenhuma compra lançada nesta fatura.</p>}
        <ul className="compras">
          {fatura.itens.map((item) => {
            const { nome, detalhe } = textoDoItem(item, nomes);
            const Risco = item.situacao === 'riscado' ? 's' : 'span';
            return (
              <li key={`${item.compra.id}-${item.situacao}-${item.parcela}`}>
                <div>
                  <Risco>{nome}</Risco>
                  <small>{detalhe}</small>
                </div>
                <Risco className="numero">{reais(item.valorCentavos)}</Risco>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
