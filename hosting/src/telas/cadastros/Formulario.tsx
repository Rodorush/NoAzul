import { useState } from 'react';
import type { Gravacao } from '../../casa/gravacao.ts';
import {
  type Banco,
  BANCOS_DO_CADASTRO,
  type Cadastro,
  type Cadastros,
  DIA_MAX,
  DIA_MIN,
  fechaEmDiaUtil,
  finaisDigitados,
  NOME_COMPLETO_MAX,
  NOME_DO_BANCO,
  NOME_MAX,
  validarCadastro,
} from '../../regras/cadastros.ts';
import type { ContaNaConferencia } from '../../regras/conferencia.ts';
import { CampoDeTexto, Escolha, Marca, Selecao } from '../comum/campos.tsx';
import { type Alvo, textoDoErroDoCadastro, textoSumiu } from '../comum/mensagens.ts';
import { Painel } from '../comum/Painel.tsx';
import { Rodape } from '../comum/Rodape.tsx';
import { useEnvio } from '../comum/useEnvio.ts';
import { reais } from '../formatos.ts';
import {
  acharCadastro,
  bancoDos,
  cadastroDe,
  type Campos,
  camposDe,
  camposNovos,
  contasDeDebito,
  contasMaes,
  diaDigitado,
  limiteValido,
  maes,
  maeEscolhida,
  mudaAFatura,
  noFluxo,
  type Parte,
  podeSalvar,
  titulares,
} from './formulario.ts';
import { TEXTO_DO_TIPO, TITULO_DO_NOVO } from './textos.ts';

const ALVO: Alvo = { parte: 'cadastro' };

type Props = {
  parte: Parte;
  /** O id do documento. O novo já nasce com ele, para salvar de novo não criar outro. */
  id: string;
  /** O cadastro como estava ao abrir, ou `null` num novo. */
  aoAbrir: Cadastro | null;
  casa: Cadastros;
  /** O saldo da conta, se ela está fora do fluxo de caixa. A do fluxo se confere lá. */
  saldo?: ContaNaConferencia;
  gravacao: Gravacao;
  avisar: (erro: string) => void;
  /** Abre a conferência da conta por cima do formulário, que fica como está. Só a conta com [saldo] a tem. */
  aoConferir?: () => void;
  /** Chamado com o cadastro quando o servidor confirma que o salvou, mesmo com o painel já fechado. */
  aoSalvo?: (cadastro: Cadastro) => void;
  aoFechar: () => void;
};

/**
 * O formulário de criar, editar e arquivar um cadastro, como o do app. Arquivar e restaurar gravam só isso, sem o
 * que foi digitado.
 */
