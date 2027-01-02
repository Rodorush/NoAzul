import {
  collection,
  deleteField,
  doc,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  runTransaction,
  Timestamp,
  type Transaction,
} from 'firebase/firestore';
import { comBaixa } from '../regras/baixa.ts';
import type { Cadastro } from '../regras/cadastros.ts';
import { comPrevista } from '../regras/compraPrevista.ts';
import {
  camposDoCadastro,
  type Documento,
  documentoDaAncora,
  documentoDaCompra,
  documentoDaRecorrencia,
  documentoDoLancamento,
  idDaAncora,
  semVazios,
} from '../regras/documento.ts';
import type { Dia } from '../regras/dias.ts';
import type { Ancora, Compra, Conta, Lancamento, Recorrencia } from '../regras/modelos.ts';
import type { MudancaDeNome } from '../regras/nomesDosLugares.ts';
import { expiraEm, type Pendente, STATUS_PENDENTES } from '../regras/pendente.ts';
import { confirmado } from '../regras/previsto.ts';
import { aGerar, aoSalvar, mesesGerados, ocorrencias } from '../regras/recorrencias.ts';
import { codigoDoErro, registrarFalha } from '../registro.ts';
import { comPrazo, FalhaDeRede } from '../sessao/rede.ts';
import { lancamentoDe, recorrenciaDe } from './leitura.ts';
import { COLECOES } from './observarCasa.ts';

const PRAZO_MS = 10_000;

/** O que o casal grava à mão: um lançamento do fluxo de caixa ou uma compra no cartão. */
export type Item = { parte: 'lancamentos'; valor: Lancamento } | { parte: 'compras'; valor: Compra };

/**
 * Como a gravação terminou.
 *
 * - `feito`: o servidor confirmou.
 * - `sumiu`: o item foi apagado em outro aparelho, o previsto já foi pago nele ou o aviso já saiu da caixa de entrada,
 *   e nada foi gravado.
 * - `mudou`: o que o formulário abriu como previsto já foi pago, e nada foi gravado. O formulário continua com o que o
 *   casal digitou.
 * - `recusado`: o servidor recusou, e nada foi gravado.
 * - `semConexao`: a gravação não chegou a sair daqui, e nada foi gravado.
 * - `semResposta`: a gravação saiu, e a resposta não voltou. Não dá para saber se ela valeu.
 */
export type Resultado = 'feito' | 'sumiu' | 'mudou' | 'recusado' | 'semConexao' | 'semResposta';

/**
 * As gravações na casa. Nenhuma lança erro, e todas podem ser repetidas: a segunda deixa o mesmo que a
 * primeira.
 */
