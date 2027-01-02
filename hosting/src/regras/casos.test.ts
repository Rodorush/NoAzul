import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { baixas, comBaixa } from './baixa.ts';
import {
  BANCOS_DO_CADASTRO,
  type Cadastro,
  categoriasNaOrdem,
  FECHAM_EM_DIA_UTIL,
  finaisDigitados,
  NOME_DO_BANCO,
  nomesDasContas,
  resumoDaPessoa,
  subcontasDepoisDaMae,
  validarCadastro,
} from './cadastros.ts';
import { type CasaNoDia, casaNoDia, movimentoDe } from './casaNoDia.ts';
import { somar } from './centavos.ts';
import {
  chequeEspecialDe,
  type Conferencia,
  conferenciaDaConta,
  type ContaNaConferencia,
  diferenca,
  diferencaTotal,
  disponivel,
  novaAncora,
  novasAncoras,
} from './conferencia.ts';
import { comPrevista, previstasDosAvisos } from './compraPrevista.ts';
import { type Dia, fimDoMes, type Mes } from './dias.ts';
import { enesimoUtil, feriados, proximoUtil, utilMaisProximo } from './diasUteis.ts';
import { centavosComSinalDe, centavosDe, paraEditar, paraEditarSaldo, trocarSinal } from './dinheiro.ts';
import { documentoDaCompra, documentoDaRecorrencia, documentoDoLancamento } from './documento.ts';
import { aberta, type Fatura, faturasDe, porFinal, porPagar, usoDoLimite, vizinhas } from './faturas.ts';
import { COLUNAS, type ColunaDoFechamento, type Fechamento, type FechamentoDoMes, fechamentoDoMes } from './fechamentoDoMes.ts';
import { faltaOFinal, finaisParaEscolher, finalDaCompra } from './finalDoCartao.ts';
import { anteriorDe, desde, ehProjecao, fluxoDoMes, type LinhaDoFluxo, repeteOHoje, saldoNoFim } from './fluxoDoMes.ts';
import { type GrupoDoFechamento, type ItensDoFechamento, itensDoFechamento, type LinhaDoFechamento } from './itensDoFechamento.ts';
import { type CamposDoLugar, camposDoLugar, comOLugar, type LugarConhecido, lugaresConhecidos, lugaresPara, SEM_LUGAR } from './lugaresConhecidos.ts';
import { avisoNoVermelho, foraDoChequeEspecial, type MenorSaldo } from './menorSaldo.ts';
import type { Ancora, Cartao, Casa, Categoria, Compra, Conta, Lancamento, NomeDeLugar, Pessoa, Recorrencia } from './modelos.ts';
import { mudancaDeNome, nomeDado, nomeLongo, nomesPorLugar } from './nomesDosLugares.ts';
import { type Patrimonio, patrimonioDe, somaDosSaldos } from './patrimonio.ts';
import { BANCOS, descricaoSugerida, diaDoAviso, expiraEm, hojeNoFormulario, idDoLancamento, MOTIVOS, STATUS_PENDENTES } from './pendente.ts';
import { confirmado, podeConfirmar, podeMudar, podeRealizar } from './previsto.ts';
import { realizado } from './realizar.ts';
import { receitasSemCategoria } from './receitasSemCategoria.ts';
import { aGerar, aoSalvar, datasEm, ocorrencias, validarRecorrencia } from './recorrencias.ts';
import { type Bloco, confirmadoDe, type ItemDoRelatorio, type Relatorio, relatorioDoMes, type SaldoDaCategoria, type Soma } from './relatorio.ts';
import { type Movimento, projetar } from './saldoProjetado.ts';
import { lugarDe, nomeDoLugar, sugerida, sugestaoDe } from './sugestaoDeCategoria.ts';
import { deEPara, transferencia, transferenciaDaRecorrencia } from './transferencia.ts';
import { validarCompra, validarLancamento } from './validacao.ts';

/*
 * Os casos de `casos/`, na raiz do repositório: casas inventadas com o resultado esperado. O app lê os mesmos
 * arquivos (`CasosTest.kt`), e é por eles que as regras escritas nos dois lados não se afastam. O formato
 * está no README, em Testes.
 */

type Json = Record<string, unknown>;

const PASTA = new URL('../../../casos/', import.meta.url);
const DA_CASA = ['hoje', 'pessoas', 'contas', 'cartoes', 'categorias', 'nomesDosLugares', 'ancoras', 'compras', 'lancamentos'];
/** O lançamento, a compra, a recorrência e o cadastro das perguntas de validação e de gravação. */
const DAS_PERGUNTAS = ['lancamento', 'compra', 'recorrencia', 'pessoa', 'conta', 'cartao', 'categoria'];

/** O campo escrito errado reprova, em vez de sumir da conta. */
function soComOsCampos(json: Json, campos: readonly string[]): void {
  const estranhos = Object.keys(json).filter((campo) => !campos.includes(campo));
  if (estranhos.length > 0) throw new Error(`campo desconhecido: ${estranhos}`);
}

/** O [item] do caso com os [padroes] no que falta. O campo sem padrão é obrigatório. */
function lido<T extends Json>(item: Json, obrigatorios: string[], padroes: Json): T {
  soComOsCampos(item, [...obrigatorios, ...Object.keys(padroes)]);
  for (const nome of obrigatorios) if (item[nome] === undefined) throw new Error(`falta ${nome} em ${item.id}`);
  return { ...padroes, ...item } as T;
}

const lista = (caso: Json, campo: string) => (caso[campo] ?? []) as Json[];

const pessoaDe = (p: Json) => lido<Pessoa>(p, ['id', 'nome'], { nomeCompleto: null, entrouNoApp: false, arquivada: false });

const contaDe = (c: Json) =>
  lido<Conta>(c, ['id', 'tipo'], {
    nome: c.id,
    titular: 'p1',
    banco: null,
    arquivada: false,
    fluxoDeCaixa: c.tipo === 'caixa',
    mae: null,
    recebeCashback: false,
    chequeEspecialCentavos: null,
  });

