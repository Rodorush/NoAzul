import type { ReactNode } from 'react';
import type { Mes } from '../../regras/dias.ts';
import type { Casa } from '../../regras/modelos.ts';
import type { Relatorio, SaldoDaCategoria } from '../../regras/relatorio.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { corDoSaldo } from '../formatos.ts';
import { MesAMes } from './MesAMes.tsx';
import { ParteDaLista } from './ParteDaLista.tsx';
import { itemNaTela, nomeDaParte, nomeDoGrupo, SOBRE_O_SALDO_DA_CATEGORIA, textoEm12Meses } from './textos.ts';

type Props = {
  id: string;
  relatorio: Relatorio;
  /** `undefined` quando a categoria ficou só com receita, ou só com despesa, com o painel aberto. */
  saldo: SaldoDaCategoria | undefined;
  casa: Casa;
  nomes: Nomes;
  /** O mês de hoje: até ele encerrar, o saldo é projeção. */
  mesDeHoje: Mes;
  /** Abre o lançamento ou a compra com este id. */
  aoAbrirItem: (id: string) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/** O saldo de uma categoria por dentro: o mês a mês, e as subcategorias com o que entrou e o que saiu no mês à vista. */
export function PainelDoSaldo({ id, relatorio, saldo, casa, nomes, mesDeHoje, aoAbrirItem, aoFechar, children }: Props) {
  const { mes, meses } = relatorio;
  const cor = (centavos: number) => corDoSaldo(centavos, mes >= mesDeHoje);
  return (
    <Painel titulo={`${nomeDoGrupo(id, casa.categorias)} · Saldo`} ocupado={false} foraFecha aoFechar={aoFechar}>
      {saldo === undefined ? (
        <p>Esta categoria não tem mais receita e despesa nos 12 meses.</p>
      ) : (
        <>
          <p className="fraco">{SOBRE_O_SALDO_DA_CATEGORIA}</p>
          <MesAMes
            relatorio={{ meses: meses.slice(0, saldo.porMes.length), mesesDaMedia: [] }}
            soma={{ porMes: saldo.porMes, mediaCentavos: null }}
            saldoDesde={mesDeHoje}
          />
          <p className={`daMedia ${cor(saldo.em12MesesCentavos) ?? ''}`}>{textoEm12Meses(saldo)}</p>
          {saldo.partes.map((parte) => (
            <ParteDaLista
              key={parte.categoria ?? 'direto'}
              nome={nomeDaParte(parte.categoria, saldo.partes, casa.categorias)}
              valorCentavos={parte.valorCentavos}
              cor={cor(parte.valorCentavos)}
              detalhe={textoEm12Meses(parte)}
              itens={parte.itens.map(({ item, valorCentavos }) => ({ ...itemNaTela(item, nomes), valorCentavos }))}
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
