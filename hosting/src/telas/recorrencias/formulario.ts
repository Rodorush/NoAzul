import { centavosDe, paraEditar } from '../../regras/dinheiro.ts';
import type { Recorrencia } from '../../regras/modelos.ts';
import { diaValido } from '../../regras/recorrencias.ts';

/* O formulário da recorrência, sem a tela: o que cada campo guarda e o que sai dele. */

/** Os campos como estão na tela. Os vazios são `''`. */
export type Campos = {
  natureza: Recorrencia['natureza'];
  valor: string;
  descricao: string;
  regra: Recorrencia['regra'];
  dia: string;
  conta: string;
  categoria: string;
  valorConfirmado: boolean;
};

export const CAMPOS_NOVOS: Campos = {
  natureza: 'despesa',
  valor: '',
  descricao: '',
  regra: 'fixo',
  dia: '',
  conta: '',
  categoria: '',
  valorConfirmado: false,
};

/** Os campos de uma recorrência como está gravada. */
export function camposDe(r: Recorrencia): Campos {
  return {
    natureza: r.natureza,
    valor: paraEditar(r.valorCentavos),
    descricao: r.descricao,
    regra: r.regra,
    dia: String(r.dia),
    conta: r.conta ?? '',
    categoria: r.categoria ?? '',
    valorConfirmado: r.valorConfirmado,
  };
}

/** O dia digitado, ou `null` se não vale na regra escolhida. */
export function diaDigitado({ dia, regra }: Campos): number | null {
  const limpo = dia.trim();
  return /^\d{1,2}$/.test(limpo) && diaValido(regra, Number(limpo)) ? Number(limpo) : null;
}

/** Se os [campos] têm o que o Salvar precisa. O resto a validação confere ao salvar. */
export function podeSalvar(campos: Campos): boolean {
  return (centavosDe(campos.valor) ?? 0) > 0 && campos.descricao.trim() !== '' && diaDigitado(campos) !== null;
}

/**
 * A recorrência que os [campos] gravam. Só vale com o [podeSalvar]. O último mês gerado e o arquivamento são os do
 * servidor, e a gravação os mantém.
 */
export function recorrenciaDe(campos: Campos, id: string): Recorrencia {
  const centavos = centavosDe(campos.valor) ?? 0;
  return {
    id,
    descricao: campos.descricao.trim(),
    valorCentavos: campos.natureza === 'receita' ? centavos : 0 - centavos,
    natureza: campos.natureza,
    regra: campos.regra,
    dia: diaDigitado(campos) ?? 0,
    conta: campos.conta || null,
    categoria: campos.categoria || null,
    geradoAte: null,
    arquivada: false,
    valorConfirmado: campos.valorConfirmado,
  };
}
