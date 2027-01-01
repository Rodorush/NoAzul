import type { Cartao, Casa, Categoria, Conta, Pessoa } from './modelos.ts';
import { comparavel } from './sugestaoDeCategoria.ts';

/*
 * Os cadastros da casa: pessoas, contas, cartões e categorias. As mesmas regras de `firestore.rules`, para o erro
 * aparecer no formulário, e quatro que só a tela confere: a conta que debita um cartão ativo fica no fluxo de caixa, o
 * final não se repete no mesmo banco, a categoria que tem subcategorias não vira subcategoria, e a categoria ativa não
 * repete o nome de outra do mesmo nível.
 */

/**
 * Os bancos de uma conta ou de um cartão, com o id que o Firestore guarda. É por ele que a Cloud Function acha onde
 * o aviso do banco cai: os ids são os de `functions/src/bancos.ts`.
 */
export const NOME_DO_BANCO = {
  nubank: 'Nubank',
  inter: 'Inter',
  mercadopago: 'Mercado Pago',
  bradesco: 'Bradesco',
  bb: 'Banco do Brasil',
  itau: 'Itaú',
  xp: 'XP',
  caixa: 'Caixa',
  picpay: 'PicPay',
  paypal: 'PayPal',
} as const;

export type Banco = keyof typeof NOME_DO_BANCO;

export const BANCOS_DO_CADASTRO = Object.keys(NOME_DO_BANCO) as Banco[];

/**
 * Os bancos em que a fatura só fecha em dia útil: o dia do fechamento que cai em fim de semana ou feriado passa para o
 * dia útil mais perto. Só entra o banco em que isso foi visto nas faturas. Nos outros, ela fecha no dia do cartão, seja
 * qual for.
 */
export const FECHAM_EM_DIA_UTIL: readonly Banco[] = ['inter'];

/** Se a fatura do cartão do [banco] só fecha em dia útil. O cartão sem banco fecha no dia dele. */
export function fechaEmDiaUtil(banco: Banco | null): boolean {
  return banco !== null && FECHAM_EM_DIA_UTIL.includes(banco);
}

/** Tamanho máximo do nome, em caracteres. */
export const NOME_MAX = 60;

/** Tamanho máximo do nome completo da pessoa, em caracteres. */
export const NOME_COMPLETO_MAX = 100;

export const DIA_MIN = 1;
export const DIA_MAX = 31;

/** Quantos finais um cartão tem no máximo. */
export const FINAIS_MAX = 10;

/** Um cadastro, com a parte da casa em que ele fica. */
export type Cadastro =
  | { parte: 'pessoas'; valor: Pessoa }
  | { parte: 'contas'; valor: Conta }
  | { parte: 'cartoes'; valor: Cartao }
  | { parte: 'categorias'; valor: Categoria };

export type Cadastros = Pick<Casa, Cadastro['parte']>;

/**
 * O que impede um cadastro de ser salvo.
 *
 * - `contaDebitaCartao`: a conta debita um cartão ativo e não pode sair do fluxo de caixa.
 * - `finaisInvalidos`: um final sem 4 dígitos ou repetido, ou mais de [FINAIS_MAX] finais.
 * - `finalRepetido`: o final já é de outro cartão ativo do mesmo banco, e o aviso não saberia em qual cair.
 * - `subcontaInvalida`: a subconta não é um investimento, ou a mãe dela não é uma conta corrente. É também o erro de quem
 *   recebe o cashback sem ser subconta.
 * - `cashbackRepetido`: outra subconta ativa da mesma mãe já recebe o cashback, e o aviso não saberia em qual cair.
 * - `chequeEspecialInvalido`: o cheque especial não é maior que zero, ou a conta não é corrente.
 * - `limiteInvalido`: o limite do cartão não é maior que zero.
 * - `temSubcategoria`: a categoria tem subcategorias, mesmo arquivadas, e dentro de outra viraria um terceiro nível.
 * - `nomeRepetido`: outra categoria ativa do mesmo nível já tem o nome, sem diferença de acento, maiúscula ou espaço, e o
 *   relatório dividiria o gasto entre as duas.
 */