export type Gravacao = {
  /** Um id para o item novo. Ele nasce antes de salvar, para salvar de novo não criar outro. */
  novoId: () => string;
  /**
   * Grava o [item] inteiro ou, no que veio do push e da planilha, só o que o casal muda.
   *
   * @param novo o item pode não existir ainda. Sem isso, o que foi apagado em outro aparelho não volta.
   * @param manterEstorno o casal não mexeu no estorno da compra, e fica o que está no servidor. O aviso do banco pode
   * tê-lo marcado agora mesmo, e nada o marcaria de novo.
   * @param nome o nome que o casal deu ao lugar do [item], ou tirou dele. Os dois são gravados, ou nenhum.
   */
  salvar: (item: Item, novo: boolean, manterEstorno?: boolean, nome?: MudancaDeNome | null) => Promise<Resultado>;
  /**
   * Grava o [editado], que o formulário abriu como previsto. O que já foi pago, como por um aviso do banco que chegou com
   * o formulário aberto, fica como está.
   */
  salvarPrevisto: (editado: Lancamento) => Promise<Resultado>;
  /**
   * Confirma o valor do [previsto]: grava só a marca ou, na fatura, a soma das compras, que a tela mostra. O que já foi
   * pago, ou está com outro valor, como em outro aparelho, fica como está.
   */
  confirmar: (previsto: Lancamento) => Promise<Resultado>;
  /** Grava só a [categoria] do [item]. O que já ganhou uma, como em outro aparelho, fica como está. */
  categorizar: (item: Item, categoria: string) => Promise<Resultado>;
  /**
   * Apaga o [item]. O que já não existe conta como apagado.
   *
   * @param eraPrevisto se o formulário abriu com ele previsto. O que já foi pago fica como está, e o resultado é `mudou`.
   */
  apagar: (item: Item, eraPrevisto?: boolean) => Promise<Resultado>;
  /** Recria o [item] apagado, com o mesmo id. O que já voltou por outro aparelho fica como está. */
  devolver: (item: Item) => Promise<Resultado>;
  /**
   * Dá baixa no [previsto] com o lançamento [doBanco], que veio do aviso: o previsto fica pago, com o dia e o valor
   * dele, e ele sai, as duas coisas ou nenhuma.
   */
  darBaixa: (previsto: Lancamento, doBanco: Lancamento) => Promise<Resultado>;
  /** Desfaz a baixa: o [previsto] volta a ser como era, e o lançamento [doBanco] volta à lista. */
  desfazerBaixa: (previsto: Lancamento, doBanco: Lancamento) => Promise<Resultado>;
  /**
   * Confirma a compra [prevista] com a compra [doBanco], que veio do aviso: a do banco fica, com o que o casal tinha dito
   * na prevista, e a prevista sai, as duas coisas ou nenhuma.
   */
  confirmarPrevista: (prevista: Compra, doBanco: Compra) => Promise<Resultado>;
  /** Desfaz a confirmação: a [prevista] volta à fatura, e a compra [doBanco] volta a ser como era. */
  desfazerPrevista: (prevista: Compra, doBanco: Compra) => Promise<Resultado>;
  /**
   * Grava o [item] que resolve o aviso [id] e tira o aviso da caixa de entrada, as duas coisas ou nenhuma. O id
   * do item é o `idDoLancamento` do aviso.
   */
  lancarAviso: (id: string, item: Item) => Promise<Resultado>;
  /** Tira o aviso [id] da caixa de entrada. O Firestore o apaga 30 dias depois do dia dele. */
  descartarAviso: (id: string) => Promise<Resultado>;
  /** Desfaz o descarte do [aviso], que volta à caixa com o status e o motivo que ele tem. */
  devolverAviso: (aviso: Pendente) => Promise<Resultado>;
  /** Manda a Cloud Function ler de novo o aviso [id], do status `semCadastro`. */
  lerAvisoDeNovo: (id: string) => Promise<Resultado>;
  /** Grava as [ancoras] de uma conferência, todas ou nenhuma. A da mesma conta no mesmo dia é trocada. */
  conferir: (ancoras: readonly Ancora[]) => Promise<Resultado>;
  /**
   * Grava o que o formulário do [cadastro] tem. O arquivamento e a ligação da pessoa com o login ficam como estão no
   * servidor.
   *
   * @param novo o cadastro pode não existir ainda. Sem isso, o que não existe não é criado.
   */
  cadastrar: (cadastro: Cadastro, novo: boolean) => Promise<Resultado>;
  /** Grava só o arquivamento do [cadastro], que é o que ele traz: arquivar e restaurar. */
  arquivar: (cadastro: Cadastro) => Promise<Resultado>;
  /**
   * Grava a [recorrencia], com o previsto já gerado que segue a mudança, tudo ou nada. O último mês gerado e o
   * arquivamento ficam como estão no servidor.
   *
   * @param novo a recorrência pode não existir ainda. Sem isso, a que não existe não é criada.
   */
  salvarRecorrencia: (recorrencia: Recorrencia, novo: boolean, hoje: Dia) => Promise<Resultado>;
  /**
   * Grava só o arquivamento da recorrência [id], com o previsto que ninguém editou: arquivar o apaga, e reativar o faz
   * renascer na próxima geração.
   */
  arquivarRecorrencia: (id: string, arquivada: boolean, hoje: Dia) => Promise<Resultado>;
  /**
   * Gera o previsto que falta da recorrência [id]. O que já existe fica como está, mesmo gerado ao mesmo tempo em outro
   * aparelho.
   */
  gerarPrevisto: (id: string, contas: readonly Conta[], hoje: Dia) => Promise<Resultado>;
};