const cartaoDe = (c: Json) =>
  lido<Cartao>(c, ['id', 'nome', 'contaDebito', 'diaFechamento', 'diaVencimento'], {
    titular: 'p1',
    banco: null,
    finais: [],
    arquivada: false,
    limiteCentavos: null,
  });

const categoriaDe = (c: Json) => lido<Categoria>(c, ['id'], { nome: c.id, mae: null, arquivada: false });

const nomeDeLugarDe = (n: Json) => lido<NomeDeLugar>(n, ['lugar', 'nome'], {});

const ancoraDe = (a: Json) => lido<Ancora>(a, ['data', 'valorCentavos'], { conta: null });

const compraDe = (c: Json) =>
  lido<Compra>(c, ['id', 'cartao', 'data', 'valorCentavos'], {
    final: null,
    descricao: c.id,
    parcelas: 1,
    categoria: null,
    origem: 'manual',
    captura: null,
    estornadaEm: null,
    foraDaMedia: false,
    prevista: false,
  });

const lancamentoDe = (l: Json) =>
  lido<Lancamento>(l, ['id', 'data', 'valorCentavos', 'status'], {
    descricao: l.id,
    natureza: (l.valorCentavos as number) > 0 ? 'receita' : 'despesa',
    origem: 'manual',
    conta: null,
    categoria: null,
    contraConta: null,
    recorrencia: null,
    cartao: null,
    captura: null,
    valorConfirmado: false,
  });

const recorrenciaDe = (r: Json) =>
  lido<Recorrencia>(r, ['id', 'descricao', 'valorCentavos', 'natureza', 'regra', 'dia'], {
    inicio: null,
    conta: null,
    contraConta: null,
    categoria: null,
    geradoAte: null,
    arquivada: false,
    valorConfirmado: false,
  });

function ler(caso: Json) {
  const casa: Casa = {
    pessoas: lista(caso, 'pessoas').map(pessoaDe),
    contas: lista(caso, 'contas').map(contaDe),
    cartoes: lista(caso, 'cartoes').map(cartaoDe),
    categorias: lista(caso, 'categorias').map(categoriaDe),
    nomesDosLugares: lista(caso, 'nomesDosLugares').map(nomeDeLugarDe),
    lancamentos: lista(caso, 'lancamentos').map(lancamentoDe),
    compras: lista(caso, 'compras').map(compraDe),
    // Nenhuma regra sobre a casa inteira as lê: a recorrência do caso vem nas perguntas.
    recorrencias: [],
    ancoras: lista(caso, 'ancoras').map(ancoraDe),
  };
  return { hoje: caso.hoje as Dia | undefined, casa };
}

