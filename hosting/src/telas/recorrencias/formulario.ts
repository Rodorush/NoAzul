import { centavosDe, paraEditar } from '../../regras/dinheiro.ts';
import type { Conta, Recorrencia } from '../../regras/modelos.ts';
import { diaValido } from '../../regras/recorrencias.ts';
import { deEPara, transferencia } from '../../regras/transferencia.ts';
import { dataValida } from '../comum/datas.ts';

/* O formulário da recorrência, sem a tela: o que cada campo guarda e o que sai dele. */

/** Os campos como estão na tela. Os vazios são `''`. A transferência vai de uma conta para outra, sem categoria. */
export type Campos = {
  natureza: Recorrencia['natureza'];
  valor: string;
  descricao: string;
  regra: Recorrencia['regra'];
  dia: string;
  inicio: string;
  conta: string;
  categoria: string;
  de: string;
  para: string;
  valorConfirmado: boolean;
};

export const CAMPOS_NOVOS: Campos = {
  natureza: 'despesa',
  valor: '',
  descricao: '',
  regra: 'fixo',
  dia: '',
  inicio: '',
  conta: '',
  categoria: '',
  de: '',
  para: '',
  valorConfirmado: false,
};

/** Os campos de uma recorrência como está gravada. */
export function camposDe(r: Recorrencia): Campos {
  const pontas = r.natureza === 'transferencia' ? deEPara(r) : { de: null, para: null };
  return {
    natureza: r.natureza,
    valor: paraEditar(r.valorCentavos),
    descricao: r.descricao,
    regra: r.regra,
    dia: String(r.dia),
    inicio: r.inicio ?? '',
    conta: r.conta ?? '',
    categoria: r.categoria ?? '',
    de: pontas.de ?? '',
    para: pontas.para ?? '',
    valorConfirmado: r.valorConfirmado,
  };
}

/** Troca o tipo. A conta já escolhida vira a origem da transferência. */
export function comNatureza(campos: Campos, natureza: Campos['natureza']): Campos {
  return { ...campos, natureza, de: natureza === 'transferencia' && campos.de === '' ? campos.conta : campos.de };
}

/** O dia digitado, ou o número de semanas, ou `null` se não vale na regra escolhida. */
export function diaDigitado({ dia, regra }: Campos): number | null {
  const limpo = dia.trim();
  return /^\d{1,2}$/.test(limpo) && diaValido(regra, Number(limpo)) ? Number(limpo) : null;
}

/** Se os [campos] têm o que o Salvar precisa. O resto a validação confere ao salvar. */
export function podeSalvar(campos: Campos): boolean {
  if ((centavosDe(campos.valor) ?? 0) === 0 || campos.descricao.trim() === '' || diaDigitado(campos) === null) return false;
  if (campos.regra === 'semanas' && !dataValida(campos.inicio)) return false;
  return campos.natureza !== 'transferencia' || (campos.de !== '' && campos.para !== '' && campos.de !== campos.para);
}

/**
 * A recorrência que os [campos] gravam. Só vale com o [podeSalvar]. O último mês gerado e o arquivamento são os do
 * servidor, e a gravação os mantém.
 *
 * @param original a recorrência como está gravada, ou `null` numa nova.
 */
export function recorrenciaDe(campos: Campos, id: string, contas: readonly Conta[], original: Recorrencia | null): Recorrencia {
  const centavos = centavosDe(campos.valor) ?? 0;
  const { de, para } = campos;
  const algumaNoFluxo = contas.some((c) => c.fluxoDeCaixa && (c.id === de || c.id === para));
  const daNatureza =
    campos.natureza === 'transferencia'
      ? // A conta que saiu do fluxo de caixa dá lugar à outra ponta, se ela está nele, e o previsto volta a nascer. Com as
        // duas fora, a gravada fica, e a transferência não vira de lado.
        { ...transferencia(de, para, centavos, contas, algumaNoFluxo ? null : original), categoria: null }
      : {
          valorCentavos: campos.natureza === 'receita' ? centavos : 0 - centavos,
          conta: campos.conta || null,
          contraConta: null,
          categoria: campos.categoria || null,
        };
  return {
    id,
    descricao: campos.descricao.trim(),
    ...daNatureza,
    natureza: campos.natureza,
    regra: campos.regra,
    dia: diaDigitado(campos) ?? 0,
    inicio: campos.regra === 'semanas' ? campos.inicio : null,
    geradoAte: null,
    arquivada: false,
    valorConfirmado: campos.valorConfirmado,
  };
}
