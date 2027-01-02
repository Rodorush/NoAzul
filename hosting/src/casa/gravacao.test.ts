import { type Firestore, Timestamp } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Cadastro } from '../regras/cadastros.ts';
import type { Ancora, Compra, Conta, Lancamento, Recorrencia } from '../regras/modelos.ts';
import type { Pendente } from '../regras/pendente.ts';
import { gravacaoDaCasa, type Item } from './gravacao.ts';

/** O servidor de mentira: os documentos, e o que a leitura e o envio de cada tentativa fazem. */
const servidor = vi.hoisted(() => ({
  documentos: new Map<string, object>(),
  ler: async () => {},
  enviar: async () => {},
}));

vi.mock('firebase/firestore', async (original) => ({
  Timestamp: (await original<typeof import('firebase/firestore')>()).Timestamp,
  collection: (_db: unknown, ...caminho: string[]) => caminho.join('/'),
  doc: (colecao: string, id = 'sorteado') => ({ id, caminho: `${colecao}/${id}` }),
  deleteField: () => 'APAGAR',
  // Como o Firestore: junta as escritas, envia no fim e repete só a falha que tem código de rede.
  runTransaction: async (_db: unknown, corpo: (t: object) => Promise<unknown>) => {
    for (let restam = 4; ; restam--) {
      const escritas: (() => void)[] = [];
      const escrever = (acao: () => void) => void escritas.push(acao);
      const { documentos } = servidor;
      type Ref = { caminho: string };
      try {
        const r = await corpo({
          get: async (ref: Ref) => {
            await servidor.ler();
            const dados = documentos.get(ref.caminho) as Record<string, unknown> | undefined;
            return { id: ref.caminho.split('/').at(-1), ref, exists: () => dados !== undefined, data: () => dados, get: (campo: string) => dados?.[campo] };
          },
          set: (ref: Ref, campos: object) => escrever(() => documentos.set(ref.caminho, campos)),
          update: (ref: Ref, campos: object) => escrever(() => documentos.set(ref.caminho, { ...documentos.get(ref.caminho), ...campos })),
          delete: (ref: Ref) => escrever(() => documentos.delete(ref.caminho)),
        });
        await servidor.enviar();
        for (const acao of escritas) acao();
        return r;
      } catch (e) {
        if ((e as { code?: string }).code !== 'unavailable' || restam === 0) throw e;
      }
    }
  },
}));

const erro = (code: string) => Object.assign(new Error(code), { code });
const nunca = () => new Promise<void>(() => {});

const mercado: Lancamento = {
  id: 'm1',
  data: '2026-12-10',
  descricao: 'Mercado',
  valorCentavos: -5000,
  status: 'realizado',
  natureza: 'despesa',
  origem: 'manual',
  conta: 'c1',
  categoria: null,
  contraConta: null,
  recorrencia: null,
  cartao: null,
  captura: null,
  valorConfirmado: false,
};
const loja: Compra = {
  id: 'k1',
  cartao: 'azul',
  final: null,
  data: '2026-12-10',
  descricao: 'Loja',
  valorCentavos: -9000,
  parcelas: 3,
  categoria: 'casa',
  origem: 'manual',
  captura: null,
  estornadaEm: null,
  foraDaMedia: false,
  prevista: false,
};
const lancamento = (resto: Partial<Lancamento> = {}): Item => ({ parte: 'lancamentos', valor: { ...mercado, ...resto } });
const compra = (resto: Partial<Compra> = {}): Item => ({ parte: 'compras', valor: { ...loja, ...resto } });
const DOC = { data: '2026-12-10', descricao: 'Mercado', valorCentavos: -5000, status: 'realizado', natureza: 'despesa', origem: 'manual', conta: 'c1' };
const M1 = 'households/casa1/transactions/m1';
const K1 = 'households/casa1/purchases/k1';