/**
 * As gravações da casa [hid], todas por transação. A gravação comum do Firestore, sem conexão, entra numa fila
 * na memória: a tela a mostraria como feita, e ela se perderia ao fechar a aba. A transação só termina com a
 * resposta do servidor, e a que passou do prazo não sai mais.
 */
export function gravacaoDaCasa(db: Firestore, hid: string): Gravacao {
  const colecao = (parte: keyof typeof COLECOES) => collection(db, 'households', hid, COLECOES[parte]);
  const refDe = ({ parte, valor }: Item | Cadastro) => doc(colecao(parte), valor.id);
  const refDoAviso = (id: string) => doc(colecao('pendentes'), id);

  /** Lê o documento de [ref] e, numa transação só, faz o que [escrever] pede com o que está nele. */
  const transacao = async (ref: DocumentReference, escrever: Escrita): Promise<Resultado> => {
    let saiu = false;
    let desistiu = false;
    const feita = runTransaction(db, async (t) => {
      const ler = async (outra: DocumentReference) => {
        const lido = await lerAgora(() => t.get(outra));
        if (desistiu) throw new FalhaDeRede();
        return lido;
      };
      const terminou = await escrever(t, await ler(ref), ler);
      // Daqui em diante o servidor pode ter gravado, mesmo que a resposta não volte.
      if (terminou === 'feito') saiu = true;
      return terminou;
    });
    try {
      return await comPrazo(feita, PRAZO_MS);
    } catch (e) {
      desistiu = true;
      registrarFalha('gravar', e);
      if (RECUSAS.has(codigoDoErro(e) ?? '')) return 'recusado';
      return saiu ? 'semResposta' : 'semConexao';
    }
  };

  const refDoLancamento = (id: string) => doc(colecao('lancamentos'), id);
  const refDaCompra = (id: string) => doc(colecao('compras'), id);

  /** Grava a versão da recorrência que [mudar] dá a partir da do servidor, com o previsto já gerado que a segue. */
  const mudarRecorrencia = (id: string, hoje: Dia, mudar: (gravada: Recorrencia | null, existe: boolean) => Recorrencia | null) =>
    transacao(doc(colecao('recorrencias'), id), async (t, gravado, ler) => {
      const antiga = recorrenciaNo(gravado);
      const nova = mudar(antiga, gravado.exists());
      if (nova === null) return 'sumiu';
      const gerados = antiga === null ? [] : mesesGerados(antiga, hoje).flatMap((mes) => ocorrencias(antiga, mes));
      const lidos = await Promise.all(gerados.map((l) => ler(refDoLancamento(l.id))));
      const previstos = lidos.flatMap((lido) => (lido.exists() ? (lancamentoDe(lido.id, lido.data()) ?? []) : []));
      const { recorrencia, trocar, apagar } = aoSalvar(antiga, nova, previstos, hoje);
      t.set(gravado.ref, documentoDaRecorrencia(recorrencia));
      for (const previsto of trocar) t.set(refDoLancamento(previsto.id), documentoDoLancamento(previsto));
      for (const previsto of apagar) t.delete(refDoLancamento(previsto));
      return 'feito';
    });

  return {
    novoId: () => doc(colecao('lancamentos')).id,
    salvar: (doFormulario, novo, manterEstorno = false, mudanca = null) =>
      transacao(refDe(doFormulario), (t, gravado) => {
        if (!gravado.exists() && !novo) return 'sumiu';
        const item = manterEstorno ? comOEstornoDoServidor(doFormulario, gravado) : doFormulario;
        const { origem, categoria } = item.valor;
        if (origem === 'manual') t.set(gravado.ref, documentoDe(item));
        else if (item.parte === 'lancamentos') t.update(gravado.ref, { categoria: categoria ?? deleteField() });
        else {
          const { estornadaEm, foraDaMedia } = item.valor;
          const doPush = { categoria: categoria ?? deleteField(), estornadaEm: estornadaEm ?? deleteField() };
          t.update(gravado.ref, { ...doPush, foraDaMedia: foraDaMedia || deleteField() });
        }
        if (mudanca !== null) {
          const { id, lugar, nome } = mudanca;
          const refDoLugar = doc(colecao('nomesDosLugares'), id);
          if (nome === null) t.delete(refDoLugar);
          else t.set(refDoLugar, { lugar, nome });
        }
        return 'feito';
      }),
    salvarPrevisto: (editado) =>
      transacao(refDoLancamento(editado.id), (t, gravado) => {
        if (!gravado.exists()) return 'sumiu';
        const documento = documentoDoLancamento(editado);
        // Pago com estes mesmos campos, foi a tentativa anterior, sem a resposta chegar aqui.
        if (gravado.get('status') === 'realizado') return mesmosCampos(gravado.data(), documento) ? 'feito' : 'mudou';
        t.set(gravado.ref, documento);
        return 'feito';
      }),
    confirmar: (previsto) =>
      transacao(refDoLancamento(previsto.id), (t, gravado) => {
        if (previsto.natureza === 'fatura' && !gravado.exists()) {
          t.set(gravado.ref, documentoDoLancamento(confirmado(previsto)));
          return 'feito';
        }
        // A fatura gravada já está confirmada, e o previsto ainda não.
        if (gravado.get('status') !== 'previsto' || gravado.get('valorCentavos') !== previsto.valorCentavos) return 'sumiu';
        if (previsto.natureza !== 'fatura') t.update(gravado.ref, { valorConfirmado: true });
        return 'feito';
      }),
    categorizar: (item, categoria) =>
      transacao(refDe(item), (t, gravado) => {
        if (!gravado.exists()) return 'sumiu';
        if (gravado.get('categoria') === undefined) t.update(gravado.ref, { categoria });
        return 'feito';
      }),
    apagar: (item, eraPrevisto = false) =>
      transacao(refDe(item), (t, gravado) => {
        if (eraPrevisto && gravado.get('status') === 'realizado') return 'mudou';
        if (gravado.exists()) t.delete(gravado.ref);
        return 'feito';
      }),
    devolver: (item) =>
      transacao(refDe(item), (t, gravado) => {
        if (!gravado.exists()) t.set(gravado.ref, documentoDe(item));
        return 'feito';
      }),
    darBaixa: (previsto, doBanco) =>
      transacao(refDoLancamento(previsto.id), async (t, gravado, ler) => {
        const pago = documentoDoLancamento(comBaixa(previsto, doBanco));
        const aviso = await ler(refDoLancamento(doBanco.id));
        // Sem o do aviso, a tentativa anterior pode ter gravado sem a resposta chegar aqui.
        if (!aviso.exists()) return mesmosCampos(gravado.data(), pago) ? 'feito' : 'sumiu';
        if (gravado.get('status') !== 'previsto') return 'sumiu';
        t.set(gravado.ref, pago);
        t.delete(aviso.ref);
        return 'feito';
      }),
    desfazerBaixa: (previsto, doBanco) =>
      transacao(refDoLancamento(doBanco.id), (t, aviso) => {
        if (aviso.exists()) return 'feito';
        t.set(refDoLancamento(previsto.id), documentoDoLancamento(previsto));
        t.set(aviso.ref, documentoDoLancamento(doBanco));
        return 'feito';
      }),
    confirmarPrevista: (prevista, doBanco) =>
      transacao(refDaCompra(prevista.id), async (t, gravada, ler) => {
        const confirmada = comPrevista(doBanco, prevista);
        const compra = await ler(refDaCompra(doBanco.id));
        // Sem a prevista, a tentativa anterior pode ter gravado sem a resposta chegar aqui.
        if (!gravada.exists()) return mesmosCampos(compra.data(), documentoDaCompra(confirmada)) ? 'feito' : 'sumiu';
        if (!mesmosCampos(gravada.data(), documentoDaCompra(prevista))) return 'sumiu';
        if (!mesmosCampos(compra.data(), documentoDaCompra(doBanco))) return 'sumiu';
        t.update(compra.ref, daPrevista(confirmada));
        t.delete(gravada.ref);
        return 'feito';
      }),
    desfazerPrevista: (prevista, doBanco) =>
      transacao(refDaCompra(prevista.id), async (t, gravada, ler): Promise<Terminou> => {
        if (gravada.exists()) return 'feito';
        const compra = await ler(refDaCompra(doBanco.id));
        t.set(gravada.ref, documentoDaCompra(prevista));
        // A do aviso que foi apagada nesse meio não volta, e a prevista volta a esperar.
        if (compra.exists()) t.update(compra.ref, daPrevista(doBanco));
        return 'feito';
      }),
    lancarAviso: (id, item) =>
      transacao(refDoAviso(id), async (t, aviso, ler) => {
        const destino = refDe(item);
        const lancamento = `${COLECOES[item.parte]}/${destino.id}`;
        const documento = documentoDe(item);
        if (!esperaNaCaixa(aviso)) {
          // A tentativa anterior pode ter gravado sem a resposta chegar aqui.
          const jaFoi = aviso.get('lancamento') === lancamento && mesmosCampos((await ler(destino)).data(), documento);
          return jaFoi ? 'feito' : 'sumiu';
        }
        t.set(destino, documento);
        t.update(aviso.ref, { status: 'lancada', lancamento, motivo: deleteField() });
        return 'feito';
      }),
    descartarAviso: (id) =>
      transacao(refDoAviso(id), (t, aviso) => {
        if (foiDescartado(aviso)) return 'feito';
        if (!esperaNaCaixa(aviso)) return 'sumiu';
        const { seconds, nanoseconds } = expiraEm(aviso.get('postedAt') as Timestamp);
        t.update(aviso.ref, { status: 'ignorada', motivo: 'descartada', expiraEm: new Timestamp(seconds, nanoseconds) });
        return 'feito';
      }),
    devolverAviso: ({ id, status, motivo }) =>
      transacao(refDoAviso(id), (t, aviso) => {
        if (!aviso.exists()) return 'sumiu';
        if (foiDescartado(aviso)) t.update(aviso.ref, { status, motivo: motivo ?? deleteField(), expiraEm: deleteField() });
        return 'feito';
      }),
    lerAvisoDeNovo: (id) =>
      transacao(refDoAviso(id), (t, aviso) => {
        const status = aviso.get('status');
        if (status !== 'semCadastro' && status !== 'nova') return 'sumiu';
        if (status === 'semCadastro') t.update(aviso.ref, LER_DE_NOVO);
        return 'feito';
      }),
    conferir: (ancoras) => {
      const novas = ancoras.map((ancora) => ({ ref: doc(colecao('ancoras'), idDaAncora(ancora)), campos: documentoDaAncora(ancora) }));
      // A leitura só prova que há conexão: o saldo novo vale por cima do que houver.
      return transacao(novas[0].ref, (t) => {
        for (const { ref, campos } of novas) t.set(ref, campos);
        return 'feito';
      });
    },
    cadastrar: (cadastro, novo) =>
      transacao(refDe(cadastro), (t, gravado) => {
        const campos = camposDoCadastro(cadastro);
        if (gravado.exists()) t.update(gravado.ref, { ...semNulos(campos), arquivada: gravado.get('arquivada') === true });
        else if (novo) t.set(gravado.ref, { ...semVazios(campos), arquivada: false });
        else return 'sumiu';
        return 'feito';
      }),
    arquivar: (cadastro) =>
      transacao(refDe(cadastro), (t, gravado) => {
        if (!gravado.exists()) return 'sumiu';
        const { parte, valor } = cadastro;
        // A conta gravada antes da marca do fluxo de caixa a ganha agora, como a tela a mostra: a regra a exige.
        const semMarca = parte === 'contas' && gravado.get('fluxoDeCaixa') === undefined;
        t.update(gravado.ref, { arquivada: valor.arquivada, ...(semMarca && { fluxoDeCaixa: valor.fluxoDeCaixa }) });
        return 'feito';
      }),
    salvarRecorrencia: (recorrencia, novo, hoje) =>
      mudarRecorrencia(recorrencia.id, hoje, (gravada, existe) =>
        existe || novo ? { ...recorrencia, arquivada: gravada?.arquivada ?? false } : null,
      ),
    arquivarRecorrencia: (id, arquivada, hoje) =>
      mudarRecorrencia(id, hoje, (gravada) => gravada && { ...gravada, arquivada }),
    gerarPrevisto: (id, contas, hoje) =>
      transacao(doc(colecao('recorrencias'), id), async (t, gravado, ler) => {
        const recorrencia = recorrenciaNo(gravado);
        if (recorrencia === null) return 'sumiu';
        const geracao = aGerar(recorrencia, contas, hoje);
        if (geracao === null) return 'feito';
        const lidos = await Promise.all(geracao.lancamentos.map((l) => ler(refDoLancamento(l.id))));
        lidos.forEach((lido, i) => {
          if (!lido.exists()) t.set(lido.ref, documentoDoLancamento(geracao.lancamentos[i]));
        });
        t.update(gravado.ref, { geradoAte: geracao.geradoAte });
        return 'feito';
      }),
  };
}

