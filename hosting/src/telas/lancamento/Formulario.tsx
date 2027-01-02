import { type ReactNode, useState } from 'react';
import type { Gravacao, Item } from '../../casa/gravacao.ts';
import { type Dia, hojeNoAparelho } from '../../regras/dias.ts';
import { centavosDe } from '../../regras/dinheiro.ts';
import { diaNaFatura } from '../../regras/faturas.ts';
import { camposDoLugar, comOLugar, type LugarConhecido, lugaresPara, SEM_LUGAR } from '../../regras/lugaresConhecidos.ts';
import type { Casa, Categoria } from '../../regras/modelos.ts';
import { aceitaNome, mudancaDeNome, NOME_DO_LUGAR_MAX, nomeLongo, nomesPorLugar } from '../../regras/nomesDosLugares.ts';
import { hojeNoFormulario, type Pendente } from '../../regras/pendente.ts';
import { type Sugestao, sugerida } from '../../regras/sugestaoDeCategoria.ts';
import { PARCELAS_MAX, validarCompra, validarLancamento } from '../../regras/validacao.ts';
import { BotaoDaSugestao } from '../comum/BotaoDaSugestao.tsx';
import { CampoDaDescricao, CampoDeData, CampoDeTexto, CampoDoValor, Escolha, Marca, Selecao, STATUS, ValorConfirmado } from '../comum/campos.tsx';
import { dataValida } from '../comum/datas.ts';
import { type Alvo, textoDoErro, textoDoErroDaCompra, textoSumiu } from '../comum/mensagens.ts';
import { type Nomes, opcoesDeCategoria, opcoesDeConta, opcoesDeTransferencia } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { Rodape } from '../comum/Rodape.tsx';
import { useEnvio } from '../comum/useEnvio.ts';
import {
  type Campos,
  camposDe,
  comTipo,
  itemDe,
  opcoesDeCartao,
  opcoesDeFinal,
  parcelasDe,
  podeSalvar,
  soCategoria,
  statusDe,
} from './formulario.ts';
import { TEXTO_DO_TIPO, textoDasParcelas, textoDeOndeCaiu, textoDoEstorno, textoDoLugar } from './textos.ts';

type Props = {
  /** O id do documento. O novo já nasce com ele, para salvar de novo não criar outro. */
  id: string;
  /** O item como estava ao abrir, ou os campos de um novo. */
  abertoCom: Item | Campos;
  /** O aviso da caixa de entrada que o lançamento novo resolve. */
  aviso?: Pendente;
  /** Se o [aviso] ainda está na caixa. */
  avisoNaCaixa?: boolean;
  casa: Casa;
  nomes: Nomes;
  /** A categoria de cada lugar. A da descrição aparece num botão, que só preenche o campo. */
  sugestao: Sugestao;
  /** Os lugares já usados, que completam a descrição do lançamento novo. */
  lugares: readonly LugarConhecido[];
  hoje: Dia;
  gravacao: Gravacao;
  avisar: (erro: string) => void;
  /** Diz o que foi feito, depois de o formulário fechar. */
  informar: (texto: string) => void;
  /** Abre o cadastro de uma categoria por cima do formulário, que fica como está. O [aoSalva] recebe a que o servidor gravou. */
  aoCadastrarCategoria: (aoSalva: (nova: Categoria) => void) => void;
  aoApagar: (item: Item) => void;
  aoFechar: () => void;
};

const { fatura: _, ...DO_NOVO } = TEXTO_DO_TIPO;
const { cartao: __, ...DO_LANCAMENTO } = DO_NOVO;

/**
 * O formulário do lançamento e da compra no cartão, como o do app. No que veio da planilha e do push, só a
 * categoria muda, e na compra também o estorno e a marca da média. No do push, em que a descrição é o texto do banco, o casal dá ainda um
 * nome ao lugar, que vale para tudo dele. O lançamento não vira compra, nem a compra vira lançamento.
 *
 * Aberto por um aviso do banco, ele mostra o texto do aviso, para ler o valor, e salvar tira o aviso da caixa. Ele
 * não sugere nada: a descrição começa com o título do aviso, e não com o nome do lugar.
 */