/** O que as regras dão em cada parte do [esperado]. As perguntas, como o mês do fluxo, vêm dele mesmo. */
function resultado(caso: Json, esperado: Json): Json {
  const { hoje, casa } = ler(caso);
  // Sem o dia, nenhuma prevista está atrasada.
  const semProjecao = faturasDe(casa.compras, casa.cartoes, casa.lancamentos, hoje ?? '0001-01-01');
  // Com o dia, a mesma junção que a tela usa.
  const noDia = hoje === undefined ? null : { hoje, ...casaNoDia(casa, hoje) };
  const movimento = noDia?.movimento ?? movimentoDe(casa, semProjecao);
  const comHoje = () => {
    if (noDia === null) throw new Error('falta o hoje');
    return noDia;
  };

  const naLista = (id: string) => {
    const lancamento = movimento.lancamentos.find((l) => l.id === id);
    if (lancamento === undefined) throw new Error(`falta ${id} na lista`);
    return lancamento;
  };

  const validarNaCasa = (cadastroDe: (com: Json) => Cadastro) => (perguntas: PerguntaDeValidacao[]) =>
    perguntas.map((p) => validada(p, validarCadastro(cadastroDe(p.com), casa)));

  const daRecorrencia = (trocas: Json) => recorrenciaDe({ ...(caso.recorrencia as Json), ...trocas });

  /** A conferência que tem a conta do [id]: a dela só, se está fora do fluxo de caixa, ou a de todas. */
  const conferenciaPara = (id: string | undefined): Conferencia => {
    const fora = casa.contas.find((c) => c.id === id && !c.fluxoDeCaixa);
    return fora === undefined ? comHoje().conferencia : conferenciaDaConta(movimento, fora, comHoje().hoje);
  };

  const partes: Record<string, (pedido: never) => unknown> = {
    feriados: (anos: Json) => Object.fromEntries(Object.keys(anos).map((ano) => [ano, feriados(Number(ano))])),
    proximoUtil: (dias: Json) => Object.fromEntries(Object.keys(dias).map((dia) => [dia, proximoUtil(dia)])),
    utilMaisProximo: (dias: Json) => Object.fromEntries(Object.keys(dias).map((dia) => [dia, utilMaisProximo(dia)])),
    enesimoUtil: (meses: Record<Mes, Json>) =>
      Object.fromEntries(
        Object.entries(meses).map(([mes, dias]) => [
          mes,
          Object.fromEntries(Object.keys(dias).map((n) => [n, enesimoUtil(mes, Number(n))])),
        ]),
      ),
    faturas: () => semProjecao.map(fatura),
    porFinal: () => semProjecao.map((f) => ({ id: f.id, grupos: gruposDoFinal(f) })),
    porPagar: () =>
      porPagar(comHoje().faturas, casa.contas, comHoje().hoje).map(({ id, lancamento: l }) => [id, l.data, l.valorCentavos]),
    vizinhas: () => {
      const faturas = noDia?.faturas ?? semProjecao;
      return faturas.map((f) => {
        const { anterior, seguinte } = vizinhas(faturas, f);
        return [f.id, anterior?.id ?? null, seguinte?.id ?? null];
      });
    },
    limite: () =>
      casa.cartoes.flatMap((c) => {
        const uso = usoDoLimite(c, comHoje().faturas, comHoje().hoje);
        return uso === null ? [] : [[c.id, uso.limiteCentavos, uso.usadoCentavos, uso.disponivelCentavos]];
      }),
    projecao: () => comHoje().faturas.map((f) => projetada(f, comHoje().hoje)),
    media: () => comHoje().faturas.flatMap(daMedia),
    saldo: (perguntas: PerguntaDeSaldo[]) => perguntas.map((p) => saldo(movimento, p)),
    fluxo: (perguntas: { mes: Mes; conta?: string }[]) => perguntas.map((p) => fluxo(movimento, p.mes, p.conta ?? null)),
    ehProjecao: (perguntas: { mes: Mes; conta?: string }[]) =>
      perguntas.map(({ mes, conta }) => {
        const [anterior, final] = [anteriorDe(fluxoDoMes(movimento, mes, conta ?? null)), saldoNoFim(movimento, mes, conta ?? null)];
        return {
          mes,
          ...(conta !== undefined && { conta }),
          ...(anterior !== null && { anterior: ehProjecao(anterior, comHoje().hoje) }),
          ...(final !== null && { final: ehProjecao(final, comHoje().hoje) }),
        };
      }),
    topo: (perguntas: { mes: Mes }[]) =>
      perguntas.map(({ mes }) => {
        const { total, contas } = comHoje().conferencia;
        const valores = (hojeNoBanco: number | null, conta: string | null) => {
          if (hojeNoBanco === null) return [];
          const final = saldoNoFim(movimento, mes, conta);
          return final === null || repeteOHoje(final, hojeNoBanco) ? [hojeNoBanco] : [hojeNoBanco, final.saldoCentavos];
        };
        return {
          mes,
          todas: valores(total, null),
          contas: Object.fromEntries(contas.map((c) => [c.conta.id, valores(c.esperadoNoBanco, c.conta.id)])),
        };
      }),
    menor: () => menor(comHoje().menor, comHoje().hoje, comHoje().conferencia),
    chequeEspecial: () => {
      const { conferencia } = comHoje();
      const comLimite = conferencia.contas.filter((c) => c.conta.chequeEspecialCentavos !== null);
      return {
        contas: comLimite.map((c) => [c.conta.id, c.conta.chequeEspecialCentavos, disponivel(c)]),
        total: chequeEspecialDe(conferencia),
      };
    },
    conferencia: () => conferencia(comHoje().conferencia),
    aConferir: () => {
      const { semConta, realizadosSemConta } = comHoje().conferencia;
      return { semConta, lancamentos: realizadosSemConta.map((l) => l.id) };
    },
    conferir: (perguntas: PerguntaDaConferencia[]) => perguntas.map((p) => conferir(conferenciaPara(p.conta), p)),
    patrimonio: () => patrimonio(patrimonioDe(movimento, comHoje().hoje)),
    foraDoFluxo: () => casa.contas.filter((c) => !c.fluxoDeCaixa).flatMap((c) => saldos(conferenciaPara(c.id))),
    saldoDigitado: (textos: Json) => Object.fromEntries(Object.keys(textos).map((texto) => [texto, centavosComSinalDe(texto)])),
    trocarSinal: (textos: Json) => Object.fromEntries(Object.keys(textos).map((texto) => [texto, trocarSinal(texto)])),
    valorDigitado: (textos: Json) => Object.fromEntries(Object.keys(textos).map((texto) => [texto, centavosDe(texto)])),
    valorParaEditar: (valores: Json) => Object.fromEntries(Object.keys(valores).map((v) => [v, paraEditar(Number(v))])),
    saldoParaEditar: (valores: Json) => Object.fromEntries(Object.keys(valores).map((v) => [v, paraEditarSaldo(Number(v))])),
    transferencia: (perguntas: PerguntaDeTransferencia[]) => perguntas.map((p) => transferir(p, casa.contas, transferencia)),
    transferenciaDaRecorrencia: (perguntas: PerguntaDeTransferencia[]) =>
      perguntas.map((p) => transferir(p, casa.contas, transferenciaDaRecorrencia)),
    deEPara: (perguntas: { gravada: Partes }[]) => perguntas.map(({ gravada }) => ({ gravada, ...deEPara(daGravada(gravada)) })),
    validarLancamento: (perguntas: PerguntaDeValidacao[]) =>
      perguntas.map((p) => {
        const com = (trocas: Json) => lancamentoDe({ ...(caso.lancamento as Json), ...trocas });
        return validada(p, validarLancamento(com(p.com), casa, p.gravado ? com(p.gravado) : null, comHoje().hoje));
      }),
    validarCompra: (perguntas: PerguntaDeValidacao[]) =>
      perguntas.map((p) => {
        const com = (trocas: Json) => compraDe({ ...(caso.compra as Json), ...trocas });
        return validada(p, validarCompra(com(p.com), casa, p.gravado ? com(p.gravado) : null, comHoje().hoje));
      }),
    finalDaCompra: (perguntas: PerguntaDoFinal[]) => perguntas.map((p) => finalNoFormulario(casa, p)),
    realizar: (perguntas: { id: string }[]) =>
      perguntas.map(({ id }) => ({ id, grava: documentoDoLancamento(realizado(naLista(id), comHoje().faturas, comHoje().hoje)) })),
    confirmar: (perguntas: { id: string }[]) =>
      perguntas.map(({ id }) => {
        const l = naLista(id);
        const fatura = (noDia?.faturas ?? semProjecao).find((f) => f.id === id);
        return { id, grava: podeConfirmar(l, fatura, comHoje().hoje) ? documentoDoLancamento(confirmado(l)) : null };
      }),
    podeRealizar: (ids: Json) =>
      Object.fromEntries(
        Object.keys(ids).map((id) => [id, podeRealizar(naLista(id), comHoje().faturas.find((f) => f.id === id), comHoje().hoje)]),
      ),
    podeMudar: (ids: Json) =>
      Object.fromEntries(Object.keys(ids).map((id) => [id, podeMudar(naLista(id), semProjecao.find((f) => f.id === id))])),
    baixas: (ids: Json) => {
      const achadas = baixas(casa.lancamentos);
      return Object.fromEntries(Object.keys(ids).map((id) => [id, baixa(achadas.get(id), naLista(id))]));
    },
    previstasDosAvisos: (ids: Json) => {
      const achadas = previstasDosAvisos(casa.compras);
      expect(new Set([...achadas.values()].map((p) => p.id)).size, 'nenhuma prevista serve a duas').toBe(achadas.size);
      return Object.fromEntries(Object.keys(ids).map((id) => [id, confirmacao(achadas.get(id), casa.compras.find((c) => c.id === id)!)]));
    },
    fechamento: (perguntas: { mes: Mes }[]) =>
      perguntas.map(({ mes }) => {
        const f = fechamentoDoMes({ faturas: noDia?.faturas ?? semProjecao, movimento }, mes);
        conferirItens(casa, { faturas: noDia?.faturas ?? semProjecao, movimento }, mes);
        return { mes, ...(f !== null && { ...(f.calculado && { calculado: true }), ...lados(f) }) };
      }),
    itensDoFechamento: (perguntas: ({ mes: Mes } & Json)[]) =>
      perguntas.map(({ mes, ...linhas }) => {
        const itens = conferirItens(casa, { faturas: noDia?.faturas ?? semProjecao, movimento }, mes);
        const daLinha = (linha: string, colunas: Json) =>
          Object.keys(colunas).map((coluna) => [coluna, itens[coluna as ColunaDoFechamento][linha as LinhaDoFechamento].map(grupoDoFechamento)]);
        return { mes, ...Object.fromEntries(Object.entries(linhas).map(([linha, colunas]) => [linha, Object.fromEntries(daLinha(linha, colunas as Json))])) };
      }),
    relatorio: (perguntas: PerguntaDeRelatorio[]) => perguntas.map((p) => relatorio(casa, comHoje(), comHoje().hoje, p)),
    documento: (perguntas: { lancamento?: Json; compra?: Json }[]) =>
      perguntas.map(({ lancamento, compra }) =>
        compra === undefined
          ? { lancamento, campos: documentoDoLancamento(lancamentoDe({ ...(caso.lancamento as Json), ...lancamento })) }
          : { compra, campos: documentoDaCompra(compraDe({ ...(caso.compra as Json), ...compra })) },
      ),
    avisos: (perguntas: PerguntaDeAviso[]) => perguntas.map(aviso),
    receitasSemCategoria: () => receitasSemCategoria(casa.lancamentos, casa.contas).map((l) => l.id),
    statusPendentes: () => [...STATUS_PENDENTES],
    motivos: () => [...MOTIVOS],
    bancos: () => ({ ...BANCOS }),
    nomeDoLugar: (textos: Json) =>
      Object.fromEntries(Object.keys(textos).map((texto) => [texto, [lugarDe(texto), nomeDoLugar(texto)]])),
    nomeDado: (ids: Json) => {
      const nomes = nomesPorLugar(casa.nomesDosLugares);
      return Object.fromEntries(Object.keys(ids).map((id) => [id, nomeDado(nomes, itemPeloId(casa, id).valor)]));
    },
    darNome: (perguntas: { item: string; digitado: string }[]) =>
      perguntas.map(({ item, digitado }) => {
        const { valor } = itemPeloId(casa, item);
        if (nomeLongo(valor, digitado)) return { item, digitado, longo: true };
        return { item, digitado, grava: mudancaDeNome(nomesPorLugar(casa.nomesDosLugares), valor, digitado) };
      }),
    sugeridaPara: (perguntas: PerguntaDeSugestao[]) => perguntas.map((p) => sugeridaPara(casa, p)),
    sugeridas: (ids: Json) => Object.fromEntries(Object.keys(ids).map((id) => [id, sugeridaPeloId(casa, id)])),
    lugares: (textos: Json) => {
      const lugares = lugaresConhecidos(casa, comHoje().hoje, sugestaoDe(casa));
      return Object.fromEntries(Object.keys(textos).map((texto) => [texto, lugaresPara(lugares, texto).map(semNulos)]));
    },
    tocar: (perguntas: PerguntaDeToque[]) => perguntas.map(tocar),
    validarPessoa: validarNaCasa((com) => ({ parte: 'pessoas', valor: pessoaDe({ ...(caso.pessoa as Json), ...com }) })),
    validarConta: validarNaCasa((com) => ({ parte: 'contas', valor: contaDe({ ...(caso.conta as Json), ...com }) })),
    validarCartao: validarNaCasa((com) => ({ parte: 'cartoes', valor: cartaoDe({ ...(caso.cartao as Json), ...com }) })),
    validarCategoria: validarNaCasa((com) => ({ parte: 'categorias', valor: categoriaDe({ ...(caso.categoria as Json), ...com }) })),
    diasDaRecorrencia: (perguntas: { com: Json; dias: Record<Mes, Dia[]> }[]) =>
      perguntas.map(({ com, dias }) => ({
        com,
        dias: Object.fromEntries(Object.keys(dias).map((mes) => [mes, datasEm(daRecorrencia(com), mes)])),
      })),
    previstosDaRecorrencia: (perguntas: { com: Json; mes: Mes }[]) =>
      perguntas.map(({ com, mes }) => ({
        com,
        mes,
        previstos: Object.fromEntries(ocorrencias(daRecorrencia(com), mes).map((l) => [l.id, documentoDoLancamento(l)])),
      })),
    gerar: (perguntas: { com: Json }[]) =>
      perguntas.map(({ com }) => {
        const geracao = aGerar(daRecorrencia(com), casa.contas, comHoje().hoje);
        if (geracao === null) return { com };
        return { com, nascem: geracao.lancamentos.map((l) => [l.id, l.data]), geradoAte: geracao.geradoAte };
      }),
    salvarRecorrencia: (perguntas: { gravada?: Json; com: Json }[]) =>
      perguntas.map(({ gravada, com }) => {
        const antiga = gravada === undefined ? null : daRecorrencia(gravada);
        const s = aoSalvar(antiga, daRecorrencia(com), casa.lancamentos, comHoje().hoje);
        return {
          ...(gravada !== undefined && { gravada }),
          com,
          grava: documentoDaRecorrencia(s.recorrencia),
          trocam: Object.fromEntries(s.trocar.map((l) => [l.id, documentoDoLancamento(l)])),
          somem: s.apagar,
        };
      }),
    validarRecorrencia: (perguntas: PerguntaDeValidacao[]) =>
      perguntas.map((p) => validada(p, validarRecorrencia(daRecorrencia(p.com), casa, p.gravado ? daRecorrencia(p.gravado) : null))),
    finaisDigitados: (textos: Json) => Object.fromEntries(Object.keys(textos).map((texto) => [texto, finaisDigitados(texto)])),
    resumos: (ids: Json) =>
      Object.fromEntries(Object.keys(ids).map((id) => [id, resumoDaPessoa(casa.pessoas.find((p) => p.id === id)!, casa)])),
    nomesDasContas: () => {
      const nomes = nomesDasContas(casa.contas);
      return subcontasDepoisDaMae(casa.contas).map(({ id }) => [id, nomes.get(id)]);
    },
    categoriasNaOrdem: () => categoriasNaOrdem(casa.categorias).map((c) => c.id),
    bancosDoCadastro: () => BANCOS_DO_CADASTRO.map((banco) => [banco, NOME_DO_BANCO[banco]]),
    fechamEmDiaUtil: () => FECHAM_EM_DIA_UTIL,
  };
  soComOsCampos(esperado, Object.keys(partes));
  return Object.fromEntries(Object.entries(esperado).map(([parte, pedido]) => [parte, partes[parte](pedido as never)]));
}

