import { collection, deleteField, doc, type Firestore, runTransaction, type Transaction } from 'firebase/firestore';
import { documentoDaCompra, documentoDoLancamento } from '../regras/documento.ts';
import type { Compra, Lancamento } from '../regras/modelos.ts';
import { codigoDoErro, registrarFalha } from '../registro.ts';
import { comPrazo, FalhaDeRede } from '../sessao/rede.ts';
import { COLECOES } from './observarCasa.ts';

const PRAZO_MS = 10_000;

/** O que o casal grava à mão: um lançamento do fluxo de caixa ou uma compra no cartão. */
export type Item = { parte: 'lancamentos'; valor: Lancamento } | { parte: 'compras'; valor: Compra };

/**
 * Como a gravação terminou.
 *
 * - `feito`: o servidor confirmou.
 * - `sumiu`: o item foi apagado em outro aparelho, e nada foi gravado.
 * - `recusado`: o servidor recusou, e nada foi gravado.
 * - `semConexao`: a gravação não chegou a sair daqui, e nada foi gravado.
 * - `semResposta`: a gravação saiu, e a resposta não voltou. Não dá para saber se ela valeu.
 */
export type Resultado = 'feito' | 'sumiu' | 'recusado' | 'semConexao' | 'semResposta';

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
   */
  salvar: (item: Item, novo: boolean) => Promise<Resultado>;
  /** Apaga o [item]. O que já não existe conta como apagado. */
  apagar: (item: Item) => Promise<Resultado>;
  /** Recria o [item] apagado, com o mesmo id. O que já voltou por outro aparelho fica como está. */
  devolver: (item: Item) => Promise<Resultado>;
};

/**
 * As gravações da casa [hid], todas por transação. A gravação comum do Firestore, sem conexão, entra numa fila
 * na memória: a tela a mostraria como feita, e ela se perderia ao fechar a aba. A transação só termina com a
 * resposta do servidor, e a que passou do prazo não sai mais.
 */
export function gravacaoDaCasa(db: Firestore, hid: string): Gravacao {
  const colecao = (parte: Item['parte']) => collection(db, 'households', hid, COLECOES[parte]);

  const transacao = async ({ parte, valor }: Item, escrever: Escrita): Promise<Resultado> => {
    const ref = doc(colecao(parte), valor.id);
    let saiu = false;
    let desistiu = false;
    const feita = runTransaction(db, async (t) => {
      const existe = (await lerAgora(() => t.get(ref))).exists();
      if (desistiu) throw new FalhaDeRede();
      const terminou = escrever(t, ref, existe);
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

  return {
    novoId: () => doc(colecao('lancamentos')).id,
    salvar: (item, novo) =>
      transacao(item, (t, ref, existe) => {
        if (!existe && !novo) return 'sumiu';
        const { origem, categoria } = item.valor;
        if (origem === 'manual') t.set(ref, documentoDe(item));
        else if (item.parte === 'lancamentos') t.update(ref, { categoria: categoria ?? deleteField() });
        else t.update(ref, { categoria: categoria ?? deleteField(), estornadaEm: item.valor.estornadaEm ?? deleteField() });
        return 'feito';
      }),
    apagar: (item) =>
      transacao(item, (t, ref, existe) => {
        if (existe) t.delete(ref);
        return 'feito';
      }),
    devolver: (item) =>
      transacao(item, (t, ref, existe) => {
        if (!existe) t.set(ref, documentoDe(item));
        return 'feito';
      }),
  };
}

type Escrita = (t: Transaction, ref: Parameters<Transaction['get']>[0], existe: boolean) => 'feito' | 'sumiu';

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

function documentoDe(item: Item) {
  return item.parte === 'lancamentos' ? documentoDoLancamento(item.valor) : documentoDaCompra(item.valor);
}