export function Formulario(props: Props) {
  const { id, abertoCom, aviso, avisoNaCaixa = false, nomes, sugestao, lugares, gravacao, avisar } = props;
  const hojeDaqui = (doAparelho: Dia) => (aviso ? hojeNoFormulario(aviso, doAparelho) : doAparelho);
  const hoje = hojeDaqui(props.hoje);
  const { informar, aoCadastrarCategoria, aoApagar, aoFechar } = props;
  const aoAbrir = 'parte' in abertoCom ? abertoCom : null;
  const novo = aoAbrir === null;
  const [digitados, setDigitados] = useState<Campos>(() => ('parte' in abertoCom ? camposDe(abertoCom) : abertoCom));
  // A descrição em que a lista de lugares foi usada ou dispensada: ela só volta quando o texto muda.
  const [completada, setCompletada] = useState<string | null>(null);
  // O que o último lugar tocado preencheu: o toque em outro limpa só isto, e não o que o casal escolheu.
  const [doLugar, setDoLugar] = useState(SEM_LUGAR);
  // O estorno que o casal viu ao mexer nele, ou `undefined` sem ter mexido. Até lá, vale o do servidor, que o aviso do
  // banco pode marcar com o formulário aberto.
  const [estornoVisto, setEstornoVisto] = useState<Dia | null | undefined>(undefined);
  const mexeuNoEstorno = estornoVisto !== undefined;
  // O nome do lugar que o casal digitou, ou `null` sem ter mexido. Até lá, vale o que está na casa.
  const [nomeDigitado, setNomeDigitado] = useState<string | null>(null);
  // Uma tentativa de salvar já mandou um nome. Sem resposta, ele pode ter valido sem a casa mostrar.
  const [mandouNome, setMandouNome] = useState(false);
  // A última categoria cadastrada por aqui.
  const [nova, setNova] = useState<Categoria | null>(null);
  const casa = comACategoria(props.casa, nova);
  const { enviando, erro, incerto, recusar, enviar } = useEnvio(avisar, aoFechar);

  const naCompra = digitados.tipo === 'cartao';
  const naCasa = achar(casa, naCompra ? 'compras' : 'lancamentos', id);
  // O apagado em outro aparelho continua à vista, com o que ele tinha.
  const original = novo ? naCasa : (naCasa ?? aoAbrir);
  const alvo: Alvo = aviso ? { parte: 'aviso' } : { parte: naCompra ? 'compras' : 'lancamentos' };
  // O que foi apagado, ou o aviso que saiu da caixa, enquanto o formulário estava aberto.
  const sumiu = enviando === null && (aviso ? !avisoNaCaixa : !novo && naCasa === null);
  const fixo = !novo && soCategoria(original);
  const importado = fixo && original?.valor.origem === 'import';
  const abertoPrevisto = !fixo && aoAbrir?.parte === 'lancamentos' && aoAbrir.valor.status === 'previsto';
  const deLancamento = original?.parte === 'lancamentos' ? original.valor : null;
  const deCompra = original?.parte === 'compras' ? original.valor : null;
  // O que veio do push de um lugar, que o casal pode nomear.
  const doPush = fixo && original !== null && aceitaNome(original.valor) ? original.valor : null;
  const nomeDado = doPush && nomes.lugar(doPush);
  const longo = doPush !== null && nomeDigitado !== null && nomeLongo(doPush, nomeDigitado);
  const campos = novo || mexeuNoEstorno || !deCompra ? digitados : { ...digitados, estornadaEm: deCompra.estornadaEm };
  const mudar = (mudanca: Partial<Campos>) => {
    setDigitados((c) => ({ ...c, ...mudanca }));
    if (!('estornadaEm' in mudanca)) return;
    const visto = mexeuNoEstorno ? estornoVisto : (deCompra?.estornadaEm ?? null);
    // Marcar e desmarcar é não ter mexido, a não ser que uma tentativa sem resposta possa ter gravado a marca.
    setEstornoVisto(incerto || mudanca.estornadaEm !== visto ? visto : undefined);
  };
  // A conta da despesa e da receita vira a origem da transferência: arquivada, ela também continua entre as opções.
  const pontas = aoAbrir ? comTipo(camposDe(aoAbrir), 'transferencia') : null;
  // Só o importado chega sem conta: o caixa todo, como na planilha.
  const semPonta = importado ? 'Sem conta' : 'Escolha a conta';
  const categoriaSugerida = aviso ? null : sugeridaNos(campos, deLancamento?.recorrencia ?? null, hoje, sugestao);
  const nomeDaSugerida = nomes.categoria(categoriaSugerida);
  // Sem saber se a primeira tentativa gravou, o lugar poderia trocar o lançamento por uma compra e deixar os dois.
  const semLugares = incerto || enviando !== null || campos.descricao === completada;
  const achados = semLugares ? [] : lugaresPara(lugares, campos.descricao);
  const pode = podeSalvar(campos, novo ? null : original, casa.cartoes) && !longo;
  // O que o Salvar gravaria.
  const itemEm = (dia: Dia) => itemDe(campos, id, novo ? null : original, casa, dia);

  const escolherLugar = (lugar: LugarConhecido) => {
    const contaInicial = 'parte' in abertoCom ? '' : abertoCom.conta;
    mudar({ descricao: lugar.nome, tipo: lugar.natureza ?? 'cartao', ...comOLugar(campos, lugar, doLugar, contaInicial) });
    setDoLugar(camposDoLugar(lugar));
    setCompletada(lugar.nome);
  };

  /** A categoria nova fica escolhida, a não ser que o casal tenha escolhido outra enquanto ela ia ao servidor. */
  const cadastrarCategoria = () => {
    const { categoria } = campos;
    aoCadastrarCategoria((cadastrada) => {
      setNova(cadastrada);
      setDigitados((c) => (c.categoria === categoria ? { ...c, categoria: cadastrada.id } : c));
    });
  };

  const salvar = () => {
    if (sumiu || !pode) return;
    const agora = hojeDaqui(hojeNoAparelho());
    const item = itemEm(agora);
    const erro = erroDe(item, original, casa, agora);
    if (erro !== null) return recusar(erro);
    const mudanca =
      doPush && nomeDigitado !== null
        ? mudancaDeNome(nomesPorLugar(casa.nomesDosLugares), doPush, nomeDigitado, incerto && mandouNome)
        : null;
    if (mudanca !== null) setMandouNome(true);
    const ondeCaiu = textoDaMudanca(item, novo ? null : original, casa, agora);
    const gravar = () => {
      if (aviso) return gravacao.lancarAviso(aviso.id, item);
      // O aviso do banco pode ter pago o previsto com o formulário aberto.
      if (abertoPrevisto && item.parte === 'lancamentos') return gravacao.salvarPrevisto(item.valor);
      return gravacao.salvar(item, novo, !mexeuNoEstorno, mudanca);
    };
    enviar(
      'salvar',
      alvo,
      gravar,
      () => ondeCaiu !== null && informar(ondeCaiu),
    );
  };

  const apagar = () => {
    if (original === null) return;
    enviar('apagar', alvo, () => gravacao.apagar(original, abertoPrevisto), () => aoApagar(original));
  };

  const daSituacao = (
    <Escolha
      rotulo="Status"
      valor={statusDe(campos, hoje)}
      opcoes={STATUS}
      disabled={fixo}
      aoMudar={(status) => mudar({ status })}
    />
  );

  return (
    <Painel
      titulo={nomeDado ?? aoAbrir?.valor.descricao ?? 'Novo lançamento'}
      ocupado={enviando !== null}
      aoFechar={aoFechar}
      aoEnviar={salvar}
    >
      {fixo && <p className="fraco">{textoDaOrigem(importado, naCompra, doPush !== null)}</p>}
      {aviso && (
        <div className="doBanco">
          <h3>Aviso do banco</h3>
          {aviso.titulo?.trim() && <p>{aviso.titulo}</p>}
          <p>{aviso.texto}</p>
        </div>
      )}
      <fieldset className="campos" disabled={enviando !== null}>
        <Escolha
          rotulo="Tipo"
          valor={campos.tipo}
          opcoes={novo ? DO_NOVO : fixo || naCompra ? { [campos.tipo]: TEXTO_DO_TIPO[campos.tipo] } : DO_LANCAMENTO}
          // Sem saber se a primeira tentativa gravou, trocar de lançamento para compra poderia deixar os dois.
          disabled={fixo || incerto}
          aoMudar={(tipo) => mudar(comTipo(campos, tipo))}
        />
        <CampoDoValor
          valor={campos.valor}
          foco={novo}
          disabled={fixo}
          invalido={campos.valor.trim() !== '' && centavosDe(campos.valor) === null}
          aoMudar={(valor) => mudar({ valor })}
        />
        <CampoDeData valor={campos.data} disabled={fixo} aoMudar={(data) => mudar({ data })} />
        {doPush === null ? (
          <CampoDaDescricao
            valor={campos.descricao}
            disabled={fixo}
            lugares={novo && !aviso ? achados.map((lugar) => ({ nome: lugar.nome, detalhe: textoDoLugar(lugar, nomes) })) : undefined}
            aoEscolher={(posicao) => escolherLugar(achados[posicao])}
            aoDispensar={() => setCompletada(campos.descricao)}
            aoMudar={(descricao) => mudar({ descricao })}
          />
        ) : (
          <CampoDeTexto
            rotulo="Nome do lugar"
            autoCapitalize="words"
            valor={nomeDigitado ?? nomeDado ?? doPush.descricao}
            invalido={longo}
            dica={longo ? `O nome tem até ${NOME_DO_LUGAR_MAX} caracteres.` : `No aviso do banco: ${doPush.descricao}. O nome vale para tudo deste lugar.`}
            aoMudar={setNomeDigitado}
          />
        )}
        {naCompra ? (
          <CamposDaCompra
            situacao={daSituacao}
            campos={campos}
            casa={casa}
            hoje={hoje}
            fixo={fixo}
            gravada={!novo}
            original={novo ? null : original}
            item={itemEm(hoje)}
            mudar={mudar}
          />
        ) : (
          <>
            {daSituacao}
            {statusDe(campos, hoje) === 'previsto' && (
              <ValorConfirmado
                valor={campos.valorConfirmado}
                disabled={fixo}
                aoMudar={(valorConfirmado) => mudar({ valorConfirmado })}
              />
            )}
          </>
        )}
        {campos.tipo === 'transferencia' && (
          <>
            <Selecao
              rotulo="De"
              valor={campos.de}
              opcoes={opcoesDeTransferencia(casa.contas, pontas?.de || null)}
              vazio={semPonta}
              disabled={fixo}
              aoMudar={(de) => mudar({ de })}
            />
            <Selecao
              rotulo="Para"
              valor={campos.para}
              opcoes={opcoesDeTransferencia(casa.contas, pontas?.para || null)}
              vazio={semPonta}
              disabled={fixo}
              aoMudar={(para) => mudar({ para })}
            />
          </>
        )}
        {campos.tipo !== 'transferencia' && !naCompra && (
          <Selecao
            rotulo="Conta"
            valor={campos.conta}
            opcoes={opcoesDeConta(casa.contas, deLancamento?.conta ?? null)}
            vazio="Sem conta"
            opcional
            disabled={fixo}
            aoMudar={(conta) => mudar({ conta })}
          />
        )}
        {/* A transferência não é receita nem despesa. Só a que não se edita mostra a categoria, que é o que muda nela. */}
        {(campos.tipo !== 'transferencia' || fixo) && (
          <Selecao
            rotulo="Categoria"
            valor={campos.categoria}
            opcoes={opcoesDeCategoria(casa.categorias, aoAbrir?.valor.categoria ?? null)}
            vazio="Sem categoria"
            opcional
            sugestao={
              categoriaSugerida !== null &&
              nomeDaSugerida !== null && (
                <BotaoDaSugestao nome={nomeDaSugerida} aoAceitar={() => mudar({ categoria: categoriaSugerida })} />
              )
            }
            acao={
              <button type="button" className="discreto" aria-haspopup="dialog" onClick={cadastrarCategoria}>
                Nova categoria
              </button>
            }
            aoMudar={(categoria) => mudar({ categoria })}
          />
        )}
      </fieldset>
      <Rodape erro={sumiu ? textoSumiu(alvo) : erro}>
        {!novo && !importado && !sumiu && (
          <button type="button" className="discreto apagar" disabled={enviando !== null} onClick={apagar}>
            {enviando === 'apagar' ? 'Apagando…' : 'Apagar'}
          </button>
        )}
        <button type="button" className="discreto" disabled={enviando !== null} onClick={aoFechar}>
          Cancelar
        </button>
        <button type="submit" disabled={enviando !== null || sumiu || !pode}>
          {enviando === 'salvar' ? 'Salvando…' : 'Salvar'}
        </button>
      </Rodape>
    </Painel>
  );
}