/** O que o caso confere do relatório: de cada bloco, só o que ele pede, com a `ordem` das linhas no lugar delas. */
type PerguntaDeRelatorio = { mes: Mes; mesesDaMedia?: Mes[]; receitas?: Json; despesas?: Json; resultado?: Json; saldos?: Json[] };

/** Em todo caso com o fechamento, a soma do que se abre em cada valor do quadro tem de ser o valor. */
function conferirItens(casa: Casa, noDia: Pick<CasaNoDia, 'faturas' | 'movimento'>, mes: Mes): ItensDoFechamento {
  // O dia de hoje só muda a média, que não entra no quadro.
  const itens = itensDoFechamento(noDia, relatorioDoMes(casa, noDia.faturas, mes, `${mes}-01`));
  const f = fechamentoDoMes(noDia, mes);
  if (f === null) return itens;
  for (const coluna of COLUNAS) {
    const lado = f[coluna];
    const somas = Object.entries(itens[coluna]).map(([linha, grupos]) => [linha, somar(grupos.map((g) => g.valorCentavos))]);
    expect(Object.fromEntries(somas), `${mes}, ${coluna}: a soma dos itens é o valor do quadro`).toEqual({
      receitas: lado.receitasCentavos,
      despesas: 0 - lado.despesasCentavos,
      transferencias: lado.transferenciasCentavos,
      primeiraConferencia: lado.primeiraConferenciaCentavos,
      semLancamento: lado.semLancamentoCentavos,
      foraDoSaldo: lado.foraDoSaldoCentavos,
    });
    for (const g of Object.values(itens[coluna]).flat()) {
      expect(somar(g.itens.map((i) => i.valorCentavos)), 'a soma do grupo').toBe(g.valorCentavos);
      if (g.fatura && coluna === 'projetado') expect(g.valorCentavos, 'a fatura inteira').toBe(g.fatura.noFluxo.valorCentavos);
    }
  }
  return itens;
}

