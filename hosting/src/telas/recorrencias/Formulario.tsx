import { useState } from 'react';
import type { Gravacao } from '../../casa/gravacao.ts';
import { hojeNoAparelho } from '../../regras/dias.ts';
import { centavosDe } from '../../regras/dinheiro.ts';
import type { Casa, Recorrencia } from '../../regras/modelos.ts';
import { validarRecorrencia } from '../../regras/recorrencias.ts';
import { CampoDaDescricao, CampoDeData, CampoDeTexto, CampoDoValor, Escolha, Selecao, ValorConfirmado } from '../comum/campos.tsx';
import { dataValida } from '../comum/datas.ts';
import { type Alvo, textoDoErroDaRecorrencia, textoSumiu } from '../comum/mensagens.ts';
import { opcoesDeCategoria, opcoesDeConta, opcoesDeTransferencia } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { useEnvio } from '../comum/useEnvio.ts';
import { diaDaSemana } from '../formatos.ts';
import { type Campos, CAMPOS_NOVOS, camposDe, comNatureza, diaDigitado, podeSalvar, recorrenciaDe } from './formulario.ts';
import { TEXTO_DA_REGRA } from './textos.ts';

const ALVO: Alvo = { parte: 'recorrencia' };
const NATUREZAS = { despesa: 'Despesa', receita: 'Receita', transferencia: 'Transferência' };

type Props = {
  /** O id do documento. A nova já nasce com ele, para salvar de novo não criar outra. */
  id: string;
  /** A recorrência como estava ao abrir, ou `null` numa nova. */
  aoAbrir: Recorrencia | null;
  casa: Casa;
  gravacao: Gravacao;
  avisar: (erro: string) => void;
  aoFechar: () => void;
};

/**
 * O formulário de criar, editar e arquivar uma recorrência, como o do app. Arquivar e reativar gravam só isso, sem o
 * que foi digitado.
 */
