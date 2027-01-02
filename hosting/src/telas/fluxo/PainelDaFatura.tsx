import { type ReactNode, useState } from 'react';
import type { Gravacao, Item } from '../../casa/gravacao.ts';
import { type Dia, hojeNoAparelho } from '../../regras/dias.ts';
import { centavosDe, paraEditar } from '../../regras/dinheiro.ts';
import { type Fatura, type ItemDaFatura, porFinal, type UsoDoLimite, type vizinhas } from '../../regras/faturas.ts';
import type { Casa, Compra, Lancamento } from '../../regras/modelos.ts';
import type { Sugestao } from '../../regras/sugestaoDeCategoria.ts';
import { iguais, validarLancamento } from '../../regras/validacao.ts';
import { BotaoDaSugestao } from '../comum/BotaoDaSugestao.tsx';
import { CampoDeData, CampoDoValor, Escolha, Marca, STATUS } from '../comum/campos.tsx';
import { dataValida } from '../comum/datas.ts';
import { textoDoErro } from '../comum/mensagens.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { Rodape } from '../comum/Rodape.tsx';
import { useEnvio } from '../comum/useEnvio.ts';
import { corDoSaldo, corDoValor, diaEMes, mesPorExtenso, reais } from '../formatos.ts';
import { type SugestaoNaTela, sugestoesDaFatura } from './sugestoes.ts';
import { FaixaDeSugestoes } from './Sugestoes.tsx';
import {
  ehProjetada,
  nomeDaEstimativa,
  nomeDoFinal,
  SO_A_DATA_DA_FATURA,
  textoDaEstimativa,
  textoDasDatas,
  textoDoItem,
  textoDoLimite,
  textoDoValor,
} from './textos.ts';