export type ErroDoCadastro =
  | 'nomeVazio'
  | 'nomeLongo'
  | 'nomeCompletoLongo'
  | 'titularInvalido'
  | 'contaDebitoInvalida'
  | 'contaDebitaCartao'
  | 'diaInvalido'
  | 'finaisInvalidos'
  | 'finalRepetido'
  | 'maeInvalida'
  | 'subcontaInvalida'
  | 'cashbackRepetido'
  | 'chequeEspecialInvalido'
  | 'limiteInvalido'
  | 'tipoImutavel'
  | 'temSubcategoria'
  | 'nomeRepetido';

/**
 * Primeiro erro do [cadastro] diante dos outros cadastros da casa, ou `null` se ele pode ser salvo. O cadastro cujo
 * id já está em [base] é uma alteração do que está lá. O nome já chega sem espaço nas pontas.
 */
export function validarCadastro(cadastro: Cadastro, base: Cadastros): ErroDoCadastro | null {
  const doNome = erroDoNome(cadastro.valor.nome);
  if (doNome !== null) return doNome;
  switch (cadastro.parte) {
    case 'pessoas':
      return (cadastro.valor.nomeCompleto?.length ?? 0) > NOME_COMPLETO_MAX ? 'nomeCompletoLongo' : null;
    case 'contas':
      return erroDaConta(cadastro.valor, base);
    case 'cartoes':
      return erroDoCartao(cadastro.valor, base);
    case 'categorias':
      return erroDaCategoria(cadastro.valor, base);
  }
}

export function erroDoNome(nome: string): 'nomeVazio' | 'nomeLongo' | null {
  if (nome.trim() === '') return 'nomeVazio';
  return nome.length > NOME_MAX ? 'nomeLongo' : null;
}

export function diaDoCartaoValido(dia: number): boolean {
  return Number.isInteger(dia) && dia >= DIA_MIN && dia <= DIA_MAX;
}

/**
 * Os finais digitados, como "0001, 5678", na ordem e sem repetir, ou `null` quando algum não tem 4 dígitos. Vírgula,
 * espaço e ponto e vírgula separam.
 */
export function finaisDigitados(texto: string): string[] | null {
  const partes = [...new Set(texto.split(/[,; ]/).map((parte) => parte.trim()).filter((parte) => parte !== ''))];
  return partes.every(ehFinal) ? partes : null;
}

/** Quantas contas e cartões ativos a [pessoa] tem como titular, e se ela já entrou no app. */
export type ResumoDaPessoa = { contas: number; cartoes: number; entrouNoApp: boolean };

export function resumoDaPessoa({ id, entrouNoApp }: Pessoa, { contas, cartoes }: Pick<Casa, 'contas' | 'cartoes'>): ResumoDaPessoa {
  const dela = (c: Conta | Cartao) => c.titular === id && !c.arquivada;
  return { contas: contas.filter(dela).length, cartoes: cartoes.filter(dela).length, entrouNoApp };
}

/** A ordem alfabética dos nomes nas telas, sem diferença de maiúscula e com o acento no lugar da letra. */
export const ORDEM_DOS_NOMES = new Intl.Collator('pt-BR', { sensitivity: 'accent' });

/**
 * As [categorias] em ordem alfabética, cada uma seguida das subcategorias dela, também em ordem. A que não está dentro
 * de uma de primeiro nível fica no fim, para nenhuma sumir da tela.
 */
export function categoriasNaOrdem(categorias: readonly Categoria[]): Categoria[] {
  const porNome = categorias.toSorted((a, b) => ORDEM_DOS_NOMES.compare(a.nome, b.nome));
  const maes = porNome.filter((c) => c.mae === null);
  const idsDasMaes = new Set(maes.map((c) => c.id));
  return [
    ...maes.flatMap((mae) => [mae, ...porNome.filter((c) => c.mae === mae.id)]),
    ...porNome.filter((c) => c.mae !== null && !idsDasMaes.has(c.mae)),
  ];
}

/** Se a fatura de um cartão pode ser debitada na [conta]: a corrente, no fluxo de caixa. */
export function debitaFatura({ tipo, fluxoDeCaixa }: Conta): boolean {
  return tipo === 'caixa' && fluxoDeCaixa;
}