const gravacao = gravacaoDaCasa({} as Firestore, 'casa1');
const { documentos } = servidor;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('navigator', { onLine: true });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  documentos.clear();
  servidor.ler = async () => {};
  servidor.enviar = async () => {};
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('salvar', () => {
  test('o novo vai inteiro, sem os campos vazios, e salvar de novo deixa um só', async () => {
    expect(await gravacao.salvar(lancamento(), true)).toBe('feito');
    expect(await gravacao.salvar(lancamento(), true)).toBe('feito');
    expect(await gravacao.salvar(compra(), true)).toBe('feito');
    const { id: _, final: _____, captura: __, estornadaEm: ___, foraDaMedia: ____, prevista: ______, ...camposDaLoja } = loja;
    expect([...documentos]).toEqual([[M1, DOC], [K1, camposDaLoja]]);
  });

  test('o editado troca o documento inteiro, e o campo tirado sai dele', async () => {
    documentos.set(M1, { ...DOC, categoria: 'casa' });
    expect(await gravacao.salvar(lancamento({ conta: null }), false)).toBe('feito');
    const { conta: _, ...semConta } = DOC;
    expect(documentos.get(M1)).toEqual(semConta);
  });

  test('o que foi apagado em outro aparelho não volta', async () => {
    expect(await gravacao.salvar(lancamento(), false)).toBe('sumiu');
    expect(await gravacao.salvar(compra({ origem: 'captura' }), false)).toBe('sumiu');
    expect(documentos.size).toBe(0);
  });

  test('no que veio da planilha e do push, vai só o que o casal muda', async () => {
    documentos.set(M1, { intocado: true });
    documentos.set(K1, { intocado: true });
    await gravacao.salvar(lancamento({ origem: 'import', categoria: 'casa' }), false);
    expect(documentos.get(M1)).toEqual({ intocado: true, categoria: 'casa' });
    await gravacao.salvar(lancamento({ origem: 'captura' }), false);
    expect(documentos.get(M1)).toEqual({ intocado: true, categoria: 'APAGAR' });
    await gravacao.salvar(compra({ origem: 'captura', estornadaEm: '2026-12-11', foraDaMedia: true }), false);
    expect(documentos.get(K1)).toEqual({ intocado: true, categoria: 'casa', estornadaEm: '2026-12-11', foraDaMedia: true });
    await gravacao.salvar(compra({ origem: 'captura', categoria: null }), false);
    expect(documentos.get(K1)).toEqual({ intocado: true, categoria: 'APAGAR', estornadaEm: 'APAGAR', foraDaMedia: 'APAGAR' });
  });

  test('o final do cartão entra e sai da compra à mão, e na do push fica o que o aviso gravou', async () => {
    documentos.set(K1, { final: '1111' });
    await gravacao.salvar(compra({ final: '2222' }), false);
    expect(documentos.get(K1)).toMatchObject({ final: '2222' });
    await gravacao.salvar(compra(), false);
    expect(documentos.get(K1)).not.toHaveProperty('final');

    documentos.set(K1, { final: '1111' });
    await gravacao.salvar(compra({ origem: 'captura' }), false);
    expect(documentos.get(K1)).toMatchObject({ final: '1111', categoria: 'casa' });
  });

  test('o nome do lugar vai junto com o item, e o tirado some', async () => {
    const LUGAR = 'households/casa1/places/Sk9UQVNJTFZB';
    const mudanca = { id: 'Sk9UQVNJTFZB', lugar: 'JOTASILVA', nome: 'Lava Rápido' };
    documentos.set(K1, { intocado: true });
    expect(await gravacao.salvar(compra({ origem: 'captura' }), false, true, mudanca)).toBe('feito');
    expect(documentos.get(LUGAR)).toEqual({ lugar: 'JOTASILVA', nome: 'Lava Rápido' });
    expect(documentos.get(K1)).toMatchObject({ intocado: true, categoria: 'casa' });
    await gravacao.salvar(compra({ origem: 'captura' }), false, true);
    expect(documentos.has(LUGAR)).toBe(true);
    await gravacao.salvar(compra({ origem: 'captura' }), false, true, { ...mudanca, nome: null });
    expect(documentos.has(LUGAR)).toBe(false);

    // O item que sumiu não leva o nome.
    documentos.delete(K1);
    expect(await gravacao.salvar(compra({ origem: 'captura' }), false, true, mudanca)).toBe('sumiu');
    expect(documentos.size).toBe(0);
  });

  test('o estorno que o aviso do banco marcou com o formulário aberto continua', async () => {
    documentos.set(K1, { intocado: true, estornadaEm: '2026-12-12' });
    await gravacao.salvar(compra({ origem: 'captura' }), false, true);
    expect(documentos.get(K1)).toEqual({ intocado: true, categoria: 'casa', estornadaEm: '2026-12-12', foraDaMedia: 'APAGAR' });

    const { id: _, final: ____, captura: __, foraDaMedia: ___, prevista: _____, ...camposDaLoja } = loja;
    documentos.set(K1, { ...camposDaLoja, estornadaEm: '2026-12-12' });
    await gravacao.salvar(compra({ descricao: 'Loja nova' }), false, true);
    expect(documentos.get(K1)).toEqual({ ...camposDaLoja, descricao: 'Loja nova', estornadaEm: '2026-12-12' });

    // A que passa a prevista perde o estorno: a regra do Firestore não aceita os dois.
    await gravacao.salvar(compra({ prevista: true }), false, true);
    const { estornadaEm: ______, ...semEstorno } = camposDaLoja;
    expect(documentos.get(K1)).toEqual({ ...semEstorno, prevista: true });
  });

  test('o estorno que o casal mudou ou tirou no formulário vale sobre o do servidor', async () => {
    documentos.set(K1, { estornadaEm: '2026-12-12' });
    await gravacao.salvar(compra({ origem: 'captura', estornadaEm: '2026-12-11' }), false, false);
    expect(documentos.get(K1)).toEqual({ categoria: 'casa', estornadaEm: '2026-12-11', foraDaMedia: 'APAGAR' });
    await gravacao.salvar(compra({ origem: 'captura' }), false, false);
    expect(documentos.get(K1)).toEqual({ categoria: 'casa', estornadaEm: 'APAGAR', foraDaMedia: 'APAGAR' });
  });
});