type Props = {
  fatura: Fatura;
  /** As do mesmo cartão a que as setas levam. */
  vizinhas: ReturnType<typeof vizinhas>;
  /** Quanto do limite do cartão está usado, ou `null` se ele não tem limite. */
  uso: UsoDoLimite | null;
  casa: Casa;
  nomes: Nomes;
  sugestao: Sugestao;
  /** A prevista que a compra do aviso do banco pode confirmar, pelo id da do aviso. */
  previstas: ReadonlyMap<string, Compra>;
  /** Os ids das compras que esperam o servidor com a categoria aceita ou a prevista confirmada. */
  gravando: ReadonlySet<string>;
  hoje: Dia;
  gravacao: Gravacao;
  avisar: (erro: string) => void;
  aoAbrirCompra: (compra: Compra) => void;
  /** Confirma a prevista com a compra do aviso. */
  aoConfirmarPrevista: (doBanco: Compra) => void;
  /** Grava em cada compra a categoria sugerida para ela. O painel continua aberto. */
  aoAceitar: (sugestoes: SugestaoNaTela[]) => void;
  /** Abre por cima a lista das categorias sugeridas para as compras dela. */
  aoVerSugestoes: () => void;
  /** Abre por cima as compras de onde a média da estimativa vem. */
  aoVerMedia: () => void;
  /** A fatura voltou às compras, e o valor do banco que ela tinha foi apagado. */
  aoVoltar: (gravada: Item) => void;
  /** Mostra outra fatura neste mesmo painel. */
  aoTrocar: (fatura: Fatura) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/**
 * A fatura de um cartão: o valor, a data, o status e as compras do ciclo, que se abrem por cima. Na projetada, a conta
 * do que ela já tem mais as compras previstas e a estimativa até fechar vem no alto, e as duas são também as últimas
 * linhas das compras: a lista soma o mesmo que o "ao fechar" do fluxo de caixa, que para no zero se o crédito de estorno
 * passa de tudo. As compras de mais de um final do cartão vêm separadas por ele, com a soma de cada um. A que veio do
 * aviso do banco e pode ser uma das previstas pergunta se é. O valor começa na soma das
 * compras, e trocá-lo pelo do banco grava a fatura, que daí em diante fica com ele. Quando a soma já é o valor do banco,
 * a marca a confirma. Os campos seguem a fatura enquanto o casal não mexe neles: a compra editada por cima muda o valor
 * à vista.
 *
 * As setas levam à fatura anterior e à seguinte do cartão. Com uma mudança por salvar elas travam, para não a perder.
 */
export function PainelDaFatura(props: Props) {
  const { fatura, vizinhas, uso, casa, nomes, sugestao, previstas, gravando, hoje, gravacao, avisar } = props;
  const { aoAbrirCompra, aoConfirmarPrevista, aoAceitar, aoVerSugestoes, aoVerMedia, aoVoltar, aoTrocar, aoFechar, children } = props;
  const { anterior, seguinte } = vizinhas;
  const { lancamento: atual, gravada, projecao, somaCentavos, previstasCentavos } = fatura;
  // O que o casal mudou, ou null para seguir a fatura.
  const [valorEditado, setValor] = useState<string | null>(null);
  const [dataEditada, setData] = useState<Dia | null>(null);
  const [statusEscolhido, setStatus] = useState<Lancamento['status'] | null>(null);
  const [doBanco, setDoBanco] = useState(false);
  const { enviando, erro, recusar, enviar } = useEnvio(avisar, aoFechar);

  const valor = valorEditado ?? paraEditar(atual.valorCentavos);
  const centavos = centavosDe(valor);
  const status = statusEscolhido ?? atual.status;
  // Paga antes do vencimento, ela sai hoje, como no ✓ da lista.
  const data = dataEditada ?? (status === 'realizado' && hoje < atual.data ? hoje : atual.data);
  const vale = centavos !== null && centavos > 0 && dataValida(data);
  // O valor trocado já grava a fatura, e a gravada já tem o do banco.
  const confirma = gravada === null && status === 'previsto' && vale && 0 - centavos === atual.valorCentavos;
  const sugestoes = sugestoesDaFatura(fatura, sugestao, nomes);
  const finais = porFinal(fatura);
  const porSalvar = valor !== paraEditar(atual.valorCentavos) || status !== atual.status || data !== atual.data || (confirma && doBanco);

  const trocar = (outra: Fatura | null) => {
    if (outra === null) return;
    // O campo mexido e desfeito não passa para a outra, nem o erro desta.
    setValor(null);
    setData(null);
    setStatus(null);
    setDoBanco(false);
    recusar(null);
    aoTrocar(outra);
  };
  const seta = (rotulo: string, sinal: string, outra: Fatura | null) => (
    <button
      type="button"
      className="seta"
      aria-label={rotulo}
      disabled={outra === null || porSalvar || enviando !== null}
      onClick={() => trocar(outra)}
    >
      {sinal}
    </button>
  );

  const salvar = () => {
    if (!vale) return;
    const nova: Lancamento = { ...atual, valorCentavos: 0 - centavos, data, status };
    // Sem mudança, a fatura continua a soma das compras, em vez de ficar gravada com ela.
    if (iguais(nova, atual) && !(confirma && doBanco)) return aoFechar();
    // Gravada, ela fica confirmada e deixa de seguir as compras: a data sozinha não basta para isso.
    if (confirma && !doBanco) return recusar(SO_A_DATA_DA_FATURA);
    const impedimento = validarLancamento(nova, casa, gravada, hojeNoAparelho());
    if (impedimento !== null) return recusar(textoDoErro(impedimento));
    const item: Item = { parte: 'lancamentos', valor: nova };
    enviar('salvar', item, () => gravacao.salvar(item, true));
  };

  const voltarAsCompras = () => {
    if (gravada === null) return;
    const item: Item = { parte: 'lancamentos', valor: gravada };
    enviar('voltar', item, () => gravacao.apagar(item), () => aoVoltar(item));
  };

  const linhaDa = (item: ItemDaFatura) => {
    const daCompra = item.situacao === 'credito' ? undefined : sugestoes.get(item.compra.id);
    const prevista = item.situacao === 'credito' ? undefined : previstas.get(item.compra.id);
    const { nome, detalhe } = textoDoItem(item, nomes);
    const Risco = item.situacao === 'riscado' ? 's' : 'span';
    return (
      <li
        key={`${item.compra.id}-${item.situacao}-${item.parcela}`}
        onClick={() => enviando === null && aoAbrirCompra(item.compra)}
      >
        <div>
          <button type="button" className="abrir" aria-haspopup="dialog">
            <Risco>{nome}</Risco>
          </button>
          <small>{detalhe}</small>
          {prevista && (
            <button
              type="button"
              className="discreto sugestao"
              disabled={enviando !== null || gravando.has(item.compra.id)}
              onClick={(e) => {
                e.stopPropagation();
                aoConfirmarPrevista(item.compra);
              }}
            >
              É a prevista {prevista.descricao} de {diaEMes(prevista.data)}?
            </button>
          )}
          {daCompra && (
            <BotaoDaSugestao
              nome={daCompra.nome}
              disabled={enviando !== null || gravando.has(item.compra.id)}
              aoAceitar={() => aoAceitar([daCompra])}
            />
          )}
        </div>
        <Risco className="numero">{reais(item.valorCentavos)}</Risco>
      </li>
    );
  };
  const doCasal = fatura.previstas.length > 0 && (
    <div role="group" aria-label="Previstas">
      <div className="daParte">
        <h4>Previstas</h4>
        <strong className={`numero ${corDoSaldo(previstasCentavos, true) ?? ''}`}>{reais(previstasCentavos)}</strong>
      </div>
      <ul className="compras">{fatura.previstas.map(linhaDa)}</ul>
    </div>
  );
  const estimativa = projecao && (
    <li onClick={() => enviando === null && aoVerMedia()}>
      <div>
        <button type="button" className="abrir" aria-haspopup="dialog">
          {nomeDaEstimativa(fatura)}
        </button>
        <small>{textoDaEstimativa(projecao)}</small>
      </div>
      <span className={`numero ${corDoSaldo(projecao.aEntrarCentavos, true) ?? ''}`}>
        {reais(projecao.aEntrarCentavos)}
      </span>
    </li>
  );

  return (
    <Painel
      titulo={fatura.derivada.descricao}
      ocupado={enviando !== null}
      foraFecha={!porSalvar}
      aoFechar={aoFechar}
      aoEnviar={salvar}
    >
      <div className="mes daFatura">
        {seta('Fatura anterior', '‹', anterior)}
        <h3 aria-live="polite">{mesPorExtenso(fatura.mes)}</h3>
        {seta('Próxima fatura', '›', seguinte)}
      </div>
      {porSalvar && (anterior ?? seguinte) !== null && (
        <small className="fraco">Salve ou cancele a mudança para ir a outra fatura.</small>
      )}
      <p>{textoDasDatas(fatura, nomes, hoje)}</p>
      {uso && <p>{textoDoLimite(uso)}</p>}
      {ehProjetada(fatura) && (
        <dl className="aoFechar">
          <div>
            <dt>Até agora</dt>
            <dd className={corDoValor(somaCentavos)}>{reais(0 - somaCentavos)}</dd>
          </div>
          {previstasCentavos !== 0 && (
            <div>
              <dt>Compras previstas</dt>
              <dd className={corDoSaldo(previstasCentavos, true)}>{reais(0 - previstasCentavos)}</dd>
            </div>
          )}
          {projecao && (
            <div>
              <dt>
                <button type="button" className="abrir" aria-haspopup="dialog" disabled={enviando !== null} onClick={aoVerMedia}>
                  {nomeDaEstimativa(fatura)}
                </button>
                <small>{textoDaEstimativa(projecao)}</small>
              </dt>
              <dd className={corDoSaldo(projecao.aEntrarCentavos, true)}>{reais(0 - projecao.aEntrarCentavos)}</dd>
            </div>
          )}
          <div>
            <dt>Ao fechar</dt>
            <dd className={corDoSaldo(fatura.noFluxo.valorCentavos, true)}>{reais(0 - fatura.noFluxo.valorCentavos)}</dd>
          </div>
        </dl>
      )}
      <fieldset className="campos" disabled={enviando !== null}>
        <CampoDoValor
          valor={valor}
          invalido={valor.trim() !== '' && centavos === null}
          dica={textoDoValor(fatura)}
          aoMudar={setValor}
        />
        {confirma && (
          <Marca
            rotulo="É o valor do banco"
            valor={doBanco}
            dica="Confirma a fatura com esta soma, e a compra nova não a muda mais."
            aoMudar={setDoBanco}
          />
        )}
        <CampoDeData valor={data} aoMudar={setData} />
        <Escolha rotulo="Status" valor={status} opcoes={STATUS} aoMudar={setStatus} />
      </fieldset>
      <h3>Compras</h3>
      {fatura.itens.length + fatura.previstas.length === 0 && <p>Nenhuma compra lançada nesta fatura.</p>}
      <FaixaDeSugestoes sugestoes={sugestoes} gravando={gravando} disabled={enviando !== null} aoVer={aoVerSugestoes} />
      {finais.length > 1 ? (
        <>
          {finais.map(({ final, itens, somaCentavos: doFinal }) => (
            <div key={final ?? ''} role="group" aria-label={nomeDoFinal(final)}>
              <div className="daParte">
                <h4>{nomeDoFinal(final)}</h4>
                <strong className="numero">{reais(doFinal)}</strong>
              </div>
              <ul className="compras">{itens.map(linhaDa)}</ul>
            </div>
          ))}
          {doCasal}
          {estimativa && <ul className="compras">{estimativa}</ul>}
        </>
      ) : (
        <>
          <ul className="compras">
            {fatura.itens.map(linhaDa)}
            {!doCasal && estimativa}
          </ul>
          {doCasal}
          {doCasal && estimativa && <ul className="compras">{estimativa}</ul>}
        </>
      )}
      <Rodape erro={erro}>
        {gravada !== null && (
          <button type="button" className="discreto apagar" disabled={enviando !== null} onClick={voltarAsCompras}>
            {enviando === 'voltar' ? 'Voltando…' : 'Voltar às compras'}
          </button>
        )}
        <button type="button" className="discreto" disabled={enviando !== null} onClick={aoFechar}>
          Cancelar
        </button>
        <button type="submit" disabled={enviando !== null || !vale}>
          {enviando === 'salvar' ? 'Salvando…' : 'Salvar'}
        </button>
      </Rodape>
      {children}
    </Painel>
  );
}
