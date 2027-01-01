import type { ReactNode } from 'react';
import type { Casa } from '../../regras/modelos.ts';
import type { Grupo, Relatorio } from '../../regras/relatorio.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { mesPorExtenso, reais } from '../formatos.ts';
import { MesAMes } from './MesAMes.tsx';
import { ParteDaLista } from './ParteDaLista.tsx';
import { itemNaTela, nomeDaParte, nomeDoGrupo, SOBRE_O_GRUPO, textoMedia } from './textos.ts';

type Props = {
  id: string;
  relatorio: Relatorio;
  /** `undefined` quando o que havia nele saiu, como o último item que ganhou categoria. */
  grupo: Grupo | undefined;
  casa: Casa;
  nomes: Nomes;
  /** Abre o lançamento ou a compra com este id. */
  aoAbrirItem: (id: string) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/** Uma linha do relatório por dentro: o mês a mês, e as subcategorias com o que cada uma tem no mês à vista. */
export function PainelDoGrupo({ id, relatorio, grupo, casa, nomes, aoAbrirItem, aoFechar, children }: Props) {
  const podeMudar = grupo?.podeMudarCentavos ?? 0;
  const sobre = SOBRE_O_GRUPO[id as Grupo['tipo']];
  return (
    <Painel titulo={nomeDoGrupo(id, casa.categorias)} ocupado={false} foraFecha aoFechar={aoFechar}>
      {sobre && <p className="fraco">{sobre}</p>}
      {grupo === undefined ? (
        <p>Nada aqui neste mês nem nos 12 anteriores.</p>
      ) : (
        <>
          <MesAMes relatorio={relatorio} soma={grupo} />
          {podeMudar !== 0 && <p className="fraco">{`Em ${mesPorExtenso(relatorio.mes)}, ${reais(podeMudar)} ainda pode mudar.`}</p>}
          {grupo.partes.map((parte) => (
            <ParteDaLista
              key={parte.categoria ?? 'direto'}
              nome={nomeDaParte(parte.categoria, grupo.partes, casa.categorias)}
              valorCentavos={parte.valorCentavos}
              detalhe={textoMedia(parte.mediaCentavos)}
              itens={parte.itens.map((item) => itemNaTela(item, nomes))}
              aoAbrirItem={aoAbrirItem}
            />
          ))}
        </>
      )}
      <footer className="acoes">
        <button type="button" className="discreto" onClick={aoFechar}>
          Fechar
        </button>
      </footer>
      {children}
    </Painel>
  );
}