export function Formulario({ parte, id, aoAbrir, casa, saldo, gravacao, avisar, aoConferir, aoSalvo, aoFechar }: Props) {
  const novo = aoAbrir === null;
  const [campos, setCampos] = useState<Campos>(() => (aoAbrir ? camposDe(aoAbrir) : camposNovos(casa)));
  const { enviando, erro, incerto, recusar, enviar } = useEnvio(avisar, aoFechar);

  const naCasa = acharCadastro(casa, parte, id);
  const sumiu = enviando === null && !novo && naCasa === null;
  // O botão é o de quando o formulário abriu: tocar de novo, sem saber se valeu, não desfaz.
  const arquivar = !aoAbrir?.valor.arquivada;
  const acao = arquivar ? 'arquivar' : 'restaurar';

  const salvar = () => {
    if (sumiu || !podeSalvar(parte, campos)) return;
    const cadastro = cadastroDe(parte, campos, id, naCasa, casa);
    const erro = validarCadastro(cadastro, casa);
    if (erro !== null) return recusar(textoDoErroDoCadastro(erro));
    enviar('salvar', ALVO, () => gravacao.cadastrar(cadastro, novo), () => aoSalvo?.(cadastro));
  };

  const trocarArquivamento = () => {
    if (naCasa === null) return;
    const cadastro = { ...naCasa, valor: { ...naCasa.valor, arquivada: arquivar } } as Cadastro;
    const erro = validarCadastro(cadastro, casa);
    if (erro !== null) return recusar(textoDoErroDoCadastro(erro));
    enviar(acao, ALVO, () => gravacao.arquivar(cadastro));
  };

  const comuns = {
    campos,
    casa,
    aoAbrir,
    // Sem saber se a primeira tentativa gravou, a conta nova pode já existir, e o tipo dela não muda mais.
    criado: !novo || incerto,
    mudar: (mudanca: Partial<Campos>) => setCampos((c) => ({ ...c, ...mudanca })),
  };
  const tamanho = campos.nome.trim().length;

  return (
    <Painel titulo={aoAbrir?.valor.nome ?? TITULO_DO_NOVO[parte]} ocupado={enviando !== null} aoFechar={aoFechar} aoEnviar={salvar}>
      <fieldset className="campos" disabled={enviando !== null}>
        <CampoDeTexto
          rotulo="Nome"
          autoCapitalize="sentences"
          foco={novo}
          valor={campos.nome}
          invalido={tamanho > NOME_MAX}
          dica={tamanho > NOME_MAX ? textoDoErroDoCadastro('nomeLongo') : `${tamanho}/${NOME_MAX}`}
          aoMudar={(nome) => comuns.mudar({ nome })}
        />
        {parte === 'pessoas' && <CamposDaPessoa {...comuns} />}
        {parte === 'contas' && <CamposDaConta {...comuns} />}
        {parte === 'cartoes' && <CamposDoCartao {...comuns} naCasa={naCasa} />}
        {parte === 'categorias' && <CamposDaCategoria {...comuns} id={id} />}
        {!novo && saldo !== undefined && (
          <div className="saldoDaConta">
            {saldo.esperadoNoBanco === null ? (
              <p>Esta conta ainda não foi conferida.</p>
            ) : (
              <p>
                Saldo pelo app: <span className="numero">{reais(saldo.esperadoNoBanco)}</span>
              </p>
            )}
            <button type="button" className="discreto" aria-haspopup="dialog" onClick={aoConferir}>
              Conferir saldo
            </button>
          </div>
        )}
      </fieldset>
      <Rodape erro={sumiu ? textoSumiu(ALVO) : erro}>
        {!novo && !sumiu && (
          <button type="button" className="discreto apagar" disabled={enviando !== null} onClick={trocarArquivamento}>
            {enviando === acao ? (arquivar ? 'Arquivando…' : 'Restaurando…') : arquivar ? 'Arquivar' : 'Restaurar'}
          </button>
        )}
        <button type="button" className="discreto" disabled={enviando !== null} onClick={aoFechar}>
          Cancelar
        </button>
        <button type="submit" disabled={enviando !== null || sumiu || !podeSalvar(parte, campos)}>
          {enviando === 'salvar' ? 'Salvando…' : 'Salvar'}
        </button>
      </Rodape>
    </Painel>
  );
}

type PropsDaParte = {
  campos: Campos;
  casa: Cadastros;
  aoAbrir: Cadastro | null;
  /** Se o cadastro já existe, ou pode existir. */
  criado: boolean;
  mudar: (mudanca: Partial<Campos>) => void;
};

function CamposDaPessoa({ campos, mudar }: PropsDaParte) {
  const longo = campos.nomeCompleto.trim().length > NOME_COMPLETO_MAX;
  return (
    <CampoDeTexto
      rotulo="Nome completo (opcional)"
      autoCapitalize="words"
      valor={campos.nomeCompleto}
      invalido={longo}
      dica={
        longo
          ? textoDoErroDoCadastro('nomeCompletoLongo')
          : 'Como nos avisos do banco. Com ele, o Pix entre contas da casa vira transferência.'
      }
      aoMudar={(nomeCompleto) => mudar({ nomeCompleto })}
    />
  );
}