const grupoDoFechamento = ({ fatura, valorCentavos, itens }: GrupoDoFechamento) => ({
  ...(fatura !== null && { fatura: fatura.id }),
  valor: valorCentavos,
  itens: itens.map(({ data, valorCentavos: valor, item }) => {
    if (item === null) return [data, valor];
    if (item.tipo === 'compra') return [item.item.compra.id, valor];
    if (item.tipo === 'lancamento') return [item.lancamento.id, valor];
    return [fatura === null && item.tipo === 'fatura' ? item.fatura.id : item.tipo, valor];
  }),
});

const lados = ({ realizado, confirmado, projetado }: FechamentoDoMes) => ({
  realizado: fechamento(realizado),
  confirmado: fechamento(confirmado),
  projetado: fechamento(projetado),
});

const fechamento = (f: Fechamento) => Object.fromEntries(Object.entries(f).map(([campo, valor]) => [campo.replace('Centavos', ''), valor]));

/** Em todo caso, o resultado e a parte confirmada dele têm de bater com o fluxo de caixa, mês a mês, e os totais, com o fechamento. */
function relatorio(casa: Casa, noDia: CasaNoDia, hoje: Dia, pergunta: PerguntaDeRelatorio) {
  const r = relatorioDoMes(casa, noDia.faturas, pergunta.mes, hoje);
  expect(r.resultado.porMes, 'o resultado é o do fluxo de caixa').toEqual(r.meses.map((mes) => resultadoDoFluxo(noDia, mes).projetada));
  const doFluxo = resultadoDoFluxo(noDia, r.mes);
  expect(confirmadoDe(r.resultado), 'o resultado confirmado é o do fluxo').toBe(doFluxo.confirmada);
  const { receitas, despesas } = r;
  const f = fechamentoDoMes(noDia, r.mes);
  conferirItens(casa, noDia, r.mes);
  conferirSaldos(r);
  expect(f, 'a casa tem uma conferência do caixa todo antes de tudo').not.toBeNull();
  const totais = (lado?: Fechamento) => [lado?.receitasCentavos, lado?.despesasCentavos, lado?.semLancamentoCentavos, lado?.foraDoSaldoCentavos];
  expect(totais(f?.projetado), 'o fechamento tem os totais').toEqual([receitas.valorCentavos, despesas.valorCentavos, 0, 0]);
  expect(totais(f?.confirmado), 'o fechamento confirmado tem os totais confirmados').toEqual([
    confirmadoDe(receitas),
    confirmadoDe(despesas),
    0,
    0,
  ]);
  const [ganho, gasto] = totais(f?.realizado);
  expect(ganho! - gasto!, 'o fechamento realizado tem o realizado do fluxo').toBe(doFluxo.realizada);
  const tudo = { ...r, receitas: bloco(r.receitas), despesas: bloco(r.despesas), resultado: soma(r.resultado), saldos: r.saldos.map(saldoDaCategoria) };
  return Object.fromEntries(
    Object.entries(pergunta).map(([parte, pedido]) => {
      const obtido = tudo[parte as keyof PerguntaDeRelatorio] as Json;
      if (parte === 'mes' || parte === 'mesesDaMedia' || parte === 'saldos') return [parte, obtido];
      return [parte, Object.fromEntries(Object.keys(pedido).map((campo) => [campo, obtido[campo]]))];
    }),
  );
}

