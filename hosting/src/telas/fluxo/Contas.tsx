import { useEffect, useRef } from 'react';
import type { Conferencia } from '../../regras/conferencia.ts';
import type { Dia, Mes } from '../../regras/dias.ts';
import type { Fatura } from '../../regras/faturas.ts';
import { ehProjecao, repeteOHoje, type SaldoNoFim } from '../../regras/fluxoDoMes.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { corDoSaldo, corDoValor, diaEMes, mesCurto, reais } from '../formatos.ts';
import { ehProjetada, textoDaConferencia, textoDoChequeEspecial, textoDoGasto, textoSemConferencia } from './textos.ts';

type Props = {
  conferencia: Conferencia;
  hoje: Dia;
  /** O mês à vista. */
  mes: Mes;
  /** O saldo no fim do [mes], no total, com `null`, ou na conta do id. */
  noFim: (conta: string | null) => SaldoNoFim | null;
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
 * O saldo de hoje no banco e o do fim do mês à vista, se ele não for só o mesmo, no total e em cada conta, e de quando é
 * o do banco, com o botão que o confere. O botão de cada conta escolhe o que a lista mostra, e a escolhida diz quanto se
 * pode gastar com o cheque especial. Depois delas, um botão por fatura a pagar, que a abre, com o gasto até agora e
 * quanto ela deve somar no fechamento.
 */
export function Contas(props: Props) {
  const { conferencia, hoje, mes, noFim, faturas, nomes, escolhida, aoEscolher, aoAbrirFatura, aoConferir } = props;
  const semConferencia = escolhida === null ? textoSemConferencia(conferencia) : null;
  const chequeEspecial = textoDoChequeEspecial(conferencia, escolhida);
  const daConta = (id: string | null, saldo: number | null): Valor[] => {
    if (saldo === null) return [];
    const hojeNoBanco = { rotulo: 'hoje', centavos: saldo, cor: corDoSaldo(saldo, false) };
    const final = noFim(id);
    // O mês de antes da primeira conferência não tem saldo final.
    if (final === null || repeteOHoje(final, saldo)) return [hojeNoBanco];
    const { saldoCentavos } = final;
    return [hojeNoBanco, { rotulo: `fim de ${mesCurto(mes)}`, centavos: saldoCentavos, cor: corDoSaldo(saldoCentavos, ehProjecao(final, hoje)) }];
  };
  return (
    <>
      <div className="contas">
        <div role="group" aria-label="Contas">
          <Conta nome="Todas" valores={daConta(null, conferencia.total)} escolhida={escolhida === null} aoEscolher={() => aoEscolher(null)} />
          {conferencia.contas.map(({ conta, esperadoNoBanco }) => (
            <Conta
              key={conta.id}
              nome={nomes.conta(conta.id)}
              valores={daConta(conta.id, esperadoNoBanco)}
              escolhida={escolhida === conta.id}
              aoEscolher={() => aoEscolher(conta.id)}
            />
          ))}
        </div>
        {faturas.length > 0 && (
          <div role="group" aria-label="Faturas a pagar">
            {faturas.map((fatura) => (
              <button key={fatura.id} type="button" className="conta" aria-haspopup="dialog" onClick={() => aoAbrirFatura(fatura.id)}>
                <span className="nome">{`${fatura.lancamento.descricao} ${diaEMes(fatura.lancamento.data)}`}</span>
                <Valores valores={daFatura(fatura, hoje)} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="conferido">
        <div className="fraco">
          <p>
            {textoDaConferencia(conferencia, escolhida)}
            {semConferencia && <span className="negativo"> {semConferencia}.</span>}
          </p>
          {chequeEspecial && <p>{chequeEspecial}</p>}
        </div>
        <button type="button" className="discreto" aria-haspopup="dialog" onClick={aoConferir}>
          Conferir
        </button>
      </div>
    </>
  );
}

/** O valor de agora e o projetado de uma conta ou de uma fatura, cada um com o que ele é. */
type Valor = { rotulo: string; centavos: number; cor: string | undefined };

/** A despesa vem sem o sinal, e é ele que dá a cor. */
function daFatura(fatura: Fatura, hoje: Dia): Valor[] {
  const { lancamento, noFluxo } = fatura;
  const valor = (rotulo: string, centavos: number, projetado: boolean) => ({
    rotulo,
    centavos: 0 - centavos,
    cor: projetado ? corDoSaldo(centavos, true) : corDoValor(centavos),
  });
  return [
    valor(textoDoGasto(fatura, hoje), lancamento.valorCentavos, false),
    ...(ehProjetada(fatura) ? [valor('ao fechar', noFluxo.valorCentavos, true)] : []),
  ];
}

function Valores({ valores }: { valores: readonly Valor[] }) {
  return valores.map(({ rotulo, centavos, cor }) => (
    <span key={rotulo} className="doTopo">
      <small>{`${rotulo} `}</small>
      <strong className={cor}>{reais(centavos)}</strong>
    </span>
  ));
}

type PropsDaConta = { nome: string; valores: readonly Valor[]; escolhida: boolean; aoEscolher: () => void };

function Conta({ nome, valores, escolhida, aoEscolher }: PropsDaConta) {
  const botao = useRef<HTMLButtonElement>(null);
  // Na tela estreita, a faixa rola: a conta aberta por um aviso pode estar fora da vista.
  useEffect(() => {
    if (escolhida) botao.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [escolhida]);
  return (
    <button ref={botao} type="button" className="conta" aria-pressed={escolhida} onClick={aoEscolher}>
      <span className="nome">{nome}</span>
      {valores.length === 0 ? <span className="fraco">sem conferência</span> : <Valores valores={valores} />}
    </button>
  );
}
