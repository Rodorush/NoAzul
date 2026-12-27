import { useState } from 'react';
import type { Gravacao, Item } from '../../casa/gravacao.ts';
import { type Dia, hojeNoAparelho } from '../../regras/dias.ts';
import { centavosDe } from '../../regras/dinheiro.ts';
import type { Casa } from '../../regras/modelos.ts';
import type { Pendente } from '../../regras/pendente.ts';
import { PARCELAS_MAX, validarCompra, validarLancamento } from '../../regras/validacao.ts';
import { CampoDaDescricao, CampoDeData, CampoDeTexto, CampoDoValor, Escolha, Selecao, STATUS } from './campos.tsx';
import {
  type Campos,
  camposDe,
  comTipo,
  dataValida,
  itemDe,
  opcoesDeCartao,
  opcoesDeCategoria,
  opcoesDeConta,
  opcoesDeTransferencia,
  parcelasDe,
  podeSalvar,
  soCategoria,
  statusDe,
  type Tipo,
} from './formulario.ts';
import { type Alvo, textoDoErro, textoDoErroDaCompra, textoSumiu } from './mensagens.ts';
import { Painel } from './Painel.tsx';
import { textoDasParcelas, textoDoEstorno } from './textos.ts';
import { useEnvio } from './useEnvio.ts';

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
  hoje: Dia;
  gravacao: Gravacao;
  avisar: (erro: string) => void;
  aoApagar: (item: Item) => void;
  aoFechar: () => void;
};

const DO_LANCAMENTO = { despesa: 'Despesa', receita: 'Receita', transferencia: 'Transferência' };
const DO_NOVO = { ...DO_LANCAMENTO, cartao: 'Cartão' };
const TODOS: Record<Tipo, string> = { ...DO_NOVO, fatura: 'Fatura' };

/**
 * O formulário do lançamento e da compra no cartão, como o do app. No que veio da planilha e do push, só a
 * categoria muda, e na compra também o estorno. O lançamento não vira compra, nem a compra vira lançamento.
 *
 * Aberto por um aviso do banco, ele mostra o texto do aviso, para ler o valor, e salvar tira o aviso da caixa.
 */
export function Formulario(props: Props) {
  const { id, abertoCom, aviso, avisoNaCaixa = false, casa, hoje, gravacao, avisar, aoApagar, aoFechar } = props;
  const aoAbrir = 'parte' in abertoCom ? abertoCom : null;
  const novo = aoAbrir === null;
  const [campos, setCampos] = useState<Campos>(() => ('parte' in abertoCom ? camposDe(abertoCom) : abertoCom));
  const { enviando, erro, incerto, recusar, enviar } = useEnvio(avisar, aoFechar);

  const mudar = (mudanca: Partial<Campos>) => setCampos((c) => ({ ...c, ...mudanca }));

  const naCompra = campos.tipo === 'cartao';
  const naCasa = achar(casa, naCompra ? 'compras' : 'lancamentos', id);
  // O apagado em outro aparelho continua à vista, com o que ele tinha.
  const original = novo ? naCasa : (naCasa ?? aoAbrir);
  const alvo: Alvo = aviso ? { parte: 'aviso' } : { parte: naCompra ? 'compras' : 'lancamentos' };
  // O que foi apagado, ou o aviso que saiu da caixa, enquanto o formulário estava aberto.
  const sumiu = enviando === null && (aviso ? !avisoNaCaixa : !novo && naCasa === null);
  const fixo = !novo && soCategoria(original);
  const importado = fixo && original?.valor.origem === 'import';
  const deLancamento = original?.parte === 'lancamentos' ? original.valor : null;
  const deCompra = original?.parte === 'compras' ? original.valor : null;
  const pontas = aoAbrir ? camposDe(aoAbrir) : null;
  // Só o importado chega sem conta: o caixa todo, como na planilha.
  const semPonta = importado ? 'Sem conta' : 'Escolha a conta';
  // O que o Salvar gravaria.
  const itemEm = (dia: Dia) => itemDe(campos, id, novo ? null : original, casa.contas, dia);

  const salvar = () => {
    if (sumiu || !podeSalvar(campos, novo ? null : original)) return;
    const agora = hojeNoAparelho();
    const item = itemEm(agora);
    const erro = erroDe(item, original, casa, agora);
    if (erro !== null) return recusar(erro);
    enviar('salvar', alvo, () => (aviso ? gravacao.lancarAviso(aviso.id, item) : gravacao.salvar(item, novo)));
  };

  const apagar = () => {
    if (original === null) return;
    enviar('apagar', alvo, () => gravacao.apagar(original), () => aoApagar(original));
  };

  return (
    <Painel
      titulo={aoAbrir?.valor.descricao ?? 'Novo lançamento'}
      ocupado={enviando !== null}
      aoFechar={aoFechar}
      aoEnviar={salvar}
    >
      {fixo && <p className="fraco">{textoDaOrigem(importado, naCompra)}</p>}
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
          opcoes={novo ? DO_NOVO : fixo || naCompra ? { [campos.tipo]: TODOS[campos.tipo] } : DO_LANCAMENTO}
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
        <CampoDaDescricao valor={campos.descricao} disabled={fixo} aoMudar={(descricao) => mudar({ descricao })} />
        {naCompra ? (
          <CamposDaCompra
            campos={campos}
            casa={casa}
            hoje={hoje}
            fixo={fixo}
            gravada={!novo}
            atual={deCompra?.cartao ?? null}
            item={itemEm(hoje)}
            mudar={mudar}
          />
        ) : (
          <Escolha
            rotulo="Status"
            valor={statusDe(campos, hoje)}
            opcoes={STATUS}
            disabled={fixo}
            aoMudar={(status) => mudar({ status })}
          />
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
            aoMudar={(categoria) => mudar({ categoria })}
          />
        )}
      </fieldset>
      <p role="alert" className="erro">
        {sumiu ? textoSumiu(alvo) : erro}
      </p>
      <footer className="acoes">
        {!novo && !importado && !sumiu && (
          <button type="button" className="discreto apagar" disabled={enviando !== null} onClick={apagar}>
            {enviando === 'apagar' ? 'Apagando…' : 'Apagar'}
          </button>
        )}
        <button type="button" className="discreto" disabled={enviando !== null} onClick={aoFechar}>
          Cancelar
        </button>
        <button type="submit" disabled={enviando !== null || sumiu || !podeSalvar(campos, novo ? null : original)}>
          {enviando === 'salvar' ? 'Salvando…' : 'Salvar'}
        </button>
      </footer>
    </Painel>
  );
}