describe('a edição do que se abriu como previsto', () => {
  const luz: Lancamento = { ...mercado, descricao: 'Luz', status: 'previsto' };
  const PREVISTO = { ...DOC, descricao: 'Luz', status: 'previsto' };
  const PAGO = { ...PREVISTO, data: '2026-12-09', valorCentavos: -5210, status: 'realizado' };

  test('o que ainda está previsto muda, e pode sair dela pago', async () => {
    documentos.set(M1, PREVISTO);
    expect(await gravacao.salvarPrevisto({ ...luz, valorCentavos: -6000, conta: null })).toBe('feito');
    const { conta: _, ...semConta } = { ...PREVISTO, valorCentavos: -6000 };
    expect(documentos.get(M1)).toEqual(semConta);
    expect(await gravacao.salvarPrevisto({ ...luz, status: 'realizado' })).toBe('feito');
    expect(documentos.get(M1)).toEqual({ ...PREVISTO, status: 'realizado' });
  });

  test('o que o aviso do banco já pagou não volta a previsto, nem perde o valor dele', async () => {
    documentos.set(M1, PAGO);
    for (const status of ['previsto', 'realizado'] as const) {
      expect(await gravacao.salvarPrevisto({ ...luz, valorCentavos: -6000, status })).toBe('mudou');
    }
    expect(documentos.get(M1)).toEqual(PAGO);
  });

  test('o que a tentativa sem resposta já pagou conta como feito, e o apagado não volta', async () => {
    const pago = { ...luz, status: 'realizado' } as const;
    documentos.set(M1, { ...PREVISTO, status: 'realizado' });
    expect(await gravacao.salvarPrevisto(pago)).toBe('feito');
    documentos.delete(M1);
    expect(await gravacao.salvarPrevisto(pago)).toBe('sumiu');
    expect(documentos.size).toBe(0);
  });
});

describe('confirmar o valor', () => {
  const luz: Lancamento = { ...mercado, id: 'luz', status: 'previsto', recorrencia: 'r1' };
  const fatura: Lancamento = { ...luz, id: 'fatura-azul-2026-12', natureza: 'fatura', cartao: 'azul', recorrencia: null };
  const CAMINHO = 'households/casa1/transactions';
  const noServidor = (id: string) => servidor.documentos.get(`${CAMINHO}/${id}`);

  test('põe só a marca, sobre o que está no servidor, e de novo dá no mesmo', async () => {
    const editado = { status: 'previsto', valorCentavos: -5000, descricao: 'Luz de casa' };
    servidor.documentos.set(`${CAMINHO}/luz`, editado);
    expect([await gravacao.confirmar(luz), await gravacao.confirmar(luz)]).toEqual(['feito', 'feito']);
    expect(noServidor('luz')).toEqual({ ...editado, valorConfirmado: true });
  });

  test('o que foi pago, apagado ou mudou de valor enquanto isso fica como está', async () => {
    expect(await gravacao.confirmar(luz)).toBe('sumiu');
    expect(noServidor('luz')).toBeUndefined();
    for (const gravado of [{ status: 'realizado', valorCentavos: -5000 }, { status: 'previsto', valorCentavos: -7000 }]) {
      servidor.documentos.set(`${CAMINHO}/luz`, gravado);
      expect(await gravacao.confirmar(luz)).toBe('sumiu');
      expect(noServidor('luz')).toEqual(gravado);
    }
  });

  test('a fatura vai inteira, sem a marca, e a que já foi gravada fica como está', async () => {
    expect([await gravacao.confirmar(fatura), await gravacao.confirmar(fatura)]).toEqual(['feito', 'feito']);
    const gravada = noServidor(fatura.id);
    expect(gravada).toMatchObject({ natureza: 'fatura', cartao: 'azul', status: 'previsto', valorCentavos: -5000 });
    expect(gravada).not.toHaveProperty('valorConfirmado');
    const paga = { ...gravada, status: 'realizado' };
    servidor.documentos.set(`${CAMINHO}/${fatura.id}`, paga);
    expect(await gravacao.confirmar(fatura)).toBe('sumiu');
    expect(noServidor(fatura.id)).toEqual(paga);
  });
});

describe('a compra prevista e a do aviso do banco', () => {
  const X1 = 'households/casa1/purchases/cap-x1';
  const esperada: Compra = { ...loja, parcelas: 1, foraDaMedia: true, prevista: true };
  const doBanco: Compra = { ...loja, id: 'cap-x1', parcelas: 1, descricao: 'LOJA 99', valorCentavos: -9100, categoria: null, origem: 'captura', captura: 'x1' };
  const DA_PREVISTA = { cartao: 'azul', data: '2026-12-10', descricao: 'Loja', valorCentavos: -9000, parcelas: 1, categoria: 'casa', origem: 'manual', foraDaMedia: true, prevista: true };
  const DO_BANCO = { cartao: 'azul', data: '2026-12-10', descricao: 'LOJA 99', valorCentavos: -9100, parcelas: 1, origem: 'captura', captura: 'x1' };
  const CONFIRMADA = { ...DO_BANCO, categoria: 'casa', foraDaMedia: true };

  beforeEach(() => {
    documentos.set(K1, DA_PREVISTA);
    documentos.set(X1, DO_BANCO);
  });

  test('confirmar deixa só a do banco, com a categoria e a marca da prevista, e de novo dá no mesmo', async () => {
    expect([await gravacao.confirmarPrevista(esperada, doBanco), await gravacao.confirmarPrevista(esperada, doBanco)]).toEqual(['feito', 'feito']);
    expect([...documentos]).toEqual([[X1, CONFIRMADA]]);
  });

  test('a que mudou ou saiu em outro aparelho não se confirma, e nada se grava', async () => {
    const mudancas: [string, object | null][] = [
      [K1, { ...DA_PREVISTA, valorCentavos: -9500 }],
      [X1, { ...DO_BANCO, categoria: 'lazer' }],
      [X1, null],
      [K1, null],
    ];
    for (const [caminho, campos] of mudancas) {
      documentos.clear();
      documentos.set(K1, DA_PREVISTA);
      documentos.set(X1, DO_BANCO);
      if (campos) documentos.set(caminho, campos);
      else documentos.delete(caminho);
      const antes = [...documentos];
      expect(await gravacao.confirmarPrevista(esperada, doBanco)).toBe('sumiu');
      expect([...documentos]).toEqual(antes);
    }
  });

  test('desfazer devolve as duas como eram, e não mexe na prevista que já voltou', async () => {
    await gravacao.confirmarPrevista(esperada, doBanco);
    expect(await gravacao.desfazerPrevista(esperada, doBanco)).toBe('feito');
    expect(documentos.get(K1)).toEqual(DA_PREVISTA);
    expect(documentos.get(X1)).toEqual({ ...DO_BANCO, categoria: 'APAGAR', foraDaMedia: 'APAGAR' });

    documentos.set(X1, { intocado: true });
    expect(await gravacao.desfazerPrevista(esperada, doBanco)).toBe('feito');
    expect(documentos.get(X1)).toEqual({ intocado: true });
  });

  test('sem a do aviso, apagada nesse meio, só a prevista volta', async () => {
    documentos.clear();
    expect(await gravacao.desfazerPrevista(esperada, doBanco)).toBe('feito');
    expect([...documentos]).toEqual([[K1, DA_PREVISTA]]);
  });
});