/**
 * Em todo caso, há um saldo para cada categoria com receita e despesa nos 12 meses, e só para elas. Ele é o das receitas
 * menos o das despesas, e as subcategorias e os itens dele somam o mesmo.
 */
function conferirSaldos({ receitas, despesas, saldos }: Relatorio): void {
  const em12 = ({ porMes }: Soma) => porMes.slice(0, 12);
  const comValor = (b: Bloco) => b.grupos.filter((g) => g.tipo === 'categoria' && em12(g).some((v) => v !== 0)).map((g) => g.id);
  const gastas = comValor(despesas);
  expect(saldos.map((s) => s.id).sort(), 'as categorias com os dois lados').toEqual(comValor(receitas).filter((id) => gastas.includes(id)).sort());
  const somaPorMes = (linhas: { porMes: number[] }[]) => Array.from({ length: 12 }, (_, i) => somar(linhas.map((l) => l.porMes[i])));
  for (const s of saldos) {
    const [entrou, saiu] = [receitas, despesas].map((b) => em12(b.grupos.find((g) => g.id === s.id)!));
    expect(s.porMes, 'as receitas menos as despesas').toEqual(entrou.map((valor, i) => valor - saiu[i]));
    expect(somaPorMes(s.partes), 'as subcategorias somam a categoria').toEqual(s.porMes);
    for (const parte of s.partes) expect(somar(parte.itens.map((i) => i.valorCentavos)), 'os itens da subcategoria').toBe(parte.valorCentavos);
  }
}

/** As entradas menos as saídas do fluxo de caixa do [mes], sem as transferências: com tudo, só com o confirmado e só com o que aconteceu. */
function resultadoDoFluxo({ faturas, movimento }: CasaNoDia, mes: Mes) {
  const linhas = fluxoDoMes(movimento, mes).linhas.filter((l) => l.lancamento !== null && l.lancamento.natureza !== 'transferencia');
  const certas = linhas.filter(({ lancamento: l }) => l !== null && !podeMudar(l, faturas.find((f) => f.id === l.id)));
  const feitas = linhas.filter(({ lancamento: l }) => l?.status === 'realizado');
  const [projetada, confirmada, realizada] = [linhas, certas, feitas].map((parte) => somar(parte.map((l) => l.valor)));
  return { projetada, confirmada, realizada };
}

const soma = (s: Soma) => ({ valor: s.valorCentavos, podeMudar: s.podeMudarCentavos, porMes: s.porMes, media: s.mediaCentavos });

const bloco = (b: Bloco) => ({
  ...soma(b),
  ordem: b.grupos.map((g) => g.id),
  grupos: b.grupos.map((g) => ({
    id: g.id,
    ...soma(g),
    partes: g.partes.map((p) => ({ categoria: p.categoria, ...soma(p), itens: p.itens.map(itemDoRelatorio) })),
  })),
});

const saldo12 = (s: Pick<SaldoDaCategoria, 'valorCentavos' | 'em12MesesCentavos' | 'porMes'>) => ({
  valor: s.valorCentavos,
  em12Meses: s.em12MesesCentavos,
  porMes: s.porMes,
});

const saldoDaCategoria = (s: SaldoDaCategoria) => ({
  id: s.id,
  ...saldo12(s),
  partes: s.partes.map((p) => ({
    categoria: p.categoria,
    ...saldo12(p),
    itens: p.itens.map(({ item, valorCentavos }) => ({ id: itemDoRelatorio(item).id, valor: valorCentavos, ...(ehCredito(item) && { credito: true }) })),
  })),
});

const ehCredito = (i: ItemDoRelatorio) => i.tipo === 'compra' && i.item.situacao === 'credito';

const itemDoRelatorio = (i: ItemDoRelatorio) => ({
  id: i.tipo === 'lancamento' ? i.lancamento.id : i.tipo === 'compra' ? i.item.compra.id : i.fatura.id,
  valor: i.valorCentavos,
  ...(i.previsto && { previsto: true }),
  ...(i.podeMudar && { podeMudar: true }),
  ...(ehCredito(i) && { credito: true }),
  ...(i.tipo === 'compra' && i.item.situacao === 'cobrado' && i.item.compra.parcelas > 1 && { parcela: i.item.parcela }),
  ...(i.tipo === 'fatura' && { compras: i.comprasCentavos }),
});

type Partes = [conta: string | null, contraConta: string, valorCentavos: number];
type PerguntaDeTransferencia = { de: string; para: string; valor: number; gravada?: Partes; grava: unknown };
type PerguntaDeValidacao = { com: Json; gravado?: Json; erro?: string };
type PerguntaDeAviso = { id: string; titulo?: string; texto: string; postedAt: string; hoje?: string };

type PerguntaDeSugestao = { descricao: string; natureza?: Lancamento['natureza'] };

/** Sem a [natureza], a pergunta é pela compra no cartão. */
function sugeridaPara(casa: Casa, { descricao, natureza }: PerguntaDeSugestao) {
  const novo = { descricao, categoria: null, recorrencia: null, status: 'realizado' } as const;
  const sugestao = sugestaoDe(casa);
  return natureza === undefined
    ? { descricao, categoria: sugerida(sugestao, { parte: 'compras', valor: novo }) }
    : { descricao, natureza, categoria: sugerida(sugestao, { parte: 'lancamentos', valor: { ...novo, natureza } }) };
}