function CamposDaConta({ campos, casa, aoAbrir, criado, mudar }: PropsDaParte) {
  const contas = contasMaes(casa, aoAbrir?.parte === 'contas' ? aoAbrir.valor.mae : null);
  return (
    <>
      <div className="campo">
        <Escolha rotulo="Tipo" valor={campos.tipo} opcoes={TEXTO_DO_TIPO} disabled={criado} aoMudar={(tipo) => mudar({ tipo })} />
        {criado && <small>O tipo não muda depois de criada.</small>}
      </div>
      {campos.tipo === 'investimento' && contas.length > 0 && (
        <Selecao
          rotulo="Subconta de"
          valor={campos.contaMae}
          opcoes={contas}
          vazio="Nenhuma"
          opcional
          dica="A conta corrente em que ela fica, como a caixinha dentro da conta do banco. O saldo continua à parte."
          aoMudar={(contaMae) => mudar({ contaMae })}
        />
      )}
      {maeEscolhida(campos) !== null && (
        <Marca
          rotulo="Recebe o cashback"
          valor={campos.recebeCashback}
          dica="O cashback que o banco avisa entra nesta subconta, e não na conta corrente."
          aoMudar={(recebeCashback) => mudar({ recebeCashback })}
        />
      )}
      <Marca
        rotulo="Fluxo de caixa"
        valor={noFluxo(campos)}
        dica="O saldo desta conta entra no fluxo de caixa."
        aoMudar={(fluxoDeCaixa) => mudar({ fluxoDeCaixa })}
      />
      <Titular campos={campos} casa={casa} aoAbrir={aoAbrir} mudar={mudar} />
      <SelecaoDoBanco campos={campos} casa={casa} mudar={mudar} />
      {campos.tipo === 'caixa' && (
        <CampoDoLimite
          rotulo="Cheque especial (opcional)"
          valor={campos.chequeEspecial}
          dica="Até quanto o banco cobre a conta negativa. É crédito, e não entra no saldo."
          aoMudar={(chequeEspecial) => mudar({ chequeEspecial })}
        />
      )}
    </>
  );
}

function CamposDoCartao({ campos, casa, aoAbrir, naCasa, mudar }: PropsDaParte & { naCasa: Cadastro | null }) {
  const contaAoAbrir = aoAbrir?.parte === 'cartoes' ? aoAbrir.valor.contaDebito : null;
  const finaisInvalidos = finaisDigitados(campos.finais) === null;
  return (
    <>
      <Titular campos={campos} casa={casa} aoAbrir={aoAbrir} mudar={mudar} />
      <Selecao
        rotulo="Débito da fatura"
        valor={campos.contaDebito}
        opcoes={contasDeDebito(casa, contaAoAbrir)}
        vazio="Escolha a conta"
        aoMudar={(contaDebito) => mudar({ contaDebito })}
      />
      <CampoDoDia rotulo="Dia do fechamento" valor={campos.diaFechamento} aoMudar={(diaFechamento) => mudar({ diaFechamento })} />
      <CampoDoDia rotulo="Dia do vencimento" valor={campos.diaVencimento} aoMudar={(diaVencimento) => mudar({ diaVencimento })} />
      {/* A fatura de cada compra sai dos dias e do banco de agora do cartão, e não dos que valiam no dia dela. */}
      {mudaAFatura(campos, naCasa) && (
        <p className="negativo">
          Com essa mudança, as compras antigas deste cartão também mudam de fatura, e uma fatura já paga pode ser descontada de
          novo. Depois de salvar, confira as faturas no fluxo de caixa.
        </p>
      )}
      <SelecaoDoBanco campos={campos} casa={casa} mudar={mudar} doCartao />
      <CampoDeTexto
        rotulo="Finais do cartão"
        // O teclado de números do iPhone só tem a vírgula neste modo.
        inputMode="decimal"
        valor={campos.finais}
        invalido={finaisInvalidos}
        dica={
          finaisInvalidos
            ? 'Cada final tem 4 dígitos, separados por vírgula.'
            : 'Os 4 últimos dígitos de cada cartão desta fatura, como o físico e o virtual. Exemplo: 0001, 5678'
        }
        aoMudar={(finais) => mudar({ finais })}
      />
      <CampoDoLimite
        rotulo="Limite do cartão (opcional)"
        valor={campos.limite}
        dica="O limite total que o banco dá. A fatura diz quanto dele já foi usado e quanto resta."
        aoMudar={(limite) => mudar({ limite })}
      />
    </>
  );
}