test('categorizar grava só a categoria, e não troca a que já houver', async () => {
  documentos.set(M1, DOC);
  documentos.set(K1, { intocado: true });
  expect(await gravacao.categorizar(lancamento({ descricao: 'velha' }), 'casa')).toBe('feito');
  expect(await gravacao.categorizar(compra({ categoria: null }), 'casa')).toBe('feito');
  expect([...documentos]).toEqual([[M1, { ...DOC, categoria: 'casa' }], [K1, { intocado: true, categoria: 'casa' }]]);
  expect(await gravacao.categorizar(lancamento(), 'lazer')).toBe('feito');
  expect(documentos.get(M1)).toEqual({ ...DOC, categoria: 'casa' });
  documentos.clear();
  expect(await gravacao.categorizar(lancamento(), 'casa')).toBe('sumiu');
  expect(documentos.size).toBe(0);
});

test('apagar o que se abriu previsto não tira o que já foi pago', async () => {
  const pago = { ...DOC, status: 'realizado' };
  documentos.set(M1, pago);
  expect(await gravacao.apagar(lancamento(), true)).toBe('mudou');
  expect(documentos.get(M1)).toEqual(pago);
  documentos.set(M1, { ...DOC, status: 'previsto' });
  expect(await gravacao.apagar(lancamento(), true)).toBe('feito');
  expect(documentos.size).toBe(0);
  expect(await gravacao.apagar(lancamento(), true)).toBe('feito');
});

test('apagar tira o documento, e o que já não existe conta como apagado', async () => {
  documentos.set(M1, DOC);
  expect(await gravacao.apagar(lancamento())).toBe('feito');
  expect(documentos.size).toBe(0);
  expect(await gravacao.apagar(lancamento())).toBe('feito');
});

test('devolver recria com o mesmo id, até o do push, e não mexe no que já voltou', async () => {
  expect(await gravacao.devolver(lancamento({ origem: 'captura', captura: 'x1' }))).toBe('feito');
  expect(documentos.get(M1)).toEqual({ ...DOC, origem: 'captura', captura: 'x1' });
  documentos.set(K1, { outro: 'aparelho' });
  expect(await gravacao.devolver(compra())).toBe('feito');
  expect(documentos.get(K1)).toEqual({ outro: 'aparelho' });
});

