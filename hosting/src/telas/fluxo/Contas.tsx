import { useEffect, useRef } from 'react';
import type { Conferencia } from '../../regras/conferencia.ts';
import { reais } from '../formatos.ts';
import { textoDaConferencia, textoSemConferencia } from './textos.ts';

type Props = { conferencia: Conferencia; escolhida: string | null; aoEscolher: (conta: string | null) => void };

/** O saldo de hoje no banco, no total e em cada conta, e de quando ele é. O botão escolhe o que a lista mostra. */
export function Contas({ conferencia, escolhida, aoEscolher }: Props) {
  const semConferencia = escolhida === null ? textoSemConferencia(conferencia) : null;
  return (
    <>
      <div role="group" aria-label="Contas" className="contas">
        <Conta nome="Todas" saldo={conferencia.total} escolhida={escolhida === null} aoEscolher={() => aoEscolher(null)} />
        {conferencia.contas.map(({ conta, esperadoNoBanco }) => (
          <Conta
            key={conta.id}
            nome={conta.nome}
            saldo={esperadoNoBanco}
            escolhida={escolhida === conta.id}
            aoEscolher={() => aoEscolher(conta.id)}
          />
        ))}
      </div>
      <p className="fraco">
        {textoDaConferencia(conferencia, escolhida)}
        {semConferencia && <span className="negativo"> {semConferencia}.</span>}
      </p>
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

/** O saldo negativo em vermelho: é quando o dinheiro sai do azul. */
export function corDoSaldo(centavos: number): string | undefined {
  return centavos < 0 ? 'negativo' : undefined;
}