const sugeridaPeloId = (casa: Casa, id: string) => sugerida(sugestaoDe(casa), itemPeloId(casa, id));

function itemPeloId(casa: Casa, id: string) {
  const lancamento = casa.lancamentos.find((l) => l.id === id);
  if (lancamento) return { parte: 'lancamentos', valor: lancamento } as const;
  const compra = casa.compras.find((c) => c.id === id);
  if (compra === undefined) throw new Error(`falta ${id} no caso`);
  return { parte: 'compras', valor: compra } as const;
}

type PerguntaDeToque = { campos: Json; contaInicial?: string; anterior?: Json; toques: Json[]; ficam: unknown };

const lugarDoCaso = (json: Json) =>
  lido<LugarConhecido>(json, ['nome'], { natureza: null, conta: null, para: null, cartao: null, final: null, categoria: null });

function tocar({ ficam: _, ...pergunta }: PerguntaDeToque) {
  let campos = lido<CamposDoLugar>(pergunta.campos, [], SEM_LUGAR);
  let anterior = pergunta.anterior === undefined ? SEM_LUGAR : camposDoLugar(lugarDoCaso(pergunta.anterior));
  for (const toque of pergunta.toques.map(lugarDoCaso)) {
    campos = comOLugar(campos, toque, anterior, pergunta.contaInicial ?? '');
    anterior = camposDoLugar(toque);
  }
  return { ...pergunta, ficam: Object.fromEntries(Object.entries(campos).filter(([, valor]) => valor !== '')) };
}

const semNulos = (json: Json) => Object.fromEntries(Object.entries(json).filter(([, valor]) => valor !== null));

const daGravada = ([conta, contraConta, valorCentavos]: Partes) => ({ conta, contraConta, valorCentavos });

/** A pergunta com o que a [regra], a do lançamento ou a da recorrência, grava. */
function transferir({ grava: _, ...p }: PerguntaDeTransferencia, contas: readonly Conta[], regra: typeof transferencia) {
  const g = regra(p.de, p.para, p.valor, contas, p.gravada === undefined ? null : daGravada(p.gravada));
  return { ...p, grava: [g.conta, g.contraConta, g.valorCentavos] };
}

const validada = ({ com, gravado }: PerguntaDeValidacao, erro: string | null) => ({
  com,
  ...(gravado !== undefined && { gravado }),
  ...(erro !== null && { erro }),
});

function aviso({ id, titulo, texto, postedAt, hoje }: PerguntaDeAviso) {
  const ms = Date.parse(postedAt);
  return {
    id,
    ...(titulo !== undefined && { titulo }),
    texto,
    postedAt,
    dia: diaDoAviso({ postedAt: ms }),
    ...(hoje !== undefined && { hoje, hojeNoFormulario: hojeNoFormulario({ postedAt: ms }, hoje) }),
    descricao: descricaoSugerida({ titulo: titulo ?? null, texto }),
    lancamento: idDoLancamento({ id }),
    expiraEm: new Date(expiraEm({ seconds: ms / 1000, nanoseconds: 0 }).seconds * 1000).toISOString().replace('.000Z', 'Z'),
  };
}

type PerguntaDoFinal = { cartao: string; atual?: string; escolhido?: string };

function finalNoFormulario({ cartoes }: Casa, { cartao: id, atual, escolhido }: PerguntaDoFinal) {
  const cartao = cartoes.find((c) => c.id === id)!;
  const [doCampo, daCompra] = [escolhido ?? '', atual ?? null];
  return {
    cartao: id,
    ...(atual !== undefined && { atual }),
    ...(escolhido !== undefined && { escolhido }),
    oferece: finaisParaEscolher(cartao, daCompra),
    grava: finalDaCompra(cartao, doCampo, daCompra),
    ...(faltaOFinal(cartao, doCampo, daCompra) && { falta: true }),
  };
}

/** Em todo caso, os grupos têm as compras da fatura, cada uma uma vez, e somam o que ela soma. */
function gruposDoFinal(f: Fatura) {
  const grupos = porFinal(f);
  expect(somar(grupos.map((g) => g.somaCentavos)), 'os finais somam a fatura').toBe(f.somaCentavos);
  const itens = grupos.flatMap((g) => g.itens);
  expect([itens.length, new Set(itens)], 'cada compra num final só').toEqual([f.itens.length, new Set(f.itens)]);
  return grupos.map(({ final, somaCentavos, itens }) => ({ final, soma: somaCentavos, itens: itens.map((i) => [i.compra.id, i.parcela]) }));
}

function fatura(f: Fatura) {
  const l = f.lancamento;
  gruposDoFinal(f);
  return {
    id: f.id,
    fecha: f.fechamento,
    vence: f.vencimento,
    itens: f.itens.map((i) => [i.compra.id, i.parcela, i.valorCentavos, i.situacao, i.data]),
    soma: f.somaCentavos,
    ...(f.previstas.length > 0 && { previstas: f.previstas.map((i) => [i.compra.id, i.parcela, i.valorCentavos]), noFluxo: f.noFluxo.valorCentavos }),
    ...(f.gravada !== null && { gravada: true }),
    lancamento: [l.data, l.descricao, l.valorCentavos, l.status, l.natureza, l.origem, l.conta, l.cartao],
  };
}

function projetada(f: Fatura, hoje: Dia) {
  return {
    id: f.id,
    soma: f.somaCentavos,
    ...(f.previstas.length > 0 && { previstas: f.previstasCentavos }),
    noFluxo: f.noFluxo.valorCentavos,
    aberta: aberta(f, hoje),
    ...(f.projecao !== null && { porDia: f.projecao.porDiaCentavos, dias: f.projecao.dias }),
    ...(f.projecao?.cicloInteiro && { cicloInteiro: true }),
    ...(f.projecao?.noLimite && { noLimite: true }),
  };
}

