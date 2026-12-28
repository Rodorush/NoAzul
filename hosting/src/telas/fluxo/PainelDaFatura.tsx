import { type ReactNode, useState } from 'react';
import type { Gravacao, Item } from '../../casa/gravacao.ts';
import { type Dia, hojeNoAparelho } from '../../regras/dias.ts';
import { centavosDe, paraEditar } from '../../regras/dinheiro.ts';
import type { Fatura } from '../../regras/faturas.ts';
import type { Casa, Compra, Lancamento } from '../../regras/modelos.ts';
import type { Sugestao } from '../../regras/sugestaoDeCategoria.ts';
import { iguais, validarLancamento } from '../../regras/validacao.ts';
import { BotaoDaSugestao } from '../comum/BotaoDaSugestao.tsx';
import { CampoDeData, CampoDoValor, Escolha, Marca, STATUS } from '../comum/campos.tsx';
import { dataValida } from '../comum/datas.ts';
import { textoDoErro } from '../comum/mensagens.ts';
import type { Nomes } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { useEnvio } from '../comum/useEnvio.ts';
import { reais } from '../formatos.ts';
import { type SugestaoNaTela, sugestoesPara } from './sugestoes.ts';
import { FaixaDeSugestoes } from './Sugestoes.tsx';
import { SO_A_DATA_DA_FATURA, textoDaProjecao, textoDasDatas, textoDoItem, textoDoValor } from './textos.ts';

type Props = {
  fatura: Fatura;
  casa: Casa;
  nomes: Nomes;
  sugestao: Sugestao;
  /** Os ids das compras que esperam o servidor com a categoria aceita. */
  gravando: ReadonlySet<string>;
  hoje: Dia;
  gravacao: Gravacao;
  avisar: (erro: string) => void;
  aoAbrirCompra: (compra: Compra) => void;
  /** Grava em cada compra a categoria sugerida para ela. O painel continua aberto. */
  aoAceitar: (sugestoes: SugestaoNaTela[]) => void;
  /** A fatura voltou às compras, e o valor do banco que ela tinha foi apagado. */
  aoVoltar: (gravada: Item) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/**
 * A fatura de um cartão: o valor, a data, o status e as compras do ciclo, que se abrem por cima. O valor começa
 * na soma das compras, e trocá-lo pelo do banco grava a fatura, que daí em diante fica com ele. Quando a soma já é o
 * valor do banco, a marca a confirma. Os campos seguem a fatura enquanto o casal não mexe neles: a compra editada por
 * cima muda o valor à vista.
 */
export function PainelDaFatura(props: Props) {
  const { fatura, casa, nomes, sugestao, gravando, hoje, gravacao, avisar } = props;
  const { aoAbrirCompra, aoAceitar, aoVoltar, aoFechar, children } = props;
  const { lancamento: atual, gravada } = fatura;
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
  const projecao = textoDaProjecao(fatura);
  // O valor trocado já grava a fatura, e a gravada já tem o do banco.
  const confirma = gravada === null && status === 'previsto' && vale && 0 - centavos === atual.valorCentavos;
  // O crédito é de uma compra que está noutra fatura, e a sugestão aparece lá.
  const doCiclo = fatura.itens.filter((i) => i.situacao !== 'credito').map((i): Item => ({ parte: 'compras', valor: i.compra }));
  const sugestoes = sugestoesPara(doCiclo, sugestao, nomes);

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

  return (
    <Painel
      titulo={fatura.derivada.descricao}
      ocupado={enviando !== null}
      foraFecha={valorEditado === null && dataEditada === null && statusEscolhido === null && !doBanco}
      aoFechar={aoFechar}
      aoEnviar={salvar}
    >
      <p>{textoDasDatas(fatura, nomes, hoje)}</p>
      <fieldset className="campos" disabled={enviando !== null}>
        <CampoDoValor
          valor={valor}
          invalido={valor.trim() !== '' && centavos === null}
          dica={
            <>
              {textoDoValor(fatura)}
              {projecao && <span className="projecao">{projecao}</span>}
            </>
          }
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
      {fatura.itens.length === 0 && <p>Nenhuma compra lançada nesta fatura.</p>}
      <FaixaDeSugestoes sugestoes={sugestoes} gravando={gravando} disabled={enviando !== null} aoAceitar={aoAceitar} />
      <ul className="compras">
        {fatura.itens.map((item) => {
          const daCompra = item.situacao === 'credito' ? undefined : sugestoes.get(item.compra.id);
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
        })}
      </ul>
      <p role="alert" className="erro">
        {erro}
      </p>
      <footer className="acoes">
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
      </footer>
      {children}
    </Painel>
  );
}
