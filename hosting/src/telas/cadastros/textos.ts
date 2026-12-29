import { type Cadastro, type Cadastros, debitaFatura, NOME_DO_BANCO, resumoDaPessoa } from '../../regras/cadastros.ts';
import type { ContaNaConferencia } from '../../regras/conferencia.ts';
import type { Cartao, Categoria, Conta, Pessoa } from '../../regras/modelos.ts';
import { DESCONHECIDO } from '../comum/opcoes.ts';
import { reais } from '../formatos.ts';
import type { Parte } from './formulario.ts';

/* As listas dos cadastros como a tela as mostra, com as palavras do app (`strings.xml`). */

/** As abas, na ordem do app. */
export const ABAS: Record<Parte, string> = { pessoas: 'Pessoas', contas: 'Contas', cartoes: 'Cartões', categorias: 'Categorias' };

export const TITULO_DO_NOVO: Record<Parte, string> = {
  pessoas: 'Nova pessoa',
  contas: 'Nova conta',
  cartoes: 'Novo cartão',
  categorias: 'Nova categoria',
};

export const TEXTO_DO_TIPO: Record<Conta['tipo'], string> = { caixa: 'Conta corrente', investimento: 'Investimento' };

export const LISTA_VAZIA: Record<Parte, string> = {
  pessoas: 'Nenhuma pessoa cadastrada. A pessoa é titular de contas e cartões.',
  contas: 'Nenhuma conta cadastrada.',
  cartoes: 'Nenhum cartão cadastrado.',
  categorias: 'Nenhuma categoria cadastrada.',
};

/** @property sub a subcategoria e a subconta, que vêm recuadas logo abaixo da mãe. */
export type LinhaDoCadastro = { cadastro: Cadastro; detalhe: string; sub: boolean };

/**
 * As linhas da aba, em ordem de nome, sem as arquivadas a não ser que [comArquivados].
 *
 * @param foraDoFluxo o saldo das contas fora do fluxo de caixa, pelo id: ele só aparece aqui.
 */
export function linhasDe(
  parte: Parte,
  casa: Cadastros,
  comArquivados: boolean,
  foraDoFluxo: ReadonlyMap<string, ContaNaConferencia> = new Map(),
): LinhaDoCadastro[] {
  if (parte === 'categorias') return linhasDasCategorias(casa.categorias, comArquivados);
  const detalhe = ({ parte, valor }: Exclude<Cadastro, { parte: 'categorias' }>) => {
    if (parte === 'pessoas') return textoDaPessoa(valor, casa);
    if (parte === 'cartoes') return textoDoCartao(valor, casa);
    return textoDaConta(valor, casa, foraDoFluxo.get(valor.id)?.esperadoNoBanco ?? null);
  };
  const aVista = (c: { arquivada: boolean }) => comArquivados || !c.arquivada;
  // A conta arquivada continua à vista enquanto tiver subconta ativa.
  const comSubconta = parte === 'contas' ? casa.contas.filter(aVista).map((c) => c.mae) : [];
  return casa[parte]
    .filter((c) => aVista(c) || comSubconta.includes(c.id))
    .map((valor) => {
      const cadastro = { parte, valor } as Exclude<Cadastro, { parte: 'categorias' }>;
      return linha(cadastro, detalhe(cadastro), cadastro.parte === 'contas' && cadastro.valor.mae !== null);
    });
}

/** O que falta cadastrar antes de criar um item na aba, ou `null` se nada falta. */
export function oQueFalta(parte: Parte, { pessoas, contas }: Cadastros): string | null {
  if (parte !== 'contas' && parte !== 'cartoes') return null;
  if (pessoas.every((p) => p.arquivada)) return 'Cadastre antes uma pessoa, que é a titular.';
  if (parte === 'cartoes' && !contas.some((c) => debitaFatura(c) && !c.arquivada)) {
    return 'Cadastre antes uma conta corrente no fluxo de caixa, onde a fatura é debitada.';
  }
  return null;
}

