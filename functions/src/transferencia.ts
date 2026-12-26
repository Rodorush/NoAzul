import { BANCOS } from './bancos.js';
import { classificar } from './classificar.js';
import { contaDo, descricao, diaDe, type Lancamento } from './lancar.js';
import type { Aviso, Conta, Pessoa } from './tipos.js';
import { nomeComparavel } from './valor.js';
import { maisProxima, repeticaoDe, type Vizinha } from './vizinhas.js';

/**
 * Os dois bancos avisam o mesmo Pix entre contas da casa com até esse intervalo, um antes ou depois do
 * outro.
 */
export const JANELA_PIX_MS = 5 * 60_000;

/** O lado do Pix que um aviso conta: a conta do banco dele, a pessoa da casa do outro lado e o sentido. */
interface Ponta {
  conta: Conta;
  /** O id da pessoa da casa que mandou ou recebeu. */
  outra: string;
  entra: boolean;
  valorCentavos: number;
}

/** O que o aviso de um Pix entre contas da casa vira. */
export type Destino =
  /**
   * A transferência da conta [de] para a [para]. O [par] é a captura do outro banco sobre o mesmo Pix,
   * ainda sem lançamento, que vira duplicada desta.
   */
  | { tipo: 'transferencia'; de: Conta; para: Conta; par?: Vizinha }
  /** O outro banco já avisou, e a captura dele, o [par], já está lançada. */
  | { tipo: 'jaLancada'; par: Vizinha }
  /** A outra pessoa tem mais de uma conta corrente, e o outro banco não avisou. */
  | { tipo: 'ambigua' };

/** O lado do Pix que o [aviso] conta, ou `null` se a outra pessoa não é da casa ou se o banco não acha a conta. */
function pontaDe(banco: string, aviso: Aviso, pessoas: Pessoa[], contas: Conta[]): Ponta | null {
  if (aviso.tipo !== 'entrada' && aviso.tipo !== 'saida') return null;
  const conta = contaDo(banco, contas);
  if (typeof conta === 'string') return null;
  const nome = aviso.pessoa && nomeComparavel(aviso.pessoa);
  const outra = aviso.propria
    ? conta.titular
    : nome && pessoas.find((p) => p.nomeCompleto && nomeComparavel(p.nomeCompleto) === nome)?.id;
  if (!outra) return null;
  return { conta, outra, entra: aviso.tipo === 'entrada', valorCentavos: aviso.valorCentavos };
}

/**
 * A conta do outro lado do Pix da [ponta], se é ele que a captura [v] conta: outra conta, sentido
 * contrário, mesmo valor e os mesmos dois titulares. Senão, `null`.
 */
function contaDoOutroLado(v: Vizinha, ponta: Ponta, pessoas: Pessoa[], contas: Conta[]): Conta | null {
  const r = classificar(v);
  const p = r.status === 'reconhecida' ? pontaDe(r.banco, r.aviso, pessoas, contas) : null;
  return p && p.entra !== ponta.entra && p.valorCentavos === ponta.valorCentavos && p.conta.id !== ponta.conta.id
    && p.outra === ponta.conta.titular && ponta.outra === p.conta.titular ? p.conta : null;
}

/** Se o aviso do outro banco sobre o mesmo Pix de [v] já é duplicada dela, sem contar a captura [exceto]. */
function temPar(v: Vizinha, vizinhas: Vizinha[], exceto: string): boolean {
  // A repetição de [v] e a captura da Carteira também são duplicadas dela, mas não são de outro banco.
  return vizinhas.some((o) =>
    o.id !== exceto && o.status === 'duplicada' && o.duplicadaDe === v.id && o.pacote !== v.pacote && BANCOS[o.pacote]);
}

/**
 * A captura do outro banco sobre o mesmo Pix de [esta], com a conta dela: a mais próxima, com até
 * [JANELA_PIX_MS] antes ou depois. Cada aviso tem um par só, para dois Pix iguais seguidos virarem duas
 * transferências. O par que já era desta, de uma leitura anterior, continua sendo.
 */
function parDe(esta: Vizinha, ponta: Ponta, vizinhas: Vizinha[], pessoas: Pessoa[], contas: Conta[]): { par: Vizinha; conta: Conta } | null {
  const contaDoPar = new Map<string, Conta>();
  for (const v of vizinhas) {
    if (v.id === esta.id || Math.abs(v.postedAtMs - esta.postedAtMs) > JANELA_PIX_MS) continue;
    const conta = contaDoOutroLado(v, ponta, pessoas, contas);
    if (conta) contaDoPar.set(v.id, conta);
  }
  const candidatas = vizinhas.filter((v) => contaDoPar.has(v.id));
  const par = candidatas.find((v) => v.status === 'duplicada' && v.duplicadaDe === esta.id)
    ?? maisProxima(esta, candidatas.filter((v) =>
      (v.status === 'lancada' || v.status === 'semCadastro' || (v.status === 'nova' && !repeticaoDe(v, vizinhas)))
      && !temPar(v, vizinhas, esta.id)));
  const conta = par && contaDoPar.get(par.id);
  return par && conta ? { par, conta } : null;
}