export function Formulario({ id, aoAbrir, casa, gravacao, avisar, aoFechar }: Props) {
  const novo = aoAbrir === null;
  const [campos, setCampos] = useState<Campos>(() => ({
    ...(aoAbrir ? camposDe(aoAbrir) : CAMPOS_NOVOS),
    // A que passa a ser de semanas começa hoje, até o casal escolher outro dia.
    inicio: aoAbrir?.inicio ?? hojeNoAparelho(),
  }));
  const { enviando, erro, recusar, enviar } = useEnvio(avisar, aoFechar);

  const mudar = (mudanca: Partial<Campos>) => setCampos((c) => ({ ...c, ...mudanca }));

  const naCasa = casa.recorrencias.find((r) => r.id === id) ?? null;
  const sumiu = enviando === null && !novo && naCasa === null;
  // A conta da despesa e da receita vira a origem da transferência: arquivada, ela também continua entre as opções.
  const pontas = aoAbrir ? comNatureza(camposDe(aoAbrir), 'transferencia') : null;
  // O botão é o de quando o formulário abriu: tocar de novo, sem saber se valeu, não desfaz.
  const arquivar = !aoAbrir?.arquivada;
  const acao = arquivar ? 'arquivar' : 'reativar';

  const salvar = () => {
    if (sumiu || !podeSalvar(campos)) return;
    const recorrencia = recorrenciaDe(campos, id, casa.contas, naCasa);
    const erro = validarRecorrencia(recorrencia, casa, naCasa);
    if (erro !== null) return recusar(textoDoErroDaRecorrencia(erro, campos));
    enviar('salvar', ALVO, () => gravacao.salvarRecorrencia(recorrencia, novo, hojeNoAparelho()));
  };

  const trocarArquivamento = () => enviar(acao, ALVO, () => gravacao.arquivarRecorrencia(id, arquivar, hojeNoAparelho()));

  return (
    <Painel titulo={aoAbrir?.descricao ?? 'Nova recorrência'} ocupado={enviando !== null} aoFechar={aoFechar} aoEnviar={salvar}>
      <p className="fraco">
        {novo
          ? 'O previsto nasce no fluxo de caixa até o fim do mês que vem, de hoje em diante.'
          : 'A mudança vale também para o previsto já nascido que ninguém editou, e arquivar o apaga.'}
      </p>
      <fieldset className="campos" disabled={enviando !== null}>
        <Escolha rotulo="Tipo" valor={campos.natureza} opcoes={NATUREZAS} aoMudar={(natureza) => setCampos((c) => comNatureza(c, natureza))} />
        <CampoDoValor
          valor={campos.valor}
          foco={novo}
          invalido={campos.valor.trim() !== '' && centavosDe(campos.valor) === null}
          aoMudar={(valor) => mudar({ valor })}
        />
        <ValorConfirmado valor={campos.valorConfirmado} aoMudar={(valorConfirmado) => mudar({ valorConfirmado })} />
        <CampoDaDescricao valor={campos.descricao} aoMudar={(descricao) => mudar({ descricao })} />
        <Escolha rotulo="Repete" valor={campos.regra} opcoes={TEXTO_DA_REGRA} aoMudar={(regra) => mudar({ regra })} />
        <CampoDoDia campos={campos} aoMudar={(dia) => mudar({ dia })} />
        {campos.regra === 'semanas' && (
          <CampoDeData
            rotulo="A partir de"
            valor={campos.inicio}
            dica={dataValida(campos.inicio) && `Sempre no mesmo dia da semana: ${diaDaSemana(campos.inicio)}.`}
            aoMudar={(inicio) => mudar({ inicio })}
          />
        )}
        {campos.natureza === 'transferencia' ? (
          <>
            <Selecao
              rotulo="De"
              valor={campos.de}
              opcoes={opcoesDeTransferencia(casa.contas, pontas?.de || null)}
              vazio="Escolha a conta"
              aoMudar={(de) => mudar({ de })}
            />
            <Selecao
              rotulo="Para"
              valor={campos.para}
              opcoes={opcoesDeTransferencia(casa.contas, pontas?.para || null)}
              vazio="Escolha a conta"
              aoMudar={(para) => mudar({ para })}
            />
          </>
        ) : (
          <>
            <Selecao
              rotulo="Conta"
              valor={campos.conta}
              opcoes={opcoesDeConta(casa.contas, aoAbrir?.conta ?? null)}
              vazio="Sem conta"
              opcional
              aoMudar={(conta) => mudar({ conta })}
            />
            <Selecao
              rotulo="Categoria"
              valor={campos.categoria}
              opcoes={opcoesDeCategoria(casa.categorias, aoAbrir?.categoria ?? null)}
              vazio="Sem categoria"
              opcional
              aoMudar={(categoria) => mudar({ categoria })}
            />
          </>
        )}
      </fieldset>
      <p role="alert" className="erro">
        {sumiu ? textoSumiu(ALVO) : erro}
      </p>
      <footer className="acoes">
        {!novo && !sumiu && (
          <button type="button" className="discreto apagar" disabled={enviando !== null} onClick={trocarArquivamento}>
            {enviando === acao ? (arquivar ? 'Arquivando…' : 'Reativando…') : arquivar ? 'Arquivar' : 'Reativar'}
          </button>
        )}
        <button type="button" className="discreto" disabled={enviando !== null} onClick={aoFechar}>
          Cancelar
        </button>
        <button type="submit" disabled={enviando !== null || sumiu || !podeSalvar(campos)}>
          {enviando === 'salvar' ? 'Salvando…' : 'Salvar'}
        </button>
      </footer>
    </Painel>
  );
}

const ROTULO_DO_DIA: Record<Recorrencia['regra'], string> = {
  fixo: 'Dia do mês',
  util: 'Qual dia útil',
  semanas: 'A cada quantas semanas',
};

const DICA_DO_DIA: Record<Recorrencia['regra'], string> = {
  fixo: 'No mês mais curto, vale o último dia.',
  util: 'De segunda a sexta, sem feriado nacional, Carnaval, Sexta-feira Santa e Corpus Christi. No mês com menos, vale o último.',
  semanas: 'Com 1, toda semana. Com 2, semana sim, semana não.',
};

function CampoDoDia({ campos, aoMudar }: { campos: Campos; aoMudar: (dia: string) => void }) {
  const { dia, regra } = campos;
  const invalido = dia.trim() !== '' && diaDigitado(campos) === null;
  return (
    <CampoDeTexto
      rotulo={ROTULO_DO_DIA[regra]}
      inputMode="numeric"
      valor={dia}
      invalido={invalido}
      dica={invalido ? textoDoErroDaRecorrencia('diaInvalido', campos) : DICA_DO_DIA[regra]}
      aoMudar={aoMudar}
    />
  );
}
