import type { Firestore } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { type Gravacao, gravacaoDaCasa, type Item, type Resultado } from '../../casa/gravacao.ts';
import { useCasa } from '../../casa/useCasa.ts';
import { useHoje } from '../../casa/useHoje.ts';
import { casaNoDia } from '../../regras/casaNoDia.ts';
import { type Dia, hojeNoAparelho, maisMeses, mesDe } from '../../regras/dias.ts';
import { fluxoDoMes } from '../../regras/fluxoDoMes.ts';
import { lugaresConhecidos } from '../../regras/lugaresConhecidos.ts';
import type { Casa, Conta, Lancamento } from '../../regras/modelos.ts';
import { descricaoSugerida, diaDoAviso, idDoLancamento, type Pendente } from '../../regras/pendente.ts';
import { realizado } from '../../regras/realizar.ts';
import { sugestaoDe } from '../../regras/sugestaoDeCategoria.ts';
import { validarLancamento } from '../../regras/validacao.ts';
import { BarraDeAviso, useAvisos } from '../comum/BarraDeAviso.tsx';
import { type Acao, type Alvo, textoDaFalha, textoDasNaoAceitas, textoDoErro } from '../comum/mensagens.ts';
import { usePaineis } from '../comum/usePaineis.ts';
import { mesPorExtenso } from '../formatos.ts';
import { AvisosDeSaldo } from './AvisosDeSaldo.tsx';
import { Contas } from './Contas.tsx';
import { type Campos, camposNovos, diaDoNovo } from './formulario.ts';
import { Formulario } from './Formulario.tsx';
import { ListaDoMes } from './ListaDoMes.tsx';
import { PainelDaCaixa } from './PainelDaCaixa.tsx';
import { PainelDaConferencia } from './PainelDaConferencia.tsx';
import { PainelDaFatura } from './PainelDaFatura.tsx';
import { type SugestaoNaTela, sugestoesPara } from './sugestoes.ts';
import { FaixaDeSugestoes } from './Sugestoes.tsx';
import { type LinhaNaTela, linhaNaTela, nomesDe, textoDosPendentes } from './textos.ts';

const DO_AVISO: Alvo = { parte: 'aviso' };

type Props = { db: Firestore; hid: string; aoFalhar: (erro: unknown) => void };

/** O fluxo de caixa da casa, ao vivo. */
export function FluxoDeCaixa({ db, hid, aoFalhar }: Props) {
  const lida = useCasa(db, hid, aoFalhar);
  const gravacao = useMemo(() => gravacaoDaCasa(db, hid), [db, hid]);
  if (lida === null) return <p role="status">Carregando…</p>;
  return (
    <>
      <p role="status" className="semConexao">
        {!lida.aoVivo && 'Sem conexão. Estes números são de antes de ela cair.'}
      </p>
      <FluxoDaCasa casa={lida.casa} pendentes={lida.pendentes} gravacao={gravacao} />
    </>
  );
}

/**
 * A fatura do id, a caixa de entrada, a conferência de uma conta ou de todas, ou o formulário de um lançamento ou
 * de uma compra, novo ou como estava ao abrir. O `aviso` é o do banco que o novo resolve.
 */
type PainelAberto =
  | { tipo: 'fatura'; id: string }
  | { tipo: 'caixa' }
  | { tipo: 'conferencia'; conta: Conta | null }
  | { tipo: 'formulario'; id: string; abertoCom: Item | Campos; aviso?: Pendente };

type PropsDaCasa = { casa: Casa; pendentes: readonly Pendente[]; gravacao: Gravacao };

/**
 * O fluxo de caixa de um mês, no total ou numa conta, com o saldo de hoje no banco e os avisos no topo. Começa
 * no mês de hoje e no total. O mês e a conta ficam só na memória: no endereço, eles iriam para o histórico do
 * navegador.
 */
