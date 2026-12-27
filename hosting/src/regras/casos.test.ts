import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { casaNoDia, movimentoDe } from './casaNoDia.ts';
import type { Conferencia } from './conferencia.ts';
import type { Dia, Mes } from './dias.ts';
import { feriados, proximoUtil } from './diasUteis.ts';
import { aberta, type Fatura, faturasDe } from './faturas.ts';
import { desde, fluxoDoMes } from './fluxoDoMes.ts';
import { avisoNoVermelho, type MenorSaldo, type MenoresSaldos } from './menorSaldo.ts';
import type { Ancora, Cartao, Casa, Compra, Conta, Lancamento } from './modelos.ts';
import { type Movimento, projetar } from './saldoProjetado.ts';

/*
 * Os casos de `casos/`, na raiz do repositório: casas inventadas com o resultado esperado. O app lê os mesmos
 * arquivos (`CasosTest.kt`), e é por eles que as regras escritas nos dois lados não se afastam. O formato
 * está no README, em Testes.
 */

type Json = Record<string, unknown>;

const PASTA = new URL('../../../casos/', import.meta.url);
const DA_CASA = ['hoje', 'contas', 'cartoes', 'ancoras', 'compras', 'lancamentos', 'noBanco'];

/** O campo escrito errado reprova, em vez de sumir da conta. */
function soComOsCampos(json: Json, campos: readonly string[]): void {
  const estranhos = Object.keys(json).filter((campo) => !campos.includes(campo));
  if (estranhos.length > 0) throw new Error(`campo desconhecido: ${estranhos}`);
}

/** Os itens da lista [campo] do caso, com os [padroes] no que falta. O campo sem padrão é obrigatório. */
function lista<T extends Json>(caso: Json, campo: string, obrigatorios: string[], padroes: (item: Json) => Json): T[] {
  return ((caso[campo] ?? []) as Json[]).map((item) => {
    const base = padroes(item);
    soComOsCampos(item, [...obrigatorios, ...Object.keys(base)]);
    for (const nome of obrigatorios) if (item[nome] === undefined) throw new Error(`falta ${nome} em ${campo}`);
    return { ...base, ...item } as T;
  });
}

function ler(caso: Json) {
  const contas = lista<Conta>(caso, 'contas', ['id', 'tipo'], (c) => ({
    nome: c.id,
    arquivada: false,
    fluxoDeCaixa: c.tipo === 'caixa',
  }));
  const cartoes = lista<Cartao>(caso, 'cartoes', ['id', 'nome', 'contaDebito', 'diaFechamento', 'diaVencimento'], () => ({
    arquivada: false,
  }));
  const ancoras = lista<Ancora>(caso, 'ancoras', ['data', 'valorCentavos'], () => ({ conta: null }));
  const compras = lista<Compra>(caso, 'compras', ['id', 'cartao', 'data', 'valorCentavos'], (c) => ({
    descricao: c.id,
    parcelas: 1,
    categoria: null,
    origem: 'manual',
    captura: null,
    estornadaEm: null,
  }));
  const lancamentos = lista<Lancamento>(caso, 'lancamentos', ['id', 'data', 'valorCentavos', 'status'], (l) => ({
    descricao: l.id,
    natureza: (l.valorCentavos as number) > 0 ? 'receita' : 'despesa',
    origem: 'manual',
    conta: null,
    categoria: null,
    contraConta: null,
    recorrencia: null,
    cartao: null,
    captura: null,
  }));
  const casa: Casa = { contas, cartoes, categorias: [], lancamentos, compras, ancoras };
  return { hoje: caso.hoje as Dia | undefined, casa };
}

/** O que as regras dão em cada parte do [esperado]. As perguntas, como o mês do fluxo, vêm dele mesmo. */
function resultado(caso: Json, esperado: Json): Json {
  const { hoje, casa } = ler(caso);
  const semProjecao = faturasDe(casa.compras, casa.cartoes, casa.lancamentos);
  // Com o dia, a mesma junção que a tela usa.
  const noDia = hoje === undefined ? null : { hoje, ...casaNoDia(casa, hoje) };
  const movimento = noDia?.movimento ?? movimentoDe(casa, semProjecao);
  const comHoje = () => {
    if (noDia === null) throw new Error('falta o hoje');
    return noDia;
  };

  const partes: Record<string, (pedido: never) => unknown> = {
    feriados: (anos: Json) => Object.fromEntries(Object.keys(anos).map((ano) => [ano, feriados(Number(ano))])),
    proximoUtil: (dias: Json) => Object.fromEntries(Object.keys(dias).map((dia) => [dia, proximoUtil(dia)])),
    faturas: () => semProjecao.map(fatura),
    projecao: () => comHoje().faturas.map((f) => projetada(f, comHoje().hoje)),
    saldo: (perguntas: PerguntaDeSaldo[]) => perguntas.map((p) => saldo(movimento, p)),
    fluxo: (perguntas: { mes: Mes; conta?: string }[]) => perguntas.map((p) => fluxo(movimento, p.mes, p.conta ?? null)),
    menores: () => menores(comHoje().menores, comHoje().hoje, (caso.noBanco ?? {}) as Record<string, number>),
    conferencia: () => conferencia(comHoje().conferencia),
  };
  soComOsCampos(esperado, Object.keys(partes));
  return Object.fromEntries(Object.entries(esperado).map(([parte, pedido]) => [parte, partes[parte](pedido as never)]));
}

