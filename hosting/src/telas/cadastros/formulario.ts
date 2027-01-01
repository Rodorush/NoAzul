import {
  type Banco,
  type Cadastro,
  type Cadastros,
  debitaFatura,
  diaDoCartaoValido,
  erroDoNome,
  fechaEmDiaUtil,
  finaisDigitados,
  NOME_COMPLETO_MAX,
} from '../../regras/cadastros.ts';
import { centavosDe, paraEditar } from '../../regras/dinheiro.ts';
import type { Conta } from '../../regras/modelos.ts';
import type { Opcao } from '../comum/campos.tsx';

/* O formulário dos cadastros, sem a tela: o que cada campo guarda e o que sai dele. */

/** O que se cadastra. É a aba da tela. */
export type Parte = Cadastro['parte'];

/**
 * Os campos como estão na tela. Os vazios são `''`, e cada parte usa só os dela.
 *
 * @property fluxoDeCaixa `null` até ser tocada, na conta nova: ela segue o tipo.
 * @property banco `null` até ser tocado, no cartão novo: ele é o da conta de débito.
 * @property mae a categoria de cima, na subcategoria.
 * @property contaMae a conta corrente de cima, na subconta.
 * @property recebeCashback a marca da subconta. Sem a [contaMae], ela não vale.
 * @property chequeEspecial o valor digitado, só da conta corrente.
 * @property limite o do cartão, como foi digitado.
 */
export type Campos = {
  nome: string;
  nomeCompleto: string;
  tipo: Conta['tipo'];
  fluxoDeCaixa: boolean | null;
  titular: string;
  banco: Banco | '' | null;
  contaDebito: string;
  diaFechamento: string;
  diaVencimento: string;
  finais: string;
  mae: string;
  contaMae: string;
  recebeCashback: boolean;
  chequeEspecial: string;
  limite: string;
};

const VAZIOS: Campos = {
  nome: '',
  nomeCompleto: '',
  tipo: 'caixa',
  fluxoDeCaixa: null,
  titular: '',
  banco: null,
  contaDebito: '',
  diaFechamento: '',
  diaVencimento: '',
  finais: '',
  mae: '',
  contaMae: '',
  recebeCashback: false,
  chequeEspecial: '',
  limite: '',
};

/** Os campos de um cadastro novo. O titular e a conta de débito já vêm escolhidos quando só há um. */
export function camposNovos(casa: Cadastros): Campos {
  return { ...VAZIOS, titular: unica(titulares(casa, null)), contaDebito: unica(contasDeDebito(casa, null)) };
}

/** Os campos de um cadastro como está gravado. */
export function camposDe({ parte, valor: v }: Cadastro): Campos {
  switch (parte) {
    case 'pessoas':
      return { ...VAZIOS, nome: v.nome, nomeCompleto: v.nomeCompleto ?? '' };
    case 'contas':
      return {
        ...VAZIOS,
        nome: v.nome,
        tipo: v.tipo,
        fluxoDeCaixa: v.fluxoDeCaixa,
        titular: v.titular,
        banco: v.banco ?? '',
        contaMae: v.mae ?? '',
        recebeCashback: v.recebeCashback,
        chequeEspecial: limiteParaEditar(v.chequeEspecialCentavos),
      };
    case 'cartoes':
      return {
        ...VAZIOS,
        nome: v.nome,
        titular: v.titular,
        contaDebito: v.contaDebito,
        diaFechamento: String(v.diaFechamento),
        diaVencimento: String(v.diaVencimento),
        banco: v.banco ?? '',
        finais: v.finais.join(', '),
        limite: limiteParaEditar(v.limiteCentavos),
      };
    case 'categorias':
      return { ...VAZIOS, nome: v.nome, mae: v.mae ?? '' };
  }
}

/** A marca do fluxo de caixa: a tocada ou, na conta nova, a do tipo. */
export function noFluxo({ fluxoDeCaixa, tipo }: Campos): boolean {
  return fluxoDeCaixa ?? tipo === 'caixa';
}

/** A conta corrente de cima, ou `null` se a conta não é subconta. A conta nova pode tê-la escolhido antes de voltar a corrente. */
export function maeEscolhida({ tipo, contaMae }: Campos): string | null {
  return (tipo === 'investimento' && contaMae) || null;
}

/** O banco escolhido ou, no cartão novo, o da conta de débito. `''` é sem banco. */
export function bancoDos({ banco, contaDebito }: Campos, { contas }: Cadastros): Banco | '' {
  return banco ?? contas.find((c) => c.id === contaDebito)?.banco ?? '';
}

/** O limite do cartão ou o cheque especial como ele fica no campo, vazio sem nenhum. */
function limiteParaEditar(centavos: number | null): string {
  return centavos === null ? '' : paraEditar(centavos);
}

/** O limite digitado em centavos, ou `null` sem nenhum. Só vale com o [limiteValido]. */
function limiteDigitado(texto: string): number | null {
  return texto.trim() === '' ? null : centavosDe(texto);
}

/** Se o campo do limite está vazio, que é sem limite, ou tem um valor maior que zero. */
export function limiteValido(texto: string): boolean {
  return texto.trim() === '' || (centavosDe(texto) ?? 0) > 0;
}