describe('o aviso da caixa de entrada', () => {
  const A1 = 'households/casa1/captures/a1';
  const DESTINO = 'households/casa1/transactions/cap-a1';
  const postedAt = new Timestamp(1_797_000_000, 123_456_000);
  const AVISO = { texto: 'Compra aprovada', postedAt, status: 'semCadastro', motivo: 'semCartao' };
  /** O mesmo aviso, como a caixa de entrada o mostra. */
  const pendente: Pendente = {
    id: 'a1',
    pacote: 'com.nu.production',
    titulo: null,
    texto: AVISO.texto,
    postedAt: postedAt.toMillis(),
    status: 'semCadastro',
    motivo: 'semCartao',
  };
  const doAviso = lancamento({ id: 'cap-a1' });
  const lancar = () => gravacao.lancarAviso('a1', doAviso);

  beforeEach(() => void documentos.set(A1, AVISO));

  test('lançar grava o item e aponta o aviso para ele', async () => {
    expect(await lancar()).toBe('feito');
    expect(documentos.get(DESTINO)).toEqual(DOC);
    expect(documentos.get(A1)).toEqual({ ...AVISO, status: 'lancada', lancamento: 'transactions/cap-a1', motivo: 'APAGAR' });

    documentos.set(A1, { ...AVISO, status: 'naoEntendida' });
    expect(await gravacao.lancarAviso('a1', compra({ id: 'cap-a1' }))).toBe('feito');
    expect(documentos.get('households/casa1/purchases/cap-a1')).toMatchObject({ descricao: 'Loja' });
    expect(documentos.get(A1)).toMatchObject({ status: 'lancada', lancamento: 'purchases/cap-a1' });
  });

  test('lançar de novo o mesmo está feito, e o que outro lançou, descartou ou apagou não muda', async () => {
    await lancar();
    const antes = new Map(documentos);
    expect(await lancar()).toBe('feito');
    expect(await gravacao.lancarAviso('a1', lancamento({ id: 'cap-a1', valorCentavos: -1 }))).toBe('sumiu');
    expect(await gravacao.lancarAviso('a1', lancamento({ id: 'cap-a1', categoria: 'casa' }))).toBe('sumiu');
    expect(await gravacao.lancarAviso('a1', compra({ id: 'cap-a1' }))).toBe('sumiu');
    expect(new Map(documentos)).toEqual(antes);

    for (const aviso of [{ ...AVISO, status: 'ignorada', motivo: 'descartada' }, { ...AVISO, status: 'nova' }]) {
      documentos.clear();
      documentos.set(A1, aviso);
      expect(await lancar()).toBe('sumiu');
      expect([...documentos]).toEqual([[A1, aviso]]);
    }
    documentos.clear();
    expect(await lancar()).toBe('sumiu');
    expect(documentos.size).toBe(0);
  });

  test('a resposta que se perde e volta na repetição do Firestore conta como feita', async () => {
    let perdidas = 1;
    servidor.enviar = async () => {
      if (perdidas-- === 0) return;
      documentos.set(DESTINO, DOC);
      documentos.set(A1, { ...AVISO, status: 'lancada', lancamento: 'transactions/cap-a1' });
      throw erro('unavailable');
    };
    expect(await lancar()).toBe('feito');
  });

  test('o descartado sai em 30 dias exatos, com a fração de segundo do aviso, e o Desfazer o devolve como estava', async () => {
    expect(await gravacao.descartarAviso('a1')).toBe('feito');
    const descartado = { ...AVISO, status: 'ignorada', motivo: 'descartada', expiraEm: new Timestamp(1_799_592_000, 123_456_000) };
    expect(documentos.get(A1)).toEqual(descartado);
    expect(await gravacao.descartarAviso('a1')).toBe('feito');
    expect(documentos.get(A1)).toEqual(descartado);

    // Não volta a `nova`: a Cloud Function o leria de novo e poderia não o devolver à caixa.
    expect(await gravacao.devolverAviso(pendente)).toBe('feito');
    expect(documentos.get(A1)).toEqual({ ...AVISO, expiraEm: 'APAGAR' });

    documentos.set(A1, descartado);
    expect(await gravacao.devolverAviso({ ...pendente, status: 'naoEntendida', motivo: null })).toBe('feito');
    expect(documentos.get(A1)).toEqual({ ...AVISO, status: 'naoEntendida', motivo: 'APAGAR', expiraEm: 'APAGAR' });
  });

  test('descartar o que já saiu da caixa não mexe nele, e desfazer o que já voltou também não', async () => {
    for (const status of ['lancada', 'nova', 'duplicada']) {
      const aviso = { ...AVISO, status, motivo: undefined };
      documentos.set(A1, aviso);
      expect(await gravacao.descartarAviso('a1')).toBe('sumiu');
      expect(await gravacao.devolverAviso(pendente)).toBe('feito');
      expect(documentos.get(A1)).toBe(aviso);
    }
    // A ignorada pela Cloud Function, como a propaganda, não foi o casal que descartou.
    const propaganda = { ...AVISO, status: 'ignorada', motivo: 'propaganda' };
    documentos.set(A1, propaganda);
    expect(await gravacao.descartarAviso('a1')).toBe('sumiu');
    expect(await gravacao.devolverAviso(pendente)).toBe('feito');
    expect(documentos.get(A1)).toBe(propaganda);
    documentos.clear();
    expect(await gravacao.descartarAviso('a1')).toBe('sumiu');
    expect(await gravacao.devolverAviso(pendente)).toBe('sumiu');
  });

  test('ler de novo vale para o que faltou cadastro, e repetir não faz nada', async () => {
    expect(await gravacao.lerAvisoDeNovo('a1')).toBe('feito');
    const nova = { ...AVISO, status: 'nova', motivo: 'APAGAR' };
    expect(documentos.get(A1)).toEqual(nova);
    expect(await gravacao.lerAvisoDeNovo('a1')).toBe('feito');
    expect(documentos.get(A1)).toEqual(nova);
    for (const status of ['naoEntendida', 'lancada', 'ignorada']) {
      documentos.set(A1, { ...AVISO, status });
      expect(await gravacao.lerAvisoDeNovo('a1')).toBe('sumiu');
      expect(documentos.get(A1)).toEqual({ ...AVISO, status });
    }
  });
});

describe('sem a resposta do servidor', () => {
  test('sem internet, não salvou, e não espera as repetições', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const ler = vi.fn(async () => Promise.reject(erro('unavailable')));
    servidor.ler = ler;
    expect(await gravacao.salvar(lancamento(), true)).toBe('semConexao');
    expect(ler).toHaveBeenCalledTimes(1);
  });

  test('a credencial que não se renova por falta de rede também é falta de conexão', async () => {
    servidor.ler = () => Promise.reject(erro('auth/network-request-failed'));
    expect(await gravacao.apagar(lancamento())).toBe('semConexao');
  });

  test('a leitura que trava passa do prazo, e a que responde depois não grava mais', async () => {
    let responder = () => {};
    servidor.ler = () => new Promise((r) => (responder = r));
    const terminou = gravacao.salvar(lancamento(), true);
    await vi.advanceTimersByTimeAsync(9_999);
    responder();
    await vi.advanceTimersByTimeAsync(0);
    expect(await terminou).toBe('feito');

    documentos.clear();
    const atrasada = gravacao.salvar(lancamento(), true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await atrasada).toBe('semConexao');
    responder();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(documentos.size).toBe(0);
  });

  test('o envio sem resposta não diz que salvou nem que não salvou', async () => {
    servidor.enviar = nunca;
    const terminou = gravacao.salvar(lancamento(), true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await terminou).toBe('semResposta');
  });

  test('a queda no envio, com a repetição sem rede, também não', async () => {
    servidor.enviar = async () => {
      servidor.ler = () => Promise.reject(erro('unavailable'));
      throw erro('unavailable');
    };
    expect(await gravacao.salvar(lancamento(), true)).toBe('semResposta');
  });

  test('a falha passageira se repete sozinha', async () => {
    let falhas = 1;
    servidor.enviar = async () => {
      if (falhas-- > 0) throw erro('unavailable');
    };
    expect(await gravacao.salvar(lancamento(), true)).toBe('feito');
  });
});