/** As [contas] na ordem em que vêm, com cada subconta logo depois da mãe. A que não acha a mãe fica onde estava. */
export function subcontasDepoisDaMae(contas: readonly Conta[]): Conta[] {
  const ids = new Set(contas.map((c) => c.id));
  const temMae = ({ mae }: Conta) => mae !== null && ids.has(mae);
  return contas.filter((c) => !temMae(c)).flatMap((conta) => [conta, ...contas.filter((c) => c.mae === conta.id)]);
}

/** O nome de cada conta por id, como as telas o mostram. A subconta vem com a mãe: "Nubank › Reserva". */
export function nomesDasContas(contas: readonly Conta[]): Map<string, string> {
  const porId = new Map(contas.map((c) => [c.id, c.nome]));
  const nomeDe = ({ nome, mae }: Conta) => {
    const daMae = mae === null ? undefined : porId.get(mae);
    return daMae === undefined ? nome : `${daMae} › ${nome}`;
  };
  return new Map(contas.map((c) => [c.id, nomeDe(c)]));
}

function erroDaConta(conta: Conta, base: Cadastros): ErroDoCadastro | null {
  const anterior = base.contas.find((c) => c.id === conta.id);
  if (!titularExiste(conta.titular, base)) return 'titularInvalido';
  if (anterior !== undefined && anterior.tipo !== conta.tipo) return 'tipoImutavel';
  if ((conta.mae !== null || conta.recebeCashback) && !subcontaValida(conta, base)) return 'subcontaInvalida';
  const recebe = (c: Conta) => c.recebeCashback && !c.arquivada && c.mae === conta.mae;
  if (recebe(conta) && base.contas.some((outra) => outra.id !== conta.id && recebe(outra))) return 'cashbackRepetido';
  const { chequeEspecialCentavos } = conta;
  if (chequeEspecialCentavos !== null && (chequeEspecialCentavos <= 0 || conta.tipo !== 'caixa')) return 'chequeEspecialInvalido';
  if (!conta.fluxoDeCaixa && base.cartoes.some((k) => !k.arquivada && k.contaDebito === conta.id)) return 'contaDebitaCartao';
  return null;
}

/** O tipo não muda, e assim a subconta nunca é mãe de outra. */
function subcontaValida({ tipo, mae }: Conta, base: Cadastros): boolean {
  return tipo === 'investimento' && base.contas.some((c) => c.id === mae && c.tipo === 'caixa');
}

function erroDoCartao(cartao: Cartao, base: Cadastros): ErroDoCadastro | null {
  const { finais } = cartao;
  if (!titularExiste(cartao.titular, base)) return 'titularInvalido';
  if (!base.contas.some((c) => c.id === cartao.contaDebito && debitaFatura(c))) return 'contaDebitoInvalida';
  if (!diaDoCartaoValido(cartao.diaFechamento) || !diaDoCartaoValido(cartao.diaVencimento)) return 'diaInvalido';
  if (finais.length > FINAIS_MAX || !finais.every(ehFinal) || new Set(finais).size !== finais.length) return 'finaisInvalidos';
  const repete = (outro: Cartao) =>
    outro.id !== cartao.id && !outro.arquivada && outro.banco === cartao.banco && outro.finais.some((final) => finais.includes(final));
  if (!cartao.arquivada && base.cartoes.some(repete)) return 'finalRepetido';
  return cartao.limiteCentavos !== null && cartao.limiteCentavos <= 0 ? 'limiteInvalido' : null;
}

function erroDaCategoria(categoria: Categoria, base: Cadastros): ErroDoCadastro | null {
  if (categoria.mae !== null) {
    const mae = base.categorias.find((c) => c.id === categoria.mae);
    if (mae === undefined || mae.mae !== null || mae.id === categoria.id) return 'maeInvalida';
    if (base.categorias.some((c) => c.mae === categoria.id)) return 'temSubcategoria';
  }
  const nome = comparavel(categoria.nome);
  const repete = (outra: Categoria) =>
    outra.id !== categoria.id && !outra.arquivada && outra.mae === categoria.mae && comparavel(outra.nome) === nome;
  return !categoria.arquivada && base.categorias.some(repete) ? 'nomeRepetido' : null;
}

const ehFinal = (texto: string) => /^[0-9]{4}$/.test(texto);

const titularExiste = (titular: string, base: Cadastros) => base.pessoas.some((p) => p.id === titular);
