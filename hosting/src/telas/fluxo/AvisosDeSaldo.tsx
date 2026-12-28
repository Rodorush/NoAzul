import { type Conferencia, noBanco } from '../../regras/conferencia.ts';
import type { Dia } from '../../regras/dias.ts';
import type { MenorSaldo, MenoresSaldos } from '../../regras/menorSaldo.ts';
import { textoDoMenorSaldo, textoNenhumaNoVermelho, textoNoVermelho } from './textos.ts';

type Props = {
  menores: MenoresSaldos;
  conferencia: Conferencia;
  escolhida: string | null;
  hoje: Dia;
  /** Abre a conta, ou o total, com `null`, no mês do dia. */
  aoAbrir: (conta: string | null, dia: Dia) => void;
};

/**
 * O menor saldo até o fim do mês seguinte. No total, uma linha por conta que fica no vermelho, ou uma só, que
 * diz que nenhuma fica. Com uma conta escolhida, o menor saldo dela, mesmo positivo. A conta sem conferência
 * não tem linha: a faixa das contas já diz que falta.
 */
export function AvisosDeSaldo({ menores, conferencia, escolhida, hoje, aoAbrir }: Props) {
  const linha = (m: MenorSaldo, texto: string) => (
    <li key={m.conta?.id ?? 'total'}>
      <button
        type="button"
        className={m.primeiroNegativo === null ? 'aviso' : 'aviso negativo'}
        onClick={() => aoAbrir(m.conta?.id ?? null, m.menor.data)}
      >
        <span>{semQuebrarValor(texto)}</span>
        <span aria-hidden="true">›</span>
      </button>
    </li>
  );

  if (escolhida !== null) {
    const daConta = menores.contas.find((m) => m.conta?.id === escolhida);
    return daConta && <ul className="avisos">{linha(daConta, textoDoMenorSaldo(daConta, menores.ate, hoje))}</ul>;
  }
  if (menores.noVermelho.length > 0) {
    return (
      <ul className="avisos">
        {menores.noVermelho.map((m) => linha(m, textoNoVermelho(m, hoje, noBanco(conferencia, m.conta?.id ?? null))))}
      </ul>
    );
  }
  return menores.contas.length > 0 && <p className="fraco">{textoNenhumaNoVermelho(menores.ate, conferencia)}</p>;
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