function daMedia({ id, projecao }: Fatura) {
  if (projecao === null) return [];
  const { compras, gastoCentavos, desde, dias } = projecao.media;
  return [{ id, estimativa: projecao.aEntrarCentavos, gasto: gastoCentavos, desde, dias, compras: compras.map((c) => c.id) }];
}

const baixa = (previsto: Lancamento | undefined, doBanco: Lancamento) =>
  previsto === undefined ? null : { previsto: previsto.id, grava: documentoDoLancamento(comBaixa(previsto, doBanco)) };

const confirmacao = (prevista: Compra | undefined, doBanco: Compra) =>
  prevista === undefined ? null : { prevista: prevista.id, grava: documentoDaCompra(comPrevista(doBanco, prevista)) };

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
  // Em todo caso, o saldo no fim do mês, que o topo mostra, é o da última linha.
  const temPrevisto = f.linhas.at(-1)?.temPrevisto ?? f.anteriorTemPrevisto;
  const noFim = f.saldoFinal === null ? null : { data: fimDoMes(mes), saldoCentavos: f.saldoFinal, temPrevisto };
  expect(saldoNoFim(movimento, mes, conta)).toEqual(noFim);
  const projetada = f.linhas.find((l) => l.temPrevisto);
  const projecaoDesde = f.anteriorTemPrevisto ? 'anterior' : projetada && deQue(projetada);
  return {
    mes: f.mes,
    ...(f.conta !== null && { conta: f.conta }),
    ...(inicio !== null && { desde: inicio }),
    ...(f.saldoAnterior !== null && { anterior: f.saldoAnterior }),
    ...(f.calculado && { calculado: true }),
    linhas: f.linhas.map((l) => [deQue(l), l.valor, l.saldo, l.coluna]),
    ...(f.saldoFinal !== null && { final: f.saldoFinal }),
    ...(projecaoDesde !== undefined && { projecaoDesde }),
  };
}

const deQue = (linha: LinhaDoFluxo) => (linha.lancamento === null ? linha.data : linha.lancamento.id);

function menor(m: MenorSaldo | null, hoje: Dia, conferencia: Conferencia) {
  if (m === null) return null;
  const aviso = avisoNoVermelho(m, hoje, conferencia.total);
  const fora = foraDoChequeEspecial(m, hoje, conferencia.total, chequeEspecialDe(conferencia));
  return {
    ate: m.ate,
    menor: [m.menor.data, m.menor.saldoCentavos],
    ...(m.primeiroNegativo !== null && { negativoEm: m.primeiroNegativo }),
    ...(aviso !== null && { aviso }),
    ...(fora !== null && { foraDoChequeEspecial: fora }),
  };
}

const saldos = (c: Pick<Conferencia, 'contas'>) => c.contas.map((conta) => [conta.conta.id, conta.esperadoNoBanco, conta.conferidaEm]);

/** O patrimônio. O total é sempre a soma das linhas. */
function patrimonio(p: Patrimonio) {
  const somaDe = (contas: ContaNaConferencia[]) => (somaDosSaldos(contas) ?? 0) + p.semConta;
  expect(somaDe(p.contas), 'o total é a soma das linhas').toBe(p.total ?? 0);
  expect(somaDe(p.contas.filter((c) => c.conta.fluxoDeCaixa)), 'o do fluxo também').toBe(p.noFluxo ?? 0);
  const doTipo = (tipo: Conta['tipo']) => {
    const contas = p.contas.filter((c) => c.conta.tipo === tipo);
    const soma = somaDosSaldos(contas);
    return contas.length > 0 && { [tipo]: { ...(soma !== null && { soma }), contas: saldos({ contas }) } };
  };
  return {
    ...(p.total !== null && { total: p.total }),
    ...(p.noFluxo !== null && { noFluxo: p.noFluxo }),
    ...(p.foraDoFluxo !== null && { foraDoFluxo: p.foraDoFluxo }),
    ...(p.semConta !== 0 && { semConta: p.semConta }),
    ...(p.semConferencia > 0 && { semConferencia: p.semConferencia }),
    ...doTipo('caixa'),
    ...doTipo('investimento'),
  };
}

function conferencia(c: Conferencia) {
  return {
    contas: saldos(c),
    ...(c.total !== null && { total: c.total }),
    ...(c.conferidaEm !== null && { conferidaEm: c.conferidaEm }),
    ...(c.emDiasDiferentes && { emDiasDiferentes: true }),
    ...(c.contasSemConferencia > 0 && { semConferencia: c.contasSemConferencia }),
  };
}

type PerguntaDaConferencia = { conta?: string; saldos: Record<string, number> };

/** Sem a [conta], a conferência é a de todas, que só grava com o saldo de cada uma. */
function conferir(c: Conferencia, { conta, saldos: digitados }: PerguntaDaConferencia) {
  const saldos = new Map(Object.entries(digitados));
  const daConta = (id: string) => {
    const achada = c.contas.find((outra) => outra.conta.id === id);
    if (achada === undefined) throw new Error(`falta ${id} na conferência`);
    return achada;
  };
  const doTotal = conta === undefined ? diferencaTotal(c, saldos) : null;
  const novas = conta === undefined ? novasAncoras(c, saldos) : [novaAncora(c, daConta(conta), digitados[conta])];
  return {
    ...(conta !== undefined && { conta }),
    saldos: digitados,
    diferencas: Object.fromEntries([...saldos].map(([id, saldo]) => [id, diferenca(daConta(id), saldo)])),
    ...(doTotal !== null && { diferencaTotal: doTotal }),
    ...(novas !== null && { grava: novas.map((a) => [a.conta, a.data, a.valorCentavos]) }),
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
    soComOsCampos(caso, [...DA_CASA, ...DAS_PERGUNTAS, 'nome', 'esperado']);
    const esperado = caso.esperado as Json;
    expect(Object.keys(esperado)).not.toHaveLength(0);
    expect(resultado(caso, esperado)).toStrictEqual(esperado);
  });
});