/** O detalhe com as [partes] que há, como "Conta corrente · Ana · Inter". */
const juntas = (partes: readonly (string | false | null)[]) => partes.filter((p) => p).join(' · ');

const linha = (cadastro: Cadastro, detalhe: string, sub = false): LinhaDoCadastro => ({
  cadastro,
  detalhe: juntas([cadastro.valor.arquivada && 'Arquivado', detalhe]),
  sub,
});

const nomeEm = (cadastros: readonly { id: string; nome: string }[], id: string) =>
  cadastros.find((c) => c.id === id)?.nome ?? DESCONHECIDO;

function textoDaPessoa(pessoa: Pessoa, casa: Cadastros): string {
  const { contas, cartoes, entrouNoApp } = resumoDaPessoa(pessoa, casa);
  // O cartão só aparece quando há. A conta, sempre, para "conta" não ser lida como login.
  return juntas([
    contas === 0 ? 'Nenhuma conta' : `${contas} ${contas === 1 ? 'conta' : 'contas'}`,
    cartoes > 0 && `${cartoes} ${cartoes === 1 ? 'cartão' : 'cartões'}`,
    entrouNoApp ? 'Entrou no app' : 'Ainda não entrou no app',
  ]);
}

function textoDaConta(conta: Conta, { pessoas, contas }: Cadastros, saldo: number | null): string {
  const { tipo, titular, banco, fluxoDeCaixa, mae, chequeEspecialCentavos } = conta;
  return juntas([
    mae !== null && `Subconta de ${nomeEm(contas, mae)}`,
    TEXTO_DO_TIPO[tipo],
    nomeEm(pessoas, titular),
    banco && NOME_DO_BANCO[banco],
    fluxoDeCaixa && 'no fluxo de caixa',
    saldo !== null && `saldo de ${reais(saldo)}`,
    chequeEspecialCentavos !== null && `cheque especial de ${reais(chequeEspecialCentavos)}`,
  ]);
}

function textoDoCartao(cartao: Cartao, { pessoas, contas }: Cadastros): string {
  const { banco, finais, limiteCentavos } = cartao;
  return juntas([
    banco && NOME_DO_BANCO[banco],
    nomeEm(pessoas, cartao.titular),
    `fecha dia ${cartao.diaFechamento}, vence dia ${cartao.diaVencimento}`,
    `débito em ${nomeEm(contas, cartao.contaDebito)}`,
    finais.length > 0 && `finais ${finais.join(', ')}`,
    limiteCentavos !== null && `limite de ${reais(limiteCentavos)}`,
  ]);
}

/** Cada categoria seguida das subcategorias dela. A arquivada continua à vista enquanto tiver subcategoria ativa. */
function linhasDasCategorias(categorias: readonly Categoria[], comArquivados: boolean): LinhaDoCadastro[] {
  const aVista = (c: Categoria) => comArquivados || !c.arquivada;
  const maes = categorias.filter((c) => c.mae === null);
  const daMae = (mae: Categoria) => categorias.filter((c) => c.mae === mae.id && aVista(c));
  const comMae = (sub: Categoria, mae: string) => linha({ parte: 'categorias', valor: sub }, `Subcategoria de ${mae}`, true);
  const naOrdem = maes.flatMap((mae) => {
    const subs = daMae(mae).map((sub) => comMae(sub, mae.nome));
    return aVista(mae) || subs.length > 0 ? [linha({ parte: 'categorias', valor: mae }, 'Categoria'), ...subs] : [];
  });
  // Nada se apaga, e a categoria não some. Se sumir, as subcategorias dela continuam à vista.
  const orfas = categorias.filter((c) => c.mae !== null && aVista(c) && !maes.some((mae) => mae.id === c.mae));
  return [...naOrdem, ...orfas.map((sub) => comMae(sub, DESCONHECIDO))];
}
