import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Gravacao, Item, Resultado } from '../../casa/gravacao.ts';
import { useHoje } from '../../casa/useHoje.ts';
import { baixas as baixasDe } from '../../regras/baixa.ts';
import { casaNoDia } from '../../regras/casaNoDia.ts';
import { previstasDosAvisos } from '../../regras/compraPrevista.ts';
import { conferenciaDe } from '../../regras/conferencia.ts';
import { type Dia, hojeNoAparelho, mesDe } from '../../regras/dias.ts';
import { porPagar, usoDoLimite, vizinhas } from '../../regras/faturas.ts';
import { fluxoDoMes, saldoNoFim } from '../../regras/fluxoDoMes.ts';
import { lugaresConhecidos } from '../../regras/lugaresConhecidos.ts';
import type { Casa, Categoria, Compra, Conta, Lancamento } from '../../regras/modelos.ts';
import { descricaoSugerida, diaNoFormulario, idDoLancamento, type Pendente } from '../../regras/pendente.ts';
import { confirmado } from '../../regras/previsto.ts';
import { realizado } from '../../regras/realizar.ts';
import { receitasSemCategoria } from '../../regras/receitasSemCategoria.ts';
import { sugestaoDe } from '../../regras/sugestaoDeCategoria.ts';
import { validarLancamento } from '../../regras/validacao.ts';
import { Formulario as FormularioDoCadastro } from '../cadastros/Formulario.tsx';
import { type Avisos, BarraDeAviso } from '../comum/BarraDeAviso.tsx';
import { type Acao, type Alvo, textoDaFalha, textoDasNaoAceitas, textoDoErro } from '../comum/mensagens.ts';
import { nomesDe } from '../comum/opcoes.ts';
import { SeletorDeMes } from '../comum/SeletorDeMes.tsx';
import { usePaineis } from '../comum/usePaineis.ts';
import { type Campos, camposNovos } from '../lancamento/formulario.ts';
import { Formulario } from '../lancamento/Formulario.tsx';
import { AvisoDoMenorSaldo } from './AvisoDoMenorSaldo.tsx';
import { Contas } from './Contas.tsx';
import { ListaDoMes } from './ListaDoMes.tsx';
import { PainelDaCaixa } from './PainelDaCaixa.tsx';
import { PainelDaConferencia } from './PainelDaConferencia.tsx';
import { PainelDaFatura } from './PainelDaFatura.tsx';
import { PainelDaMedia } from './PainelDaMedia.tsx';
import { receitasNaTela, type SugestaoNaTela, sugestoesDaFatura, sugestoesDoMes } from './sugestoes.ts';
import { FaixaDeSugestoes, PainelDasSugestoes } from './Sugestoes.tsx';
import { type LinhaNaTela, linhaNaTela, textoDaCaixa } from './textos.ts';
import type { Vista } from './useVista.ts';

const DO_AVISO: Alvo = { parte: 'aviso' };
const DA_BAIXA: Alvo = { parte: 'baixa' };
const DO_PREVISTO: Alvo = { parte: 'previsto' };
const DA_PREVISTA: Alvo = { parte: 'compraPrevista' };

/**
 * A fatura do id, a média de onde a estimativa dela vem, as categorias sugeridas da fatura ou do mês, a caixa de entrada, a conferência de uma conta ou de
 * todas, ou o formulário de um lançamento ou de uma compra, novo ou como estava ao abrir. O `aviso` é o do banco que
 * o novo resolve. Por cima do formulário, o cadastro da categoria nova, que ele recebe pelo `aoSalva`.
 */
type PainelAberto =
  | { tipo: 'fatura'; id: string }
  | { tipo: 'media'; fatura: string }
  | { tipo: 'sugestoes'; fatura: string | null }
  | { tipo: 'caixa' }
  | { tipo: 'conferencia'; conta: Conta | null }
  | { tipo: 'formulario'; id: string; abertoCom: Item | Campos; aviso?: Pendente }
  | { tipo: 'categoria'; id: string; aoSalva: (nova: Categoria) => void };

