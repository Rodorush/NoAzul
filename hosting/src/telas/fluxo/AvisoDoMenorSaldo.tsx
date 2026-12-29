import type { Conferencia } from '../../regras/conferencia.ts';
import type { Dia } from '../../regras/dias.ts';
import { avisoNoVermelho, type MenorSaldo } from '../../regras/menorSaldo.ts';
import { textoDoMenorSaldo, textoNoChequeEspecial } from './textos.ts';

type Props = {
  menor: MenorSaldo;
  /** De onde saem o que se espera no banco hoje e o cheque especial das contas. */
  conferencia: Conferencia;
  hoje: Dia;
  /** Abre o total no mês do dia. */
  aoAbrir: (dia: Dia) => void;
};

/**
 * O menor saldo do total até o fim do mês seguinte: em vermelho quando o do banco já é negativo, e em laranja quando
 * ele ainda vai ficar, com o que passa do cheque especial das contas. Aparece igual com uma conta escolhida.
 */
export function AvisoDoMenorSaldo({ menor, conferencia, hoje, aoAbrir }: Props) {
  const aviso = avisoNoVermelho(menor, hoje, conferencia.total);
  const noCheque = textoNoChequeEspecial(menor, hoje, conferencia);
  const cor = aviso === null ? '' : aviso === 'jaEsta' || aviso === 'jaEstaEPiora' ? 'negativo' : 'noLaranja';
  return (
    <button type="button" className={`aviso ${cor}`} onClick={() => aoAbrir(menor.menor.data)}>
      <span>
        {semQuebrarValor(textoDoMenorSaldo(menor, hoje, conferencia.total))}
        {noCheque && `. ${noCheque}`}
      </span>
      <span aria-hidden="true">›</span>
    </button>
  );
}

/** O valor negativo fica numa linha só: o navegador quebraria entre o "-" e o "R$". */
function semQuebrarValor(texto: string) {
  return texto.split(/(-R\$\s[\d.,]*\d)/).map((parte, i) =>
    i % 2 === 0 ? (
      parte
    ) : (
      <span key={i} className="curta">
        {parte}
      </span>
    ),
  );
}