function FluxoDaCasa({ casa, pendentes, gravacao }: PropsDaCasa) {
  const hoje = useHoje();
  const [mes, setMes] = useState(() => mesDe(hoje));
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const { pilha, abrir, fechar } = usePaineis<PainelAberto>();
  const avisos = useAvisos(gravacao);
  // O que tem um pedido a caminho do servidor, fora dos formulários: o ✓, a categoria aceita e os botões da caixa de entrada.
  const [gravando, setGravando] = useState<ReadonlySet<string>>(new Set());

  const { faturas, movimento, conferencia, menores } = useMemo(() => casaNoDia(casa, hoje), [casa, hoje]);
  // A conta que saiu do fluxo de caixa ou foi arquivada volta ao total.
  const conta = conferencia.contas.some((c) => c.conta.id === escolhida) ? escolhida : null;
  const fluxo = useMemo(() => fluxoDoMes(movimento, mes, conta), [movimento, mes, conta]);
  const nomes = useMemo(() => nomesDe(casa), [casa]);
  const linhas = useMemo(() => {
    const porId = new Map(faturas.map((f) => [f.id, f]));
    return fluxo.linhas.map((linha) => linhaNaTela(linha, porId, nomes, hoje));
  }, [fluxo, faturas, nomes, hoje]);
  const sugestao = useMemo(() => sugestaoDe(casa), [casa]);
  const lugares = useMemo(() => lugaresConhecidos(casa, hoje, sugestao), [casa, hoje, sugestao]);
  const sugestoes = useMemo(() => {
    const itens = fluxo.linhas.map((linha): Item => ({ parte: 'lancamentos', valor: linha.lancamento }));
    return sugestoesPara(itens, sugestao, nomes);
  }, [fluxo, sugestao, nomes]);

  // A fatura que some com a tela aberta, como a da última compra apagada, fecha o painel e o que há por cima.
  const semFatura = pilha.findIndex((p) => p.tipo === 'fatura' && !faturas.some((f) => f.id === p.id));
  useEffect(() => {
    if (semFatura >= 0) fechar(semFatura);
  }, [semFatura, fechar]);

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
    const abertoCom = camposNovos({ data: diaDoNovo(mes, hoje), conta: conta ?? '' });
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

  const realizar = (id: string) => {
    const previsto = movimento.lancamentos.find((l) => l.id === id);
    if (previsto === undefined) return;
    const agora = hojeNoAparelho();
    const valor = realizado(previsto, faturas, agora);
    const erro = validarLancamento(valor, casa, casa.lancamentos.find((l) => l.id === id) ?? null, agora);
    if (erro !== null) return avisos.avisar(textoDoErro(erro, valor.natureza));
    const item: Item = { parte: 'lancamentos', valor };
    // A fatura que ainda é a soma das compras não tem documento.
    pedir(id, 'salvar', item, () => gravacao.salvar(item, valor.cartao !== null));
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
    const abertoCom = camposNovos({ data: diaDoAviso(aviso), descricao: descricaoSugerida(aviso) });
    abrir({ tipo: 'formulario', id: idDoLancamento(aviso), abertoCom, aviso });
  };

  const descartarAviso = ({ id }: Pendente) => {
    const desfazer = () => gravacao.devolverAviso(id);
    pedir(id, 'descartar', DO_AVISO, () => gravacao.descartarAviso(id), () =>
      avisos.informar('Aviso descartado.', { alvo: DO_AVISO, desfazer, desfeito: 'O aviso volta para a caixa em instantes.' }),
    );
  };

  const lerAvisoDeNovo = ({ id }: Pendente) =>
    pedir(id, 'lerDeNovo', DO_AVISO, () => gravacao.lerAvisoDeNovo(id), () =>
      avisos.informar('O aviso foi para leitura. Se ainda faltar algo, ele volta para a caixa.'),
    );

  const abrirNoDia = (id: string | null, dia: Dia) => {
    setEscolhida(id);
    setMes(mesDe(dia));
  };

  return (
    <section className="fluxo" aria-label="Fluxo de caixa">
      <Contas conferencia={conferencia} escolhida={conta} aoEscolher={setEscolhida} aoConferir={abrirConferencia} />
      {pendentes.length > 0 && (
        <button type="button" className="aviso daCaixa" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'caixa' })}>
          <span>{textoDosPendentes(pendentes.length)}</span>
          <span aria-hidden="true">›</span>
        </button>
      )}
      <AvisosDeSaldo menores={menores} conferencia={conferencia} escolhida={conta} hoje={hoje} aoAbrir={abrirNoDia} />
      <div className="mes">
        <button type="button" className="seta" aria-label="Mês anterior" onClick={() => setMes(maisMeses(mes, -1))}>
          ‹
        </button>
        <h2 aria-live="polite">{mesPorExtenso(mes)}</h2>
        <button type="button" className="seta" aria-label="Próximo mês" onClick={() => setMes(maisMeses(mes, 1))}>
          ›
        </button>
        <button type="button" className="adicionar" onClick={adicionar}>
          Adicionar
        </button>
      </div>
      <FaixaDeSugestoes sugestoes={sugestoes} gravando={gravando} aoAceitar={aceitar} />
      <ListaDoMes
        fluxo={fluxo}
        linhas={linhas}
        sugestoes={sugestoes}
        gravando={gravando}
        aoAbrir={abrirLinha}
        aoRealizar={realizar}
        aoAceitar={(aceita) => aceitar([aceita])}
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
              aoApagar={(item) => avisos.apagou(item, item.parte === 'compras' ? 'Compra apagada.' : 'Lançamento apagado.')}
            />
          );
        }
        if (painel.tipo === 'caixa') {
          return (
            <PainelDaCaixa
              key="caixa"
              pendentes={pendentes}
              gravando={gravando}
              aoLancar={lancarAviso}
              aoDescartar={descartarAviso}
              aoLerDeNovo={lerAvisoDeNovo}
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
              movimento={movimento}
              aoAbrir={abrirLancamento}
            >
              <BarraDeAviso avisos={avisos} />
            </PainelDaConferencia>
          );
        }
        const fatura = faturas.find((f) => f.id === painel.id);
        return (
          fatura && (
            <PainelDaFatura
              key={fatura.id}
              {...comuns}
              fatura={fatura}
              sugestao={sugestao}
              gravando={gravando}
              aoAceitar={aceitar}
              aoAbrirCompra={(valor) => abrir({ tipo: 'formulario', id: valor.id, abertoCom: { parte: 'compras', valor } })}
              aoVoltar={(gravada) => avisos.apagou(gravada, 'A fatura voltou à soma das compras.')}
            >
              <BarraDeAviso avisos={avisos} />
            </PainelDaFatura>
          )
        );
      })}
      {pilha.every((p) => p.tipo === 'formulario') && <BarraDeAviso avisos={avisos} />}
    </section>
  );
}