type Ler = (ref: DocumentReference) => Promise<DocumentSnapshot>;
type Terminou = 'feito' | 'sumiu' | 'mudou';
/** @param gravado o documento como está no servidor. */
type Escrita = (t: Transaction, gravado: DocumentSnapshot, ler: Ler) => Terminou | Promise<Terminou>;

/** A Cloud Function lê o aviso que fica `nova`. O que a leitura anterior deixou sai. */
const LER_DE_NOVO = { status: 'nova', motivo: deleteField() };

const esperaNaCaixa = (aviso: DocumentSnapshot) => STATUS_PENDENTES.some((status) => status === aviso.get('status'));

const foiDescartado = (aviso: DocumentSnapshot) => aviso.get('status') === 'ignorada' && aviso.get('motivo') === 'descartada';

/** A recorrência do documento, ou `null` se ele não existe ou não se lê. */
function recorrenciaNo(gravado: DocumentSnapshot): Recorrencia | null {
  return gravado.exists() ? recorrenciaDe(gravado.id, gravado.data()) : null;
}

function mesmosCampos(gravado: Record<string, unknown> | undefined, documento: Documento): boolean {
  return gravado !== undefined && Object.keys({ ...gravado, ...documento }).every((campo) => gravado[campo] === documento[campo]);
}