function fatura(f: Fatura) {
  const l = f.lancamento;
  return {
    id: f.id,
    fecha: f.fechamento,
    vence: f.vencimento,
    itens: f.itens.map((i) => [i.compra.id, i.parcela, i.valorCentavos, i.situacao, i.data]),
    soma: f.somaCentavos,
    ...(f.gravada !== null && { gravada: true }),
    lancamento: [l.data, l.descricao, l.valorCentavos, l.status, l.natureza, l.origem, l.conta, l.cartao],
  };
}

function projetada(f: Fatura, hoje: Dia) {
  return {
    id: f.id,
    soma: f.somaCentavos,
    noFluxo: f.noFluxo.valorCentavos,
    aberta: aberta(f, hoje),
    ...(f.projecao !== null && { porDia: f.projecao.porDiaCentavos, dias: f.projecao.dias }),
    ...(f.projecao?.cicloInteiro && { cicloInteiro: true }),
  };
}

type PerguntaDeSaldo = { inicio: Dia; fim: Dia; conta?: string };

function saldo(movimento: Movimento, { inicio, fim, conta }: PerguntaDeSaldo) {
  const pergunta = { inicio, fim, ...(conta !== undefined && { conta }) };
  let projecao: ReturnType<typeof projetar>;
  try {
    projecao = projetar(movimento, inicio, fim, conta);
  } catch (e) {
    if (e instanceof RangeError) return { ...pergunta, recusado: true };
    throw e;
  }
  if (projecao === null) return { ...pergunta, semSaldo: true };
  const { dias, menor, final } = projecao;
  const muda = dias.filter((dia, i) => i === 0 || dia.saldoCentavos !== dias[i - 1].saldoCentavos);
  return {
    ...pergunta,
    dias: dias.length,
    muda: Object.fromEntries(muda.map((dia) => [dia.data, dia.saldoCentavos])),
    menor: [menor.data, menor.saldoCentavos],
    final: final.saldoCentavos,
  };
}

function fluxo(movimento: Movimento, mes: Mes, conta: string | null) {
  const f = fluxoDoMes(movimento, mes, conta);
  const inicio = desde(movimento.ancoras, movimento.contas, mes);
  return {
    mes: f.mes,
    ...(f.conta !== null && { conta: f.conta }),
    ...(inicio !== null && { desde: inicio }),
    ...(f.saldoAnterior !== null && { anterior: f.saldoAnterior }),
    linhas: f.linhas.map((l) => [l.lancamento.id, l.valor, l.saldo, l.coluna]),
    ...(f.saldoFinal !== null && { final: f.saldoFinal }),
  };
}

function menores(m: MenoresSaldos, hoje: Dia, noBanco: Record<string, number>) {
  const menor = ({ conta, menor, primeiroNegativo }: MenorSaldo) => ({
    ...(conta !== null && { conta: conta.id }),
    menor: [menor.data, menor.saldoCentavos],
    ...(primeiroNegativo !== null && { negativoEm: primeiroNegativo }),
  });
  return {
    ate: m.ate,
    contas: m.contas.map(menor),
    ...(m.total !== null && { total: menor(m.total) }),
    noVermelho: m.noVermelho.map((v) => {
      const conta = v.conta?.id ?? null;
      return [conta, avisoNoVermelho(v, hoje, conta === null ? null : (noBanco[conta] ?? null))];
    }),
  };
}

function conferencia(c: Conferencia) {
  return {
    contas: c.contas.map((conta) => [conta.conta.id, conta.esperadoNoBanco, conta.conferidaEm]),
    ...(c.total !== null && { total: c.total }),
    ...(c.conferidaEm !== null && { conferidaEm: c.conferidaEm }),
    ...(c.emDiasDiferentes && { emDiasDiferentes: true }),
    ...(c.contasSemConferencia > 0 && { semConferencia: c.contasSemConferencia }),
  };
}

const arquivos = readdirSync(PASTA).filter((nome) => nome.endsWith('.json'));

test('há casos para conferir', () => {
  expect(arquivos.length).toBeGreaterThan(0);
});

describe.each(arquivos)('%s', (arquivo) => {
  const raiz = JSON.parse(readFileSync(new URL(arquivo, PASTA), 'utf8')) as Json;
  soComOsCampos(raiz, ['sobre', 'casa', 'casos']);
  const casa = (raiz.casa ?? {}) as Json;
  soComOsCampos(casa, DA_CASA);

  // O que o caso não traz vem da casa do arquivo. O arquivo sem nenhum caso reprova, pelo próprio Vitest.
  test.each((raiz.casos as Json[]).map((caso) => ({ nome: caso.nome, caso: { ...casa, ...caso } as Json })))('$nome', ({ caso }) => {
    soComOsCampos(caso, [...DA_CASA, 'nome', 'esperado']);
    const esperado = caso.esperado as Json;
    expect(Object.keys(esperado)).not.toHaveLength(0);
    expect(resultado(caso, esperado)).toStrictEqual(esperado);
  });
});
