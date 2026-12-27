import type { Firestore } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { useCasa } from '../../casa/useCasa.ts';
import { useHoje } from '../../casa/useHoje.ts';
import { casaNoDia } from '../../regras/casaNoDia.ts';
import { type Dia, maisMeses, mesDe } from '../../regras/dias.ts';
import { fluxoDoMes } from '../../regras/fluxoDoMes.ts';
import type { Casa } from '../../regras/modelos.ts';
import { mesPorExtenso } from '../formatos.ts';
import { AvisosDeSaldo } from './AvisosDeSaldo.tsx';
import { Contas } from './Contas.tsx';
import { ListaDoMes } from './ListaDoMes.tsx';
import { PainelDaFatura } from './PainelDaFatura.tsx';
import { linhaNaTela, nomesDe } from './textos.ts';
import { useFaturaAberta } from './useFaturaAberta.ts';

type Props = { db: Firestore; hid: string; aoFalhar: (erro: unknown) => void };

/** O fluxo de caixa da casa, só de leitura e ao vivo. */
export function FluxoDeCaixa({ db, hid, aoFalhar }: Props) {
  const lida = useCasa(db, hid, aoFalhar);
  if (lida === null) return <p role="status">Carregando…</p>;
  return (
    <>
      <p role="status" className="semConexao">
        {!lida.aoVivo && 'Sem conexão. Estes números são de antes de ela cair.'}
      </p>
      <FluxoDaCasa casa={lida.casa} />
    </>
  );
}

/**
 * O fluxo de caixa de um mês, no total ou numa conta, com o saldo de hoje no banco e os avisos no topo. Começa
 * no mês de hoje e no total. O mês e a conta ficam só na memória: no endereço, eles iriam para o histórico do
 * navegador.
 */
function FluxoDaCasa({ casa }: { casa: Casa }) {
  const hoje = useHoje();
  const [mes, setMes] = useState(() => mesDe(hoje));
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const { aberta, abrir, fechar } = useFaturaAberta();

  const { faturas, movimento, conferencia, menores } = useMemo(() => casaNoDia(casa, hoje), [casa, hoje]);
  // A conta que saiu do fluxo de caixa ou foi arquivada volta ao total.
  const conta = conferencia.contas.some((c) => c.conta.id === escolhida) ? escolhida : null;
  const fluxo = useMemo(() => fluxoDoMes(movimento, mes, conta), [movimento, mes, conta]);
  const nomes = useMemo(() => nomesDe(casa), [casa]);
  const linhas = useMemo(() => {
    const porId = new Map(faturas.map((f) => [f.id, f]));
    return fluxo.linhas.map((linha) => linhaNaTela(linha, porId, nomes, hoje));
  }, [fluxo, faturas, nomes, hoje]);

  // A fatura que some com a tela aberta, como a da última compra apagada no celular, fecha o painel.
  const fatura = faturas.find((f) => f.id === aberta) ?? null;
  const sumiu = aberta !== null && fatura === null;
  useEffect(() => {
    if (sumiu) fechar();
  }, [sumiu, fechar]);

  const abrirNoDia = (id: string | null, dia: Dia) => {
    setEscolhida(id);
    setMes(mesDe(dia));
  };

  return (
    <section className="fluxo" aria-label="Fluxo de caixa">
      <Contas conferencia={conferencia} escolhida={conta} aoEscolher={setEscolhida} />
      <AvisosDeSaldo menores={menores} conferencia={conferencia} escolhida={conta} hoje={hoje} aoAbrir={abrirNoDia} />
      <div className="mes">
        <button type="button" className="seta" aria-label="Mês anterior" onClick={() => setMes(maisMeses(mes, -1))}>
          ‹
        </button>
        <h2 aria-live="polite">{mesPorExtenso(mes)}</h2>
        <button type="button" className="seta" aria-label="Próximo mês" onClick={() => setMes(maisMeses(mes, 1))}>
          ›
        </button>
      </div>
      <ListaDoMes fluxo={fluxo} linhas={linhas} aoAbrirFatura={abrir} />
      {fatura && <PainelDaFatura key={fatura.id} fatura={fatura} nomes={nomes} hoje={hoje} aoFechar={fechar} />}
    </section>
  );
}