type PropsDaCompra = {
  /** O campo que diz se o banco já a cobrou. */
  situacao: ReactNode;
  campos: Campos;
  casa: Casa;
  hoje: Dia;
  fixo: boolean;
  /** Se a compra já existe: só nela se marca o estorno. */
  gravada: boolean;
  /** A compra como está gravada, ou `null` na nova. */
  original: Item | null;
  /** A compra como os campos a gravariam. */
  item: Item;
  mudar: (mudanca: Partial<Campos>) => void;
};

/**
 * Os campos da compra: o status e o que ela tem a mais que o lançamento, que são o cartão com o final, as parcelas, a marca
 * da média e, na que já foi feita, o estorno, com a fatura em que ele cai.
 */
function CamposDaCompra({ situacao, campos, casa, hoje, fixo, gravada, original, item, mudar }: PropsDaCompra) {
  const cartao = casa.cartoes.find((c) => c.id === campos.cartao);
  const parcelas = parcelasDe(campos);
  const invalidas = campos.parcelas.trim() !== '' && parcelas === null;
  const prevista = statusDe(campos, hoje) === 'previsto';
  const dia = dataValida(campos.data) ? diaNaFatura({ data: campos.data, prevista }, hoje) : null;
  const dica = cartao && parcelas !== null && dia !== null && textoDasParcelas(cartao, dia, parcelas);
  const estornadaEm = prevista ? null : campos.estornadaEm;
  const finais = opcoesDeFinal(campos, original, casa.cartoes);
  const doEstorno =
    cartao && item.parte === 'compras' && dataValida(estornadaEm ?? '') && dataValida(campos.data) && textoDoEstorno(item.valor, cartao);
  return (
    <>
      {situacao}
      <Selecao
        rotulo="Cartão"
        valor={campos.cartao}
        opcoes={opcoesDeCartao(casa.cartoes, original?.parte === 'compras' ? original.valor.cartao : null)}
        vazio="Escolha o cartão"
        disabled={fixo}
        // O final é do cartão que estava escolhido.
        aoMudar={(id) => mudar({ cartao: id, final: '' })}
      />
      {finais.length > 0 && (
        <Selecao
          rotulo="Final do cartão"
          valor={campos.final}
          opcoes={finais}
          vazio="Escolha o final"
          dica={fixo ? undefined : 'Sem final é para o que não é de um deles, como o IOF e a anuidade.'}
          disabled={fixo}
          aoMudar={(final) => mudar({ final })}
        />
      )}
      <CampoDeTexto
        rotulo="Parcelas"
        inputMode="numeric"
        valor={campos.parcelas}
        disabled={fixo}
        invalido={invalidas}
        dica={invalidas ? `De 1 a ${PARCELAS_MAX}.` : dica}
        aoMudar={(texto) => mudar({ parcelas: texto })}
      />
      {/* A parcelada nunca entra na média. */}
      {parcelas === 1 && (
        <Marca
          rotulo="Não contar na média"
          valor={campos.foraDaMedia}
          dica="Para a compra que não se repete: ela continua na fatura, e só não puxa a estimativa até fechar."
          aoMudar={(foraDaMedia) => mudar({ foraDaMedia })}
        />
      )}
      {gravada && !prevista && (
        <Marca
          rotulo="Estornada"
          valor={estornadaEm !== null}
          dica="A loja devolveu a compra inteira."
          aoMudar={(estornada) => mudar({ estornadaEm: estornada ? (hoje > campos.data ? hoje : campos.data) : null })}
        />
      )}
      {estornadaEm !== null && (
        <CampoDeData rotulo="Data do estorno" valor={estornadaEm} dica={doEstorno} aoMudar={(dia) => mudar({ estornadaEm: dia })} />
      )}
    </>
  );
}

