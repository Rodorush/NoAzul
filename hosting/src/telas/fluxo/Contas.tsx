import { useEffect, useRef } from 'react';
import type { Conferencia } from '../../regras/conferencia.ts';
import type { Fatura } from '../../regras/faturas.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { corDoSaldo, diaEMes, reais } from '../formatos.ts';
import { textoDaConferencia, textoSemConferencia } from './textos.ts';

type Props = {
  conferencia: Conferencia;
  /** As que ainda não foram pagas, de todos os cartões. */
  faturas: readonly Fatura[];
  nomes: Nomes;
  escolhida: string | null;
  aoEscolher: (conta: string | null) => void;
  aoAbrirFatura: (id: string) => void;
  /** Confere a conta escolhida ou, no total, todas. */
  aoConferir: () => void;
};

/**
 * O saldo de hoje no banco, no total e em cada conta, e de quando ele é, com o botão que o confere. O botão de
 * cada conta escolhe o que a lista mostra. Depois delas, um botão por fatura a pagar, com o gasto até agora, que a abre.
 */
export function Contas({ conferencia, faturas, nomes, escolhida, aoEscolher, aoAbrirFatura, aoConferir }: Props) {
  const semConferencia = escolhida === null ? textoSemConferencia(conferencia) : null;
  return (
    <>
      <div className="contas">
        <div role="group" aria-label="Contas">
          <Conta nome="Todas" saldo={conferencia.total} escolhida={escolhida === null} aoEscolher={() => aoEscolher(null)} />
          {conferencia.contas.map(({ conta, esperadoNoBanco }) => (
            <Conta
              key={conta.id}
              nome={nomes.conta(conta.id)}
              saldo={esperadoNoBanco}
              escolhida={escolhida === conta.id}
              aoEscolher={() => aoEscolher(conta.id)}
            />
          ))}
        </div>
        {faturas.length > 0 && (
          <div role="group" aria-label="Faturas a pagar">
            {faturas.map(({ id, lancamento }) => (
              <button key={id} type="button" className="conta" aria-haspopup="dialog" onClick={() => aoAbrirFatura(id)}>
                <span>
                  {lancamento.descricao} {diaEMes(lancamento.data)}
                </span>
                <strong>{reais(0 - lancamento.valorCentavos)}</strong>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="conferido">
        <p className="fraco">
          {textoDaConferencia(conferencia, escolhida)}
          {semConferencia && <span className="negativo"> {semConferencia}.</span>}
        </p>
        <button type="button" className="discreto" aria-haspopup="dialog" onClick={aoConferir}>
          Conferir
        </button>
      </div>
    </>
  );
}

type PropsDaConta = { nome: string; saldo: number | null; escolhida: boolean; aoEscolher: () => void };

function Conta({ nome, saldo, escolhida, aoEscolher }: PropsDaConta) {
  const botao = useRef<HTMLButtonElement>(null);
  // Na tela estreita, a faixa rola: a conta aberta por um aviso pode estar fora da vista.
  useEffect(() => {
    if (escolhida) botao.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [escolhida]);
  return (
    <button ref={botao} type="button" className="conta" aria-pressed={escolhida} onClick={aoEscolher}>
      <span>{nome}</span>
      {saldo === null ? <span className="fraco">sem conferência</span> : <strong className={corDoSaldo(saldo)}>{reais(saldo)}</strong>}
    </button>
  );
}