/** Os códigos com que o servidor diz que não gravou. Nos outros, a resposta é que não chegou. */
const RECUSAS = new Set([
  'aborted',
  'already-exists',
  'failed-precondition',
  'invalid-argument',
  'not-found',
  'out-of-range',
  'permission-denied',
  'resource-exhausted',
  'unauthenticated',
  'unimplemented',
]);

/**
 * Faz a leitura da transação. Sem internet, falha na primeira vez, em vez de deixar o Firestore repetir até o
 * prazo.
 *
 * @throws FalhaDeRede que o Firestore não repete, ao contrário das dele.
 */
async function lerAgora<T>(ler: () => Promise<T>): Promise<T> {
  try {
    return await ler();
  } catch (e) {
    // A credencial vencida se renova antes da leitura, e a falha dela tem outro código.
    if (!navigator.onLine || codigoDoErro(e) === 'auth/network-request-failed') throw new FalhaDeRede(e);
    throw e;
  }
}

/** Os [campos] de uma alteração, em que o `null` tira o campo do documento. */
function semNulos(campos: ReturnType<typeof camposDoCadastro>) {
  return Object.fromEntries(Object.entries(campos).map(([campo, valor]) => [campo, valor ?? deleteField()]));
}

/** O que a confirmação muda na compra do aviso, como está em [compra]. */
function daPrevista({ categoria, foraDaMedia }: Compra) {
  return { categoria: categoria ?? deleteField(), foraDaMedia: foraDaMedia || deleteField() };
}

/** O [item] com o estorno que está em [gravado]. Só a compra que já foi feita tem estorno. */
function comOEstornoDoServidor(item: Item, gravado: DocumentSnapshot): Item {
  if (item.parte !== 'compras' || item.valor.prevista) return item;
  return { parte: 'compras', valor: { ...item.valor, estornadaEm: (gravado.get('estornadaEm') ?? null) as Dia | null } };
}

function documentoDe(item: Item): Documento {
  return item.parte === 'lancamentos' ? documentoDoLancamento(item.valor) : documentoDaCompra(item.valor);
}