/** A categoria sugerida para o lançamento ou a compra como está nos [campos], ou `null` se já há uma escolhida. */
function sugeridaNos(campos: Campos, recorrencia: string | null, hoje: Dia, sugestao: Sugestao): string | null {
  const { tipo, descricao } = campos;
  const categoria = campos.categoria || null;
  if (tipo === 'cartao') return sugerida(sugestao, { parte: 'compras', valor: { descricao, categoria } });
  const valor = { descricao, categoria, natureza: tipo, recorrencia, status: statusDe(campos, hoje) };
  return sugerida(sugestao, { parte: 'lancamentos', valor });
}

function achar(casa: Casa, parte: Item['parte'], id: string): Item | null {
  if (parte === 'compras') {
    const valor = casa.compras.find((c) => c.id === id);
    return valor ? { parte, valor } : null;
  }
  const valor = casa.lancamentos.find((l) => l.id === id);
  return valor ? { parte, valor } : null;
}

/** A [casa] com a categoria [nova]: o servidor confirma a gravação antes de a escuta trazê-la. */
function comACategoria(casa: Casa, nova: Categoria | null): Casa {
  if (nova === null || casa.categorias.some((c) => c.id === nova.id)) return casa;
  return { ...casa, categorias: [...casa.categorias, nova] };
}

