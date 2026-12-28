import type { Dia } from '../../regras/dias.ts';
import type { MenorSaldo } from '../../regras/menorSaldo.ts';
import { textoDoMenorSaldo } from './textos.ts';

type Props = {
  menor: MenorSaldo;
  /** O que se espera no banco hoje no total. */
  noBanco: number | null;
  hoje: Dia;
  /** Abre o total no mês do dia. */
  aoAbrir: (dia: Dia) => void;
};

/**
 * O menor saldo do total até o fim do mês seguinte, em vermelho quando ele fica negativo. Aparece igual com uma
 * conta escolhida.
 */
export function AvisoDoMenorSaldo({ menor, noBanco, hoje, aoAbrir }: Props) {
  return (
    <button
      type="button"
      className={menor.primeiroNegativo === null ? 'aviso' : 'aviso negativo'}
      onClick={() => aoAbrir(menor.menor.data)}
    >
      <span>{semQuebrarValor(textoDoMenorSaldo(menor, hoje, noBanco))}</span>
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
