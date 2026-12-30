import { collection, type Firestore, onSnapshot, query, type Unsubscribe, where } from 'firebase/firestore';
import { subcontasDepoisDaMae } from '../regras/cadastros.ts';
import type { Casa } from '../regras/modelos.ts';
import { type Pendente, STATUS_PENDENTES } from '../regras/pendente.ts';
import { FalhaDeRede } from '../sessao/rede.ts';
import {
  ancoraDe,
  type Campos,
  cartaoDe,
  categoriaDe,
  compraDe,
  contaDe,
  lancamentoDe,
  nomeDeLugarDe,
  pendenteDe,
  pessoaDe,
  recorrenciaDe,
} from './leitura.ts';

const PRAZO_MS = 10_000;

/** Ordem dos nomes na tela, sem diferença de caixa. É a das listas de cadastro e de recorrências do app. */
const ordem = new Intl.Collator('pt-BR', { sensitivity: 'accent' });

/**
 * @property pendentes os avisos da caixa de entrada, o mais novo primeiro.
 * @property aoVivo `false` com a conexão perdida: a casa é a de antes de ela cair.
 */
export type CasaLida = { casa: Casa; pendentes: Pendente[]; aoVivo: boolean };

/** Cada parte da casa com a coleção dela em `households/{hid}`. */
export const COLECOES = {
  pessoas: 'people',
  contas: 'accounts',
  cartoes: 'cards',
  categorias: 'categories',
  nomesDosLugares: 'places',
  lancamentos: 'transactions',
  compras: 'purchases',
  recorrencias: 'recurrences',
  ancoras: 'anchors',
  pendentes: 'captures',
} as const satisfies Record<keyof Casa | 'pendentes', string>;

type Parte = keyof typeof COLECOES;
type Documento = { id: string; campos: Campos };

/**
 * Observa a casa inteira, uma escuta por coleção, e das capturas só as da caixa de entrada. A conta de um mês
 * precisa do previsto de qualquer data e das compras parceladas antigas, e com tudo na memória a troca de mês é
 * imediata.
 *
 * Nada chega antes de o servidor responder por todas as coleções: um saldo com uma parte da casa estaria
 * errado. Depois disso, a queda da conexão mantém a casa, com `aoVivo` em `false`.
 *
 * @param aoFalhar chamado uma vez só, e a escuta para: o servidor recusou a leitura ou, com [FalhaDeRede], não
 * respondeu no prazo.
 */
export function observarCasa(
  db: Firestore,
  hid: string,
  aoMudar: (lida: CasaLida) => void,
  aoFalhar: (erro: unknown) => void,
): Unsubscribe {
  const partes = new Map<Parte, { documentos: Documento[]; aoVivo: boolean }>();
  const nomes = Object.keys(COLECOES) as Parte[];
  let parado = false;

  const parar = () => {
    parado = true;
    clearTimeout(prazo);
    for (const escuta of escutas) escuta();
  };
  const falhar = (erro: unknown) => {
    if (parado) return;
    parar();
    aoFalhar(erro);
  };

  const prazo = setTimeout(() => falhar(new FalhaDeRede()), PRAZO_MS);
  const escutas = nomes.map((parte) => {
    const colecao = collection(db, 'households', hid, COLECOES[parte]);
    return onSnapshot(
      parte === 'pendentes' ? query(colecao, where('status', 'in', [...STATUS_PENDENTES])) : colecao,
      { includeMetadataChanges: true },
      (lidos) => {
        if (parado) return;
        const aoVivo = !lidos.metadata.fromCache;
        // A lista vazia ou incompleta da memória não é resposta do servidor.
        if (!aoVivo && !partes.has(parte)) return;
        partes.set(parte, { documentos: lidos.docs.map((d) => ({ id: d.id, campos: d.data() })), aoVivo });
        if (partes.size < nomes.length) return;
        clearTimeout(prazo);
        const documentos = (p: Parte) => partes.get(p)?.documentos ?? [];
        aoMudar({
          casa: montarCasa(documentos),
          pendentes: pendentesDe(documentos('pendentes')),
          aoVivo: [...partes.values()].every((p) => p.aoVivo),
        });
      },
      falhar,
    );
  });
  return parar;
}

function pendentesDe(documentos: readonly Documento[]): Pendente[] {
  return documentos.flatMap(({ id, campos }) => pendenteDe(id, campos) ?? []).sort((a, b) => b.postedAt - a.postedAt);
}

/** A casa a partir dos documentos de cada coleção, na ordem do id. Os cadastros e as recorrências vêm em ordem de nome, e a
 * subconta, logo depois da mãe.
 */
export function montarCasa(documentos: (parte: keyof Casa) => readonly Documento[]): Casa {
  const ler = <T>(parte: keyof Casa, de: (id: string, campos: Campos) => T | null): T[] =>
    documentos(parte).flatMap(({ id, campos }) => de(id, campos) ?? []);
  const porNome = <T extends { nome: string }>(cadastros: T[]) => cadastros.sort((a, b) => ordem.compare(a.nome, b.nome));
  return {
    pessoas: porNome(ler('pessoas', pessoaDe)),
    contas: subcontasDepoisDaMae(porNome(ler('contas', contaDe))),
    cartoes: porNome(ler('cartoes', cartaoDe)),
    categorias: porNome(ler('categorias', categoriaDe)),
    nomesDosLugares: ler('nomesDosLugares', nomeDeLugarDe),
    lancamentos: ler('lancamentos', lancamentoDe),
    compras: ler('compras', compraDe),
    recorrencias: ler('recorrencias', recorrenciaDe).sort((a, b) => ordem.compare(a.descricao, b.descricao)),
    ancoras: ler('ancoras', ancoraDe),
  };
}