/** O que impede o [item] de ser salvo, ou `null`. */
function erroDe(item: Item, original: Item | null, casa: Casa, hoje: Dia): string | null {
  if (item.parte === 'compras') {
    const erro = validarCompra(item.valor, casa, original?.parte === 'compras' ? original.valor : null, hoje);
    return erro && textoDoErroDaCompra(erro);
  }
  const erro = validarLancamento(item.valor, casa, original?.parte === 'lancamentos' ? original.valor : null, hoje);
  return erro && textoDoErro(erro, item.valor.natureza);
}

/** Em que fatura a compra do [item] caiu, na nova e na que trocou de fatura, ou `null` se não há o que dizer. */
function textoDaMudanca(item: Item, original: Item | null, casa: Casa, hoje: Dia): string | null {
  const doCartao = ({ parte, valor }: Item) => {
    const cartao = parte === 'compras' ? casa.cartoes.find((c) => c.id === valor.cartao) : undefined;
    return parte === 'compras' && cartao ? textoDeOndeCaiu(valor, cartao, hoje) : null;
  };
  const agora = doCartao(item);
  return original !== null && doCartao(original) === agora ? null : agora;
}

function textoDaOrigem(importado: boolean, naCompra: boolean, temLugar: boolean): string {
  if (importado) return 'Veio da planilha. Data, valor e status se corrigem nela, e aqui muda só a categoria.';
  if (!temLugar) return 'Veio do aviso do banco. Valor, data e descrição vêm dele, e aqui muda só a categoria.';
  const oQueMuda = naCompra ? 'o nome do lugar, a categoria, o estorno e a marca da média' : 'o nome do lugar e a categoria';
  return `Veio do aviso do banco. Valor e data vêm dele, e aqui mudam só ${oQueMuda}.`;
}