/**
 * O destino do [aviso] da captura [esta] quando ele é um Pix ou uma transferência entre contas da casa,
 * ou `null` quando ele é receita ou despesa.
 *
 * A outra conta sai do aviso do outro banco (`parDe`). Sem ele, é a única conta corrente ativa, com
 * banco, da outra pessoa. Se ela não tem nenhuma no app, o dinheiro veio de fora ou foi para fora.
 */
export function destinoDoPix(
  esta: Vizinha,
  banco: string,
  aviso: Aviso,
  vizinhas: Vizinha[],
  pessoas: Pessoa[],
  contas: Conta[],
): Destino | null {
  const ponta = pontaDe(banco, aviso, pessoas, contas);
  if (!ponta) return null;
  const sentido = (outra: Conta) => (ponta.entra ? { de: outra, para: ponta.conta } : { de: ponta.conta, para: outra });

  const doPar = parDe(esta, ponta, vizinhas, pessoas, contas);
  if (doPar?.par.status === 'lancada') return { tipo: 'jaLancada', par: doPar.par };
  if (doPar) return { tipo: 'transferencia', ...sentido(doPar.conta), par: doPar.par };
  const candidatas = contas.filter((c) =>
    !c.arquivada && c.tipo === 'caixa' && c.banco && c.titular === ponta.outra && c.id !== ponta.conta.id);
  if (candidatas.length === 0) return null;
  return candidatas.length === 1 ? { tipo: 'transferencia', ...sentido(candidatas[0]) } : { tipo: 'ambigua' };
}

/** A transferência de [de] para [para], dita pelo nome dos titulares. */
export function lancarTransferencia(
  captura: string,
  de: Conta,
  para: Conta,
  valorCentavos: number,
  postedAt: Date,
  pessoas: Pessoa[],
): Extract<Lancamento, { colecao: string }> {
  const nome = (c: Conta) => pessoas.find((p) => p.id === c.titular)?.nome ?? '';
  const texto = de.titular === para.titular
    ? `Transferência entre contas de ${nome(de)}`
    : `Transferência de ${nome(de)} para ${nome(para)}`;
  return gravada(captura, de, para, valorCentavos, postedAt, descricao(texto, 'Transferência'));
}

/**
 * A conta Dinheiro, do dinheiro em espécie: a conta corrente ativa sem banco. Com mais de uma, é a do
 * [titular], se ele tem uma só. Senão, `null`.
 */
function contaDinheiro(titular: string, contas: Conta[]): Conta | null {
  const semBanco = contas.filter((c) => !c.arquivada && c.tipo === 'caixa' && !c.banco);
  const candidatas = semBanco.length > 1 ? semBanco.filter((c) => c.titular === titular) : semBanco;
  return candidatas.length === 1 ? candidatas[0] : null;
}

/** O saque de [valorCentavos] na conta do [banco]: uma transferência dela para a conta Dinheiro. */
export function lancarSaque(captura: string, banco: string, valorCentavos: number, postedAt: Date, contas: Conta[]): Lancamento {
  const de = contaDo(banco, contas);
  if (typeof de === 'string') return { semCadastro: de };
  const para = contaDinheiro(de.titular, contas);
  if (!para) return { semCadastro: 'semContaDinheiro' };
  return gravada(captura, de, para, valorCentavos, postedAt, 'Saque');
}

/**
 * A transferência de [de] para [para] como o app a grava (`lancamento/Transferencia.kt`): a conta é o
 * lado do fluxo de caixa, a contraConta é o outro, e o valor leva o sinal do lado da conta. Com os dois
 * lados no fluxo, a conta é a de onde o dinheiro sai.
 */
function gravada(
  captura: string,
  de: Conta,
  para: Conta,
  valorCentavos: number,
  postedAt: Date,
  texto: string,
): Extract<Lancamento, { colecao: string }> {
  const sai = de.fluxoDeCaixa || !para.fluxoDeCaixa;
  return {
    colecao: 'transactions',
    id: `cap-${captura}`,
    dados: {
      data: diaDe(postedAt),
      descricao: texto,
      valorCentavos: sai ? -valorCentavos : valorCentavos,
      status: 'realizado',
      natureza: 'transferencia',
      origem: 'captura',
      conta: sai ? de.id : para.id,
      contraConta: sai ? para.id : de.id,
      captura,
    },
  };
}