describe('conferir', () => {
  const ancoras: Ancora[] = [
    { conta: 'c1', data: '2026-12-09', valorCentavos: 12345 },
    { conta: 'c2', data: '2026-12-09', valorCentavos: -50 },
    { conta: null, data: '2026-12-09', valorCentavos: 0 },
  ];
  const DOCS = [
    ['households/casa1/anchors/conta-c1-2026-12-09', { conta: 'c1', data: '2026-12-09', valorCentavos: 12345 }],
    ['households/casa1/anchors/conta-c2-2026-12-09', { conta: 'c2', data: '2026-12-09', valorCentavos: -50 }],
    ['households/casa1/anchors/caixa-2026-12-09', { data: '2026-12-09', valorCentavos: 0 }],
  ];

  test('as âncoras vão juntas, uma por conta por dia, e conferir de novo troca a do mesmo dia', async () => {
    expect(await gravacao.conferir([{ ...ancoras[0], valorCentavos: 1 }])).toBe('feito');
    expect(await gravacao.conferir(ancoras)).toBe('feito');
    expect(await gravacao.conferir(ancoras)).toBe('feito');
    expect([...documentos]).toEqual(DOCS);
  });

  test('sem conexão ou com recusa, nenhuma vai', async () => {
    servidor.ler = () => Promise.reject(erro('unavailable'));
    expect(await gravacao.conferir(ancoras)).toBe('semConexao');
    servidor.ler = async () => {};
    servidor.enviar = () => Promise.reject(erro('permission-denied'));
    expect(await gravacao.conferir(ancoras)).toBe('recusado');
    expect([...documentos]).toEqual([]);
  });
});

test('a recusa do servidor é recusa, e o console diz só o código', async () => {
  servidor.enviar = () => Promise.reject(erro('permission-denied'));
  expect(await gravacao.salvar(lancamento(), true)).toBe('recusado');
  expect(vi.mocked(console.warn).mock.calls).toEqual([['gravar: permission-denied']]);
});

test('o id do item novo vem do Firestore', () => {
  expect(gravacao.novoId()).toBe('sorteado');
});

describe('os cadastros', () => {
  const P1 = 'households/casa1/people/p1';
  const C1 = 'households/casa1/accounts/c1';
  const AZUL = 'households/casa1/cards/azul';
  const UBER = 'households/casa1/categories/u';
  const pessoa: Cadastro = { parte: 'pessoas', valor: { id: 'p1', nome: 'Ana', nomeCompleto: null, entrouNoApp: false, arquivada: false } };
  const conta: Cadastro = {
    parte: 'contas',
    valor: { id: 'c1', nome: 'Corrente', tipo: 'caixa', titular: 'p1', banco: 'inter', arquivada: false, fluxoDeCaixa: true, mae: null, recebeCashback: false, chequeEspecialCentavos: 150000 },
  };
  const dias = { contaDebito: 'c1', diaFechamento: 20, diaVencimento: 28 };
  const cartao = (finais: string[], limiteCentavos: number | null): Cadastro => ({
    parte: 'cartoes',
    valor: { id: 'azul', nome: 'Azul', titular: 'p1', banco: null, finais, ...dias, arquivada: false, limiteCentavos },
  });
  const uber = (mae: string | null): Cadastro => ({ parte: 'categorias', valor: { id: 'u', nome: 'Uber', mae, arquivada: false } });

  test('o novo vai ativo, sem os campos vazios, e salvar de novo deixa um só', async () => {
    for (const novo of [pessoa, conta, cartao(['0001', '5678'], 500000), uber('t')]) {
      expect(await gravacao.cadastrar(novo, true)).toBe('feito');
    }
    expect([...documentos]).toEqual([
      [P1, { nome: 'Ana', arquivada: false }],
      [C1, { nome: 'Corrente', tipo: 'caixa', titular: 'p1', banco: 'inter', fluxoDeCaixa: true, chequeEspecialCentavos: 150000, arquivada: false }],
      [AZUL, { nome: 'Azul', titular: 'p1', ...dias, finais: '0001,5678', limiteCentavos: 500000, arquivada: false }],
      [UBER, { nome: 'Uber', mae: 't', arquivada: false }],
    ]);
    expect(await gravacao.cadastrar(conta, true)).toBe('feito');
    expect(documentos.size).toBe(4);
  });

  test('o editado mantém o uid e o arquivamento do servidor, e o campo esvaziado sai', async () => {
    documentos.set(P1, { nome: 'Velha', nomeCompleto: 'Ana Exemplo', uid: 'x', arquivada: true });
    documentos.set(AZUL, { nome: 'Azul', finais: '0001', banco: 'bb', limiteCentavos: 500000, arquivada: false });
    expect(await gravacao.cadastrar(pessoa, false)).toBe('feito');
    expect(documentos.get(P1)).toEqual({ nome: 'Ana', nomeCompleto: 'APAGAR', uid: 'x', arquivada: true });
    expect(await gravacao.cadastrar(cartao([], null), false)).toBe('feito');
    expect(documentos.get(AZUL)).toEqual({ nome: 'Azul', titular: 'p1', ...dias, finais: 'APAGAR', banco: 'APAGAR', limiteCentavos: 'APAGAR', arquivada: false });
  });

  test('a subconta do cashback leva a marca, que sai do documento ao desmarcar', async () => {
    const subconta = (recebeCashback: boolean) =>
      ({ ...conta, valor: { ...conta.valor, tipo: 'investimento', fluxoDeCaixa: false, mae: 'c0', recebeCashback } }) as Cadastro;
    expect(await gravacao.cadastrar(subconta(true), true)).toBe('feito');
    expect(documentos.get(C1)).toMatchObject({ mae: 'c0', recebeCashback: true });
    expect(await gravacao.cadastrar(subconta(false), false)).toBe('feito');
    expect(documentos.get(C1)).toMatchObject({ mae: 'c0', recebeCashback: 'APAGAR' });
  });

  test('arquivar troca só o arquivamento, e põe a marca do fluxo na conta que não a tem', async () => {
    const arquivada = { ...conta, valor: { ...conta.valor, arquivada: true } } as Cadastro;
    documentos.set(C1, { nome: 'Outro nome', fluxoDeCaixa: false, arquivada: false });
    expect(await gravacao.arquivar(arquivada)).toBe('feito');
    expect(documentos.get(C1)).toEqual({ nome: 'Outro nome', fluxoDeCaixa: false, arquivada: true });
    documentos.set(C1, { nome: 'Antes da marca', arquivada: false });
    expect(await gravacao.arquivar(arquivada)).toBe('feito');
    expect(documentos.get(C1)).toEqual({ nome: 'Antes da marca', fluxoDeCaixa: true, arquivada: true });
    documentos.set(UBER, { nome: 'Uber', mae: 't', arquivada: true });
    expect(await gravacao.arquivar(uber('t'))).toBe('feito');
    expect(documentos.get(UBER)).toEqual({ nome: 'Uber', mae: 't', arquivada: false });
  });

  test('o que não existe não é criado', async () => {
    expect(await gravacao.cadastrar(pessoa, false)).toBe('sumiu');
    expect(await gravacao.arquivar(pessoa)).toBe('sumiu');
    expect(documentos.size).toBe(0);
  });
});

