import type { Conta, Lancamento } from './modelos.ts';

/*
 * A transferência como o casal a vê, de uma conta para outra, e como ela é gravada: a `conta` é o lado do
 * fluxo de caixa, a `contraConta` é a outra conta própria, e o valor leva o sinal do lado da conta, negativo
 * quando o dinheiro sai dela. O aporte sai da conta do fluxo, e o resgate entra nela.
 */

type Partes = Pick<Lancamento, 'conta' | 'contraConta' | 'valorCentavos'>;

/**
 * Como gravar a transferência de [de] para [para]. A conta do lançamento é o [de], se ele é do fluxo de caixa
 * ou já era a conta do [original], e senão o [para]. Quando nenhum dos dois serve, fica o [de], e a validação
 * recusa.
 *
 * @param valor o valor transferido, positivo.
 * @param original o lançamento como está gravado, ou `null` numa transferência nova. A conta dele continua
 * valendo depois de sair do fluxo de caixa, e a transferência não vira de lado ao ser editada.
 */
export function transferencia(
  de: string,
  para: string,
  valor: number,
  contas: readonly Conta[],
  original: Pick<Lancamento, 'conta'> | null,
): Partes {
  const serveDeConta = (id: string) => id === original?.conta || contas.some((c) => c.id === id && c.fluxoDeCaixa);
  // O 0 na conta tira o sinal do zero.
  return serveDeConta(de) || !serveDeConta(para)
    ? { conta: de, contraConta: para, valorCentavos: 0 - valor }
    : { conta: para, contraConta: de, valorCentavos: valor };
}

/**
 * Como gravar a transferência que se repete, de [de] para [para]. A conta que saiu do fluxo de caixa dá lugar à outra
 * ponta, se ela está nele, e o previsto volta a nascer. Com as duas fora, a do [original] fica, e a transferência não
 * vira de lado.
 *
 * @param valor o valor transferido, positivo.
 * @param original a recorrência como está gravada, ou `null` numa nova.
 */
export function transferenciaDaRecorrencia(
  de: string,
  para: string,
  valor: number,
  contas: readonly Conta[],
  original: Pick<Lancamento, 'conta'> | null,
): Partes {
  const algumaNoFluxo = contas.some((c) => c.fluxoDeCaixa && (c.id === de || c.id === para));
  return transferencia(de, para, valor, contas, algumaNoFluxo ? null : original);
}

/**
 * De onde e para onde o dinheiro vai: o valor negativo sai da conta para a contraConta, e o positivo entra na
 * conta, vindo da contraConta. A conta `null` é o caixa todo, como na transferência importada.
 */
export function deEPara({ conta, contraConta, valorCentavos }: Partes): { de: string | null; para: string | null } {
  return valorCentavos < 0 ? { de: conta, para: contraConta } : { de: contraConta, para: conta };
}
