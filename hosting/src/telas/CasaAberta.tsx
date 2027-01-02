import type { Firestore } from 'firebase/firestore';
import { useMemo } from 'react';
import { gravacaoDaCasa } from '../casa/gravacao.ts';
import { useCasa } from '../casa/useCasa.ts';
import { useGeracao } from '../casa/useGeracao.ts';
import type { Usuario } from '../sessao/situacao.ts';
import { Cadastros } from './cadastros/Cadastros.tsx';
import { useAvisos } from './comum/BarraDeAviso.tsx';
import { FluxoDeCaixa } from './fluxo/FluxoDeCaixa.tsx';
import { useVista } from './fluxo/useVista.ts';
import { Menu } from './Menu.tsx';
import { Moldura } from './Moldura.tsx';
import { Patrimonio } from './patrimonio/Patrimonio.tsx';
import { Recorrencias } from './recorrencias/Recorrencias.tsx';
import { Relatorios } from './relatorios/Relatorios.tsx';
import { type Tela, useTela } from './useTela.ts';

type Props = { db: Firestore; hid: string; usuario: Usuario; aoSair: () => void; aoFalhar: (erro: unknown) => void };

const SEM_CONEXAO: Record<Tela, string> = {
  fluxo: 'Sem conexão. Estes números são de antes de ela cair.',
  relatorios: 'Sem conexão. Estes relatórios são de antes de ela cair.',
  patrimonio: 'Sem conexão. Estes saldos são de antes de ela cair.',
  recorrencias: 'Sem conexão. Estas recorrências são de antes de ela cair.',
  cadastros: 'Sem conexão. Estes cadastros são de antes de ela cair.',
};

/**
 * A casa ao vivo, lida uma vez para todas as telas. O que passa de uma tela para outra fica aqui: o mês, que é o
 * mesmo no fluxo de caixa e nos relatórios, a conta escolhida e os avisos, para a falha de uma gravação aparecer mesmo
 * depois da troca.
 */
export function CasaAberta({ db, hid, usuario, aoSair, aoFalhar }: Props) {
  const lida = useCasa(db, hid, aoFalhar);
  const gravacao = useMemo(() => gravacaoDaCasa(db, hid), [db, hid]);
  const avisos = useAvisos(gravacao);
  const vista = useVista();
  const { tela, irPara } = useTela();
  useGeracao(lida, gravacao);

  const conteudo = () => {
    if (lida === null) return <p role="status">Carregando…</p>;
    const { casa, pendentes, aoVivo } = lida;
    return (
      <>
        <p role="status" className="semConexao">
          {!aoVivo && SEM_CONEXAO[tela]}
        </p>
        {tela === 'fluxo' && <FluxoDeCaixa casa={casa} pendentes={pendentes} gravacao={gravacao} avisos={avisos} vista={vista} />}
        {tela === 'relatorios' && <Relatorios casa={casa} gravacao={gravacao} avisos={avisos} vista={vista} />}
        {tela === 'patrimonio' && <Patrimonio casa={casa} gravacao={gravacao} avisos={avisos} />}
        {tela === 'recorrencias' && <Recorrencias casa={casa} gravacao={gravacao} avisos={avisos} />}
        {tela === 'cadastros' && <Cadastros casa={casa} gravacao={gravacao} avisos={avisos} />}
      </>
    );
  };

  return (
    <Moldura usuario={usuario} aoSair={aoSair} menu={<Menu tela={tela} aoIr={irPara} />}>
      {conteudo()}
    </Moldura>
  );
}