describe('as recorrências', () => {
  const HOJE = '2026-12-18';
  const R1 = 'households/casa1/recurrences/r1';
  const DEZ = 'households/casa1/transactions/r1-2026-12';
  const JAN = 'households/casa1/transactions/r1-2027-01';
  const aluguel: Recorrencia = {
    id: 'r1',
    descricao: 'Aluguel',
    valorCentavos: -150000,
    natureza: 'despesa',
    regra: 'fixo',
    dia: 25,
    inicio: null,
    conta: 'c1',
    categoria: null,
    geradoAte: null,
    contraConta: null,
    arquivada: false,
    valorConfirmado: false,
  };
  const DOC_R1 = { descricao: 'Aluguel', valorCentavos: -150000, natureza: 'despesa', regra: 'fixo', dia: 25, conta: 'c1', arquivada: false };
  const previsto = (data: string, resto: object = {}) => ({
    data,
    descricao: 'Aluguel',
    valorCentavos: -150000,
    status: 'previsto',
    natureza: 'despesa',
    origem: 'manual',
    conta: 'c1',
    recorrencia: 'r1',
    ...resto,
  });
  const contas: Conta[] = [
    { id: 'c1', nome: 'Corrente', tipo: 'caixa', titular: 'p1', banco: null, arquivada: false, fluxoDeCaixa: true, mae: null, recebeCashback: false, chequeEspecialCentavos: null },
  ];
  const gerado = (resto: object = {}) => {
    documentos.set(R1, { ...DOC_R1, geradoAte: '2027-01', ...resto });
    documentos.set(DEZ, previsto('2026-12-25'));
    documentos.set(JAN, previsto('2027-01-25'));
  };

  test('a nova vai sem mês gerado, e a geração cria o previsto e avança o mês, juntos', async () => {
    expect(await gravacao.salvarRecorrencia(aluguel, true, HOJE)).toBe('feito');
    expect([...documentos]).toEqual([[R1, DOC_R1]]);
    expect(await gravacao.gerarPrevisto('r1', contas, HOJE)).toBe('feito');
    const depois = [
      [R1, { ...DOC_R1, geradoAte: '2027-01' }],
      [DEZ, previsto('2026-12-25')],
      [JAN, previsto('2027-01-25')],
    ];
    expect(Object.fromEntries(documentos)).toEqual(Object.fromEntries(depois));
    // De novo, como a resposta perdida ou o outro aparelho.
    expect(await gravacao.gerarPrevisto('r1', contas, HOJE)).toBe('feito');
    expect(await gravacao.salvarRecorrencia(aluguel, true, HOJE)).toBe('feito');
    expect(Object.fromEntries(documentos)).toEqual(Object.fromEntries(depois));
  });

  test('a geração não troca o previsto que já existe', async () => {
    documentos.set(R1, DOC_R1);
    const editado = previsto('2026-12-28', { valorCentavos: -155000, status: 'realizado' });
    documentos.set(DEZ, editado);
    expect(await gravacao.gerarPrevisto('r1', contas, HOJE)).toBe('feito');
    expect(documentos.get(DEZ)).toEqual(editado);
    expect(documentos.get(JAN)).toEqual(previsto('2027-01-25'));
  });

  test('a mudança leva junto o previsto intocado, e o mês gerado e o arquivamento são os do servidor', async () => {
    gerado();
    documentos.set(DEZ, previsto('2026-12-25', { categoria: 'casa' }));
    expect(await gravacao.salvarRecorrencia({ ...aluguel, valorCentavos: -160000, arquivada: true }, false, HOJE)).toBe('feito');
    expect(Object.fromEntries(documentos)).toEqual({
      [R1]: { ...DOC_R1, valorCentavos: -160000, geradoAte: '2027-01' },
      [DEZ]: previsto('2026-12-25', { categoria: 'casa' }),
      [JAN]: previsto('2027-01-25', { valorCentavos: -160000 }),
    });
    gerado({ arquivada: true });
    expect(await gravacao.salvarRecorrencia(aluguel, false, HOJE)).toBe('feito');
    expect(documentos.get(R1)).toEqual({ ...DOC_R1, geradoAte: '2027-01', arquivada: true });
  });

  test('arquivar apaga o previsto intocado e mantém o que mudou em outro aparelho, e reativar o devolve', async () => {
    gerado({ descricao: 'Aluguel' });
    expect(await gravacao.arquivarRecorrencia('r1', true, HOJE)).toBe('feito');
    expect([...documentos]).toEqual([[R1, { ...DOC_R1, geradoAte: '2027-01', arquivada: true }]]);
    // A recorrência arquivada não gera, e arquivar de novo não muda nada.
    expect(await gravacao.gerarPrevisto('r1', contas, HOJE)).toBe('feito');
    expect(await gravacao.arquivarRecorrencia('r1', true, HOJE)).toBe('feito');
    expect(documentos.size).toBe(1);
    expect(await gravacao.arquivarRecorrencia('r1', false, HOJE)).toBe('feito');
    expect(documentos.get(R1)).toEqual({ ...DOC_R1, geradoAte: '2026-11' });
    await gravacao.gerarPrevisto('r1', contas, HOJE);
    expect([...documentos.keys()].sort()).toEqual([R1, DEZ, JAN].sort());
    // Reativar de novo, sem saber se valeu, não volta o mês gerado.
    expect(await gravacao.arquivarRecorrencia('r1', false, HOJE)).toBe('feito');
    expect(documentos.get(R1)).toEqual({ ...DOC_R1, geradoAte: '2027-01' });
  });

  test('trocar o intervalo apaga cada previsto intocado, e o novo nasce sem passar por cima do editado', async () => {
    const semanal: Recorrencia = { ...aluguel, regra: 'semanas', dia: 1, inicio: '2026-12-29' };
    const doDia = (dia: string) => `households/casa1/transactions/r1-${dia}`;
    const dias = () => [...documentos.keys()].filter((caminho) => caminho !== R1).map((caminho) => caminho.slice(-10)).sort();
    expect(await gravacao.salvarRecorrencia(semanal, true, HOJE)).toBe('feito');
    expect(await gravacao.gerarPrevisto('r1', contas, HOJE)).toBe('feito');
    expect(dias()).toEqual(['2026-12-29', '2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26']);
    const editado = previsto('2027-01-13', { valorCentavos: -155000 });
    documentos.set(doDia('2027-01-12'), editado);
    documentos.delete(doDia('2027-01-05'));
    const quinzenal: Recorrencia = { ...semanal, dia: 2 };
    expect(await gravacao.salvarRecorrencia(quinzenal, false, HOJE)).toBe('feito');
    expect(dias()).toEqual(['2027-01-12']);
    expect(documentos.get(R1)).toEqual({ ...DOC_R1, regra: 'semanas', dia: 2, inicio: '2026-12-29', geradoAte: '2026-11' });
    expect(await gravacao.gerarPrevisto('r1', contas, HOJE)).toBe('feito');
    expect(dias()).toEqual(['2026-12-29', '2027-01-12', '2027-01-26']);
    expect(documentos.get(doDia('2027-01-12'))).toEqual(editado);
    // Salvar de novo, sem saber se valeu, não volta o mês gerado.
    expect(await gravacao.salvarRecorrencia(quinzenal, false, HOJE)).toBe('feito');
    expect(documentos.get(R1)).toMatchObject({ geradoAte: '2027-01' });
    expect(dias()).toEqual(['2026-12-29', '2027-01-12', '2027-01-26']);
  });

  test('a que não existe não é criada', async () => {
    expect(await gravacao.salvarRecorrencia(aluguel, false, HOJE)).toBe('sumiu');
    expect(await gravacao.arquivarRecorrencia('r1', true, HOJE)).toBe('sumiu');
    expect(await gravacao.gerarPrevisto('r1', contas, HOJE)).toBe('sumiu');
    expect(documentos.size).toBe(0);
  });

  test('com recusa, nem a recorrência nem o previsto mudam', async () => {
    gerado();
    const antes = [...documentos];
    servidor.enviar = () => Promise.reject(erro('permission-denied'));
    expect(await gravacao.salvarRecorrencia({ ...aluguel, dia: 28 }, false, HOJE)).toBe('recusado');
    expect(await gravacao.arquivarRecorrencia('r1', true, HOJE)).toBe('recusado');
    expect([...documentos]).toEqual(antes);
  });
});