/** O dia digitado, ou `null` se não vale. */
export function diaDigitado(texto: string): number | null {
  const limpo = texto.trim();
  return /^\d{1,2}$/.test(limpo) && diaDoCartaoValido(Number(limpo)) ? Number(limpo) : null;
}

/** Se os [campos] têm o que o Salvar precisa. O resto a validação confere ao salvar. */
export function podeSalvar(parte: Parte, campos: Campos): boolean {
  if (erroDoNome(campos.nome.trim()) !== null) return false;
  switch (parte) {
    case 'pessoas':
      return campos.nomeCompleto.trim().length <= NOME_COMPLETO_MAX;
    case 'contas':
      return campos.titular !== '' && (campos.tipo !== 'caixa' || limiteValido(campos.chequeEspecial));
    case 'cartoes':
      return (
        campos.titular !== '' &&
        campos.contaDebito !== '' &&
        diaDigitado(campos.diaFechamento) !== null &&
        diaDigitado(campos.diaVencimento) !== null &&
        finaisDigitados(campos.finais) !== null &&
        limiteValido(campos.limite)
      );
    case 'categorias':
      return true;
  }
}

/**
 * O cadastro que os [campos] gravam. Só vale com o [podeSalvar].
 *
 * @param gravado o cadastro como está na casa, ou `null` num novo.
 */
export function cadastroDe(parte: Parte, campos: Campos, id: string, gravado: Cadastro | null, casa: Cadastros): Cadastro {
  const comuns = { id, nome: campos.nome.trim(), arquivada: gravado?.valor.arquivada ?? false };
  const banco = bancoDos(campos, casa) || null;
  switch (parte) {
    case 'pessoas': {
      const entrouNoApp = gravado?.parte === 'pessoas' && gravado.valor.entrouNoApp;
      return { parte, valor: { ...comuns, nomeCompleto: campos.nomeCompleto.trim() || null, entrouNoApp } };
    }
    case 'contas': {
      const { tipo, titular } = campos;
      const mae = maeEscolhida(campos);
      const recebeCashback = mae !== null && campos.recebeCashback;
      // A conta nova pode ter o valor digitado antes de virar investimento.
      const chequeEspecialCentavos = tipo === 'caixa' ? limiteDigitado(campos.chequeEspecial) : null;
      const daConta = { tipo, titular, banco, fluxoDeCaixa: noFluxo(campos), mae, recebeCashback, chequeEspecialCentavos };
      return { parte, valor: { ...comuns, ...daConta } };
    }
    case 'cartoes': {
      const { titular, contaDebito } = campos;
      const dias = {
        diaFechamento: diaDigitado(campos.diaFechamento) ?? 0,
        diaVencimento: diaDigitado(campos.diaVencimento) ?? 0,
      };
      const finais = finaisDigitados(campos.finais) ?? [];
      return { parte, valor: { ...comuns, titular, contaDebito, ...dias, banco, finais, limiteCentavos: limiteDigitado(campos.limite) } };
    }
    case 'categorias':
      return { parte, valor: { ...comuns, mae: campos.mae || null } };
  }
}

/**
 * Se os campos mudam o dia em que a fatura do cartão [gravado] fecha ou vence: as compras antigas dele mudam de fatura.
 * O banco também muda, quando só um dos dois, o escolhido ou o gravado, fecha só em dia útil.
 */
export function mudaAFatura(campos: Campos, gravado: Cadastro | null): boolean {
  if (gravado?.parte !== 'cartoes') return false;
  const [fechamento, vencimento] = [diaDigitado(campos.diaFechamento), diaDigitado(campos.diaVencimento)];
  if (fechamento === null || vencimento === null) return false;
  return (
    fechamento !== gravado.valor.diaFechamento ||
    vencimento !== gravado.valor.diaVencimento ||
    fechaEmDiaUtil(campos.banco || null) !== fechaEmDiaUtil(gravado.valor.banco)
  );
}

/** O cadastro do [id], ou `null` se a casa não o tem. */
export function acharCadastro(casa: Cadastros, parte: Parte, id: string): Cadastro | null {
  const valor = casa[parte].find((c) => c.id === id);
  return valor === undefined ? null : ({ parte, valor } as Cadastro);
}

/** As pessoas ativas, mais a [atual] se ela foi arquivada. */
export function titulares({ pessoas }: Cadastros, atual: string | null): Opcao[] {
  return pessoas.filter((p) => p.id === atual || !p.arquivada);
}

/** As contas ativas em que a fatura pode ser debitada, mais a [atual] se foi arquivada. */
export function contasDeDebito({ contas }: Cadastros, atual: string | null): Opcao[] {
  return contas.filter((c) => debitaFatura(c) && (c.id === atual || !c.arquivada));
}

/** As contas correntes ativas, que podem ter subconta, mais a [atual] se foi arquivada. */
export function contasMaes({ contas }: Cadastros, atual: string | null): Opcao[] {
  return contas.filter((c) => c.tipo === 'caixa' && (c.id === atual || !c.arquivada));
}

/** As categorias de primeiro nível ativas em que a do [id] pode ficar, mais a [atual] se foi arquivada. */
export function maes({ categorias }: Cadastros, id: string, atual: string | null): Opcao[] {
  return categorias.filter((c) => c.mae === null && c.id !== id && (c.id === atual || !c.arquivada));
}

function unica(opcoes: readonly Opcao[]): string {
  return opcoes.length === 1 ? opcoes[0].id : '';
}