type Props = { casa: Casa; pendentes: readonly Pendente[]; gravacao: Gravacao; avisos: Avisos; vista: Vista };

/** O fluxo de caixa de um mês, no total ou numa conta, com o saldo de hoje no banco e os avisos no topo. */
export function FluxoDeCaixa({ casa, pendentes, gravacao, avisos, vista }: Props) {
  const hoje = useHoje();
  const { mes, mudarMes, escolhida, escolher } = vista;
  const { pilha, abrir, trocar, fechar } = usePaineis<PainelAberto>();
  // O que tem um pedido a caminho do servidor, fora dos formulários: o ✓, o valor confirmado, a baixa, a categoria aceita e os botões da caixa de entrada.
  const [gravando, setGravando] = useState<ReadonlySet<string>>(new Set());

  const { faturas, movimento, conferencia, menor } = useMemo(() => casaNoDia(casa, hoje), [casa, hoje]);
  // A conta que saiu do fluxo de caixa ou foi arquivada volta ao total.
  const conta = conferencia.contas.some((c) => c.conta.id === escolhida) ? escolhida : null;
  const fluxo = useMemo(() => fluxoDoMes(movimento, mes, conta), [movimento, mes, conta]);
  const noFim = useCallback((id: string | null) => saldoNoFim(movimento, mes, id), [movimento, mes]);
  const nomes = useMemo(() => nomesDe(casa), [casa]);
  const linhas = useMemo(() => {
    const porId = new Map(faturas.map((f) => [f.id, f]));
    return fluxo.linhas.map((linha) => (linha.lancamento === null ? linha : linhaNaTela(linha, porId, nomes, hoje)));
  }, [fluxo, faturas, nomes, hoje]);
  const sugestao = useMemo(() => sugestaoDe(casa), [casa]);
  const lugares = useMemo(() => lugaresConhecidos(casa, hoje, sugestao), [casa, hoje, sugestao]);
  const sugestoes = useMemo(() => sugestoesDoMes(fluxo, sugestao, nomes), [fluxo, sugestao, nomes]);

  const semCategoria = useMemo(() => receitasNaTela(receitasSemCategoria(casa.lancamentos, casa.contas), sugestao, nomes), [casa, sugestao, nomes]);
  const naCaixa = textoDaCaixa(pendentes.length, semCategoria.length);

  const baixas = useMemo(() => baixasDe(casa.lancamentos), [casa]);
  const previstas = useMemo(() => previstasDosAvisos(casa.compras), [casa]);

  // A fatura que some com a tela aberta, como a da última compra apagada, fecha o painel e o que há por cima. A média
  // também, quando a última compra sai dela. O formulário por cima deles fecha antes, para o digitado não se perder.
  const noFormulario = pilha.findLastIndex((p) => p.tipo === 'formulario' || p.tipo === 'categoria');
  const semFatura = pilha.findIndex((p, i) => {
    if (i < noFormulario) return false;
    if (p.tipo === 'media') return !faturas.some((f) => f.id === p.fatura && f.projecao !== null);
    return p.tipo === 'fatura' && !faturas.some((f) => f.id === p.id);
  });
  useEffect(() => {
    if (semFatura >= 0) fechar(semFatura);
  }, [semFatura, fechar]);

  const abrirCompra = (valor: Compra) => abrir({ tipo: 'formulario', id: valor.id, abertoCom: { parte: 'compras', valor } });

  const abrirLancamento = (valor: Lancamento) =>
    abrir({ tipo: 'formulario', id: valor.id, abertoCom: { parte: 'lancamentos', valor } });

  const abrirLinha = ({ id, ehFatura }: LinhaNaTela) => {
    if (ehFatura) return abrir({ tipo: 'fatura', id });
    const valor = casa.lancamentos.find((l) => l.id === id);
    if (valor) abrirLancamento(valor);
  };

  const abrirConferencia = () =>
    abrir({ tipo: 'conferencia', conta: conferencia.contas.find((c) => c.conta.id === conta)?.conta ?? null });

  const adicionar = () => {
    const abertoCom = camposNovos({ data: hoje, conta: conta ?? '' });
    abrir({ tipo: 'formulario', id: gravacao.novoId(), abertoCom });
  };

  /** Faz o que [fazer] manda. Até o servidor responder, os botões do [id] ficam travados. */
  const ocupar = async (id: string, fazer: () => Promise<Resultado>) => {
    setGravando((ids) => new Set([...ids, id]));
    const resultado = await fazer();
    setGravando((ids) => new Set([...ids].filter((outro) => outro !== id)));
    return resultado;
  };

  /** Pede ao servidor o que [fazer] manda. Enquanto ele não responde, outro pedido do mesmo [id] não sai. */
  const pedir = async (id: string, acao: Acao, alvo: Alvo, fazer: () => Promise<Resultado>, aoFeito?: () => void) => {
    if (gravando.has(id)) return;
    const resultado = await ocupar(id, fazer);
    if (resultado === 'feito') aoFeito?.();
    else avisos.avisar(textoDaFalha(acao, resultado, alvo));
  };

  /** Faz com o previsto da linha [id] o que [mudar] diz, sem abrir o formulário, e manda gravar se ele pode ser salvo. */
  const marcar = (id: string, mudar: (l: Lancamento, agora: Dia) => Lancamento, gravar: (mudado: Lancamento, previsto: Lancamento) => void) => {
    const previsto = movimento.lancamentos.find((l) => l.id === id);
    if (previsto === undefined) return;
    const agora = hojeNoAparelho();
    const mudado = mudar(previsto, agora);
    const erro = validarLancamento(mudado, casa, casa.lancamentos.find((l) => l.id === id) ?? null, agora);
    if (erro !== null) return avisos.avisar(textoDoErro(erro, mudado.natureza));
    gravar(mudado, previsto);
  };

  const realizar = (id: string) =>
    marcar(
      id,
      (previsto, agora) => realizado(previsto, faturas, agora),
      (valor) => {
        const item: Item = { parte: 'lancamentos', valor };
        // A fatura que ainda é a soma das compras não tem documento.
        pedir(id, 'salvar', item, () => gravacao.salvar(item, valor.cartao !== null));
      },
    );

  const confirmar = (id: string) =>
    marcar(id, confirmado, (_, previsto) => pedir(id, 'salvar', DO_PREVISTO, () => gravacao.confirmar(previsto)));

  /** Dá baixa no previsto do lançamento [id], que veio do aviso do banco. */
  const darBaixa = (id: string) => {
    const doBanco = casa.lancamentos.find((l) => l.id === id);
    const previsto = baixas.get(id);
    if (doBanco === undefined || previsto === undefined) return;
    const desfazer = () => gravacao.desfazerBaixa(previsto, doBanco);
    pedir(id, 'salvar', DA_BAIXA, () => gravacao.darBaixa(previsto, doBanco), () =>
      avisos.informar(`Baixa dada em ${previsto.descricao}.`, { alvo: DA_BAIXA, desfazer }),
    );
  };

  /** Confirma a prevista com a compra [doBanco], que veio do aviso. */
  const confirmarPrevista = (doBanco: Compra) => {
    const prevista = previstas.get(doBanco.id);
    if (prevista === undefined) return;
    const desfazer = () => gravacao.desfazerPrevista(prevista, doBanco);
    pedir(doBanco.id, 'salvar', DA_PREVISTA, () => gravacao.confirmarPrevista(prevista, doBanco), () =>
      avisos.informar(`${prevista.descricao}: compra prevista confirmada.`, { alvo: DA_PREVISTA, desfazer }),
    );
  };

  /** Grava as categorias aceitas, cada uma por si: a que falha não segura as outras. */
  const aceitar = async (aceitas: readonly SugestaoNaTela[]) => {
    const livres = aceitas.filter(({ item }) => !gravando.has(item.valor.id));
    if (livres.length === 0) return;
    const resultados = await Promise.all(
      livres.map(({ item, categoria }) => ocupar(item.valor.id, () => gravacao.categorizar(item, categoria))),
    );
    const falha = textoDasNaoAceitas(resultados, livres[0].item);
    if (falha !== null) avisos.avisar(falha);
  };

  const lancarAviso = (aviso: Pendente) => {
    const abertoCom = camposNovos({ data: diaNoFormulario(aviso, hoje), descricao: descricaoSugerida(aviso) });
    abrir({ tipo: 'formulario', id: idDoLancamento(aviso), abertoCom, aviso });
  };

  const descartarAviso = (aviso: Pendente) => {
    const { id } = aviso;
    const desfazer = () => gravacao.devolverAviso(aviso);
    pedir(id, 'descartar', DO_AVISO, () => gravacao.descartarAviso(id), () =>
      avisos.informar('Aviso descartado.', { alvo: DO_AVISO, desfazer, desfeito: 'O aviso voltou para a caixa.' }),
    );
  };

  const lerAvisoDeNovo = ({ id }: Pendente) =>
    pedir(id, 'lerDeNovo', DO_AVISO, () => gravacao.lerAvisoDeNovo(id), () =>
      avisos.informar('O aviso foi para leitura. Se ainda faltar algo, ele volta para a caixa.'),
    );

  const abrirNoDia = (dia: Dia) => {
    escolher(null);
    mudarMes(mesDe(dia));
  };

  return (
    <section className="tela fluxo" aria-label="Fluxo de caixa">
      <Contas
        conferencia={conferencia}
        hoje={hoje}
        mes={mes}
        noFim={noFim}
        faturas={porPagar(faturas, casa.contas, hoje)}
        nomes={nomes}
        escolhida={conta}
        aoEscolher={escolher}
        aoAbrirFatura={(id) => abrir({ tipo: 'fatura', id })}
        aoConferir={abrirConferencia}
      />
      {naCaixa !== null && (
        <button type="button" className="aviso daCaixa" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'caixa' })}>
          <span>{naCaixa}</span>
          <span aria-hidden="true">›</span>
        </button>
      )}
      {menor && <AvisoDoMenorSaldo menor={menor} conferencia={conferencia} hoje={hoje} aoAbrir={abrirNoDia} />}
      <SeletorDeMes mes={mes} aoMudar={mudarMes}>
        <button type="button" className="adicionar" onClick={adicionar}>
          Adicionar
        </button>
      </SeletorDeMes>
      <FaixaDeSugestoes sugestoes={sugestoes} gravando={gravando} aoVer={() => abrir({ tipo: 'sugestoes', fatura: null })} />
      <ListaDoMes
        fluxo={fluxo}
        hoje={hoje}
        linhas={linhas}
        sugestoes={sugestoes}
        baixas={baixas}
        gravando={gravando}
        aoAbrir={abrirLinha}
        aoRealizar={realizar}
        aoConfirmar={confirmar}
        aoAceitar={(aceita) => aceitar([aceita])}
        aoDarBaixa={darBaixa}
      />
      {pilha.map((painel, i) => {
        const comuns = { casa, nomes, hoje, gravacao, avisar: avisos.avisar, aoFechar: () => fechar(i) };
        if (painel.tipo === 'formulario') {
          const { id, abertoCom, aviso } = painel;
          return (
            <Formulario
              key={id}
              {...comuns}
              id={id}
              abertoCom={abertoCom}
              sugestao={sugestao}
              lugares={lugares}
              aviso={aviso}
              avisoNaCaixa={pendentes.some((p) => p.id === aviso?.id)}
              informar={avisos.informar}
              aoCadastrarCategoria={(aoSalva) => abrir({ tipo: 'categoria', id: gravacao.novoId(), aoSalva })}
              aoApagar={(item) => avisos.apagou(item, item.parte === 'compras' ? 'Compra apagada.' : 'Lançamento apagado.')}
            />
          );
        }
        if (painel.tipo === 'categoria') {
          return (
            <FormularioDoCadastro
              key={painel.id}
              {...comuns}
              parte="categorias"
              id={painel.id}
              aoAbrir={null}
              aoSalvo={({ parte, valor }) => parte === 'categorias' && painel.aoSalva(valor)}
            />
          );
        }
        if (painel.tipo === 'caixa') {
          return (
            <PainelDaCaixa
              key="caixa"
              pendentes={pendentes}
              receitas={semCategoria}
              gravando={gravando}
              aoLancar={lancarAviso}
              aoDescartar={descartarAviso}
              aoLerDeNovo={lerAvisoDeNovo}
              aoAceitar={(aceita) => aceitar([aceita])}
              aoAbrirReceita={abrirLancamento}
              aoFechar={comuns.aoFechar}
            >
              <BarraDeAviso avisos={avisos} />
            </PainelDaCaixa>
          );
        }
        if (painel.tipo === 'conferencia') {
          return (
            <PainelDaConferencia
              key="conferencia"
              {...comuns}
              conta={painel.conta}
              conferencia={conferencia}
              conferirEm={(dia) => conferenciaDe(movimento, dia)}
              aoAbrir={abrirLancamento}
            >
              <BarraDeAviso avisos={avisos} />
            </PainelDaConferencia>
          );
        }
        if (painel.tipo === 'sugestoes') {
          const daFatura = faturas.find((f) => f.id === painel.fatura);
          return (
            <PainelDasSugestoes
              key="sugestoes"
              sugestoes={daFatura ? sugestoesDaFatura(daFatura, sugestao, nomes) : sugestoes}
              gravando={gravando}
              aoAceitar={aceitar}
              aoFechar={comuns.aoFechar}
            >
              <BarraDeAviso avisos={avisos} />
            </PainelDasSugestoes>
          );
        }
        if (painel.tipo === 'media') {
          const projecao = faturas.find((f) => f.id === painel.fatura)?.projecao;
          return (
            projecao && (
              <PainelDaMedia key="media" projecao={projecao} nomes={nomes} aoAbrirCompra={abrirCompra} aoFechar={comuns.aoFechar}>
                <BarraDeAviso avisos={avisos} />
              </PainelDaMedia>
            )
          );
        }
        const fatura = faturas.find((f) => f.id === painel.id);
        return (
          fatura && (
            <PainelDaFatura
              // A mesma para todas: a seta troca a fatura no painel aberto, sem o fechar.
              key="fatura"
              {...comuns}
              fatura={fatura}
              vizinhas={vizinhas(faturas, fatura)}
              uso={usoDoLimite(fatura.cartao, faturas, hoje)}
              aoTrocar={({ id }) => trocar(i, { tipo: 'fatura', id })}
              sugestao={sugestao}
              previstas={previstas}
              gravando={gravando}
              aoAceitar={aceitar}
              aoVerSugestoes={() => abrir({ tipo: 'sugestoes', fatura: fatura.id })}
              aoVerMedia={() => abrir({ tipo: 'media', fatura: fatura.id })}
              aoAbrirCompra={abrirCompra}
              aoConfirmarPrevista={confirmarPrevista}
              aoVoltar={(gravada) => avisos.apagou(gravada, 'A fatura voltou à soma das compras.')}
            >
              <BarraDeAviso avisos={avisos} />
            </PainelDaFatura>
          )
        );
      })}
      {pilha.every((p) => p.tipo === 'formulario' || p.tipo === 'categoria') && <BarraDeAviso avisos={avisos} />}
    </section>
  );
}
