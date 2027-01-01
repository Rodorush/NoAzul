import type { Mes } from '../../regras/dias.ts';
import type { Relatorio, Soma } from '../../regras/relatorio.ts';
import { corDoSaldo, corDoValor, mesPorExtenso, reais } from '../formatos.ts';
import { Medida } from './Medida.tsx';
import { textoMedia } from './textos.ts';

type Props = {
  relatorio: Pick<Relatorio, 'meses' | 'mesesDaMedia'>;
  soma: Pick<Soma, 'porMes' | 'mediaCentavos'>;
  /** O mês de hoje, no que é um saldo, como o resultado: real no mês encerrado e projeção nos outros. Ele vai sem as barras. */
  saldoDesde?: Mes;
};

/** Quanto a [soma] foi no mês à vista e em cada um dos anteriores, com a média. */
export function MesAMes({ relatorio: { meses, mesesDaMedia }, soma: { porMes, mediaCentavos }, saldoDesde }: Props) {
  const semBarras = saldoDesde !== undefined;
  const maximo = Math.max(...porMes, mediaCentavos ?? 0);
  const media = textoMedia(mediaCentavos);
  const corDoMes = (centavos: number, mes: Mes) => {
    if (saldoDesde !== undefined) return corDoSaldo(centavos, mes >= saldoDesde);
    // Nas receitas e nas despesas, só o que vai contra o lado delas se destaca.
    return centavos < 0 ? corDoValor(centavos) : undefined;
  };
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
            <span className={`numero ${corDoMes(porMes[i], mes) ?? ''}`}>{reais(porMes[i])}</span>
          </li>
        ))}
      </ul>
      {media && <p className="fraco daMedia">{media}</p>}
    </>
  );
}