type PropsDaCompra = {
  campos: Campos;
  casa: Casa;
  hoje: Dia;
  fixo: boolean;
  /** Se a compra já existe: só nela se marca o estorno. */
  gravada: boolean;
  atual: string | null;
  /** A compra como os campos a gravariam. */
  item: Item;
  mudar: (mudanca: Partial<Campos>) => void;
};

/** O que a compra tem a mais que o lançamento: o cartão, as parcelas e o estorno, com a fatura em que cada um cai. */
function CamposDaCompra({ campos, casa, hoje, fixo, gravada, atual, item, mudar }: PropsDaCompra) {
  const cartao = casa.cartoes.find((c) => c.id === campos.cartao);
  const parcelas = parcelasDe(campos);
  const invalidas = campos.parcelas.trim() !== '' && parcelas === null;
  const dica = cartao && parcelas !== null && dataValida(campos.data) && textoDasParcelas(cartao, campos.data, parcelas);
  const { estornadaEm } = campos;
  const doEstorno =
    cartao && item.parte === 'compras' && dataValida(estornadaEm ?? '') && dataValida(campos.data) && textoDoEstorno(item.valor, cartao);
  return (
    <>
      <Selecao
        rotulo="Cartão"
        valor={campos.cartao}
        opcoes={opcoesDeCartao(casa.cartoes, atual)}
        vazio="Escolha o cartão"
        disabled={fixo}
        aoMudar={(id) => mudar({ cartao: id })}
      />
      <CampoDeTexto
        rotulo="Parcelas"
        inputMode="numeric"
        valor={campos.parcelas}
        disabled={fixo}
        invalido={invalidas}
        dica={invalidas ? `De 1 a ${PARCELAS_MAX}.` : dica}
        aoMudar={(texto) => mudar({ parcelas: texto })}
      />
      {gravada && (
        <div className="campo">
          <label className="marca">
            <input
              type="checkbox"
              checked={estornadaEm !== null}
              onChange={(e) => mudar({ estornadaEm: e.target.checked ? (hoje > campos.data ? hoje : campos.data) : null })}
            />
            Estornada
          </label>
          <small>A loja devolveu a compra inteira.</small>
        </div>
      )}
      {estornadaEm !== null && (
        <CampoDeData rotulo="Data do estorno" valor={estornadaEm} dica={doEstorno} aoMudar={(dia) => mudar({ estornadaEm: dia })} />
      )}
    </>
  );
}

function achar(casa: Casa, parte: Item['parte'], id: string): Item | null {
  if (parte === 'compras') {
    const valor = casa.compras.find((c) => c.id === id);
    return valor ? { parte, valor } : null;
  }
  const valor = casa.lancamentos.find((l) => l.id === id);
  return valor ? { parte, valor } : null;
}

/** O que impede o [item] de ser salvo, ou `null`. */
function erroDe(item: Item, original: Item | null, casa: Casa, hoje: Dia): string | null {
  if (item.parte === 'compras') {
    const erro = validarCompra(item.valor, casa, original?.parte === 'compras' ? original.valor : null);
    return erro && textoDoErroDaCompra(erro);
  }
  const erro = validarLancamento(item.valor, casa, original?.parte === 'lancamentos' ? original.valor : null, hoje);
  return erro && textoDoErro(erro, item.valor.natureza);
}

function textoDaOrigem(importado: boolean, naCompra: boolean): string {
  if (importado) return 'Veio da planilha. Data, valor e status se corrigem nela, e aqui muda só a categoria.';
  const oQueMuda = naCompra ? 'mudam só a categoria e o estorno' : 'muda só a categoria';
  return `Veio do aviso do banco. Valor, data e descrição vêm dele, e aqui ${oQueMuda}.`;
}
