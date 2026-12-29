import type { Relatorio, Soma } from '../../regras/relatorio.ts';
import { corDoSaldo, mesPorExtenso, reais } from '../formatos.ts';
import { Medida } from './Medida.tsx';
import { textoMedia } from './textos.ts';

type Props = {
  relatorio: Relatorio;
  soma: Soma;
  /** Sem as barras, na soma que pode ser negativa em qualquer mês. */
  semBarras?: boolean;
};

/** Quanto a [soma] foi no mês à vista e em cada um dos anteriores, com a média. */
export function MesAMes({ relatorio: { meses, mesesDaMedia }, soma: { porMes, mediaCentavos }, semBarras = false }: Props) {
  const maximo = Math.max(...porMes, mediaCentavos ?? 0);
  const media = textoMedia(mediaCentavos);
  // O resultado é um saldo. Nas receitas e nas despesas, só o que vai contra o lado delas se destaca.
  const corDoMes = (centavos: number) => (semBarras || centavos < 0 ? corDoSaldo(centavos) : undefined);
  return (
    <>
      <h3>Mês a mês</h3>
      <ul className={semBarras ? 'mesAMes semBarras' : 'mesAMes'} aria-label="Mês a mês">
        {meses.map((mes, i) => (
          <li key={mes}>
            <span>
              {i === 0 ? <strong>{mesPorExtenso(mes)}</strong> : mesPorExtenso(mes)}
              {i > 0 && porMes[i] !== 0 && mesesDaMedia.length > 0 && !mesesDaMedia.includes(mes) && <small>fora da média</small>}
            </span>
            {!semBarras && <Medida valor={porMes[i]} media={null} maximo={maximo} />}
            <span className={`numero ${corDoMes(porMes[i]) ?? ''}`}>{reais(porMes[i])}</span>
          </li>
        ))}
      </ul>
      {media && <p className="fraco daMedia">{media}</p>}
    </>
  );
}