/** A categoria muda de nível quando o casal quiser: o que aponta para ela vai junto. */
function CamposDaCategoria({ campos, casa, aoAbrir, id, mudar }: PropsDaParte & { id: string }) {
  return (
    <Selecao
      rotulo="Dentro de"
      valor={campos.mae}
      opcoes={maes(casa, id, aoAbrir?.parte === 'categorias' ? aoAbrir.valor.mae : null)}
      vazio="Nenhuma: é uma categoria"
      opcional
      aoMudar={(mae) => mudar({ mae })}
    />
  );
}

type PropsDoCampo = Pick<PropsDaParte, 'campos' | 'casa' | 'mudar'>;

function Titular({ campos, casa, aoAbrir, mudar }: PropsDoCampo & { aoAbrir: Cadastro | null }) {
  const titularAoAbrir = aoAbrir && 'titular' in aoAbrir.valor ? aoAbrir.valor.titular : null;
  return (
    <Selecao
      rotulo="Titular"
      valor={campos.titular}
      opcoes={titulares(casa, titularAoAbrir)}
      vazio="Escolha o titular"
      aoMudar={(titular) => mudar({ titular })}
    />
  );
}

const BANCOS = BANCOS_DO_CADASTRO.map((id) => ({ id, nome: NOME_DO_BANCO[id] }));

/** O banco da conta ou do cartão. No cartão, a dica diz também quando a fatura dele só fecha em dia útil. */
function SelecaoDoBanco({ campos, casa, mudar, doCartao = false }: PropsDoCampo & { doCartao?: boolean }) {
  const banco = bancoDos(campos, casa);
  const diaUtil = doCartao && fechaEmDiaUtil(banco || null);
  return (
    <Selecao
      rotulo="Banco"
      valor={banco}
      opcoes={BANCOS}
      vazio="Nenhum"
      opcional
      dica={`É por ele que o aviso do banco acha onde cair.${diaUtil ? ' A fatura deste banco só fecha em dia útil.' : ''}`}
      aoMudar={(escolhido) => mudar({ banco: escolhido as Banco | '' })}
    />
  );
}

/** Um valor em reais que pode ficar vazio. */
function CampoDoLimite({ rotulo, valor, dica, aoMudar }: { rotulo: string; valor: string; dica: string; aoMudar: (valor: string) => void }) {
  const invalido = !limiteValido(valor);
  return (
    <CampoDeTexto
      rotulo={rotulo}
      inputMode="decimal"
      valor={valor}
      invalido={invalido}
      dica={invalido ? 'Um valor maior que zero, como 1.234,56. Vazio é sem limite.' : dica}
      aoMudar={aoMudar}
    />
  );
}

function CampoDoDia({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (valor: string) => void }) {
  const invalido = valor.trim() !== '' && diaDigitado(valor) === null;
  return (
    <CampoDeTexto
      rotulo={rotulo}
      inputMode="numeric"
      valor={valor}
      invalido={invalido}
      dica={invalido ? textoDoErroDoCadastro('diaInvalido') : `De ${DIA_MIN} a ${DIA_MAX}.`}
      aoMudar={aoMudar}
    />
  );
}
