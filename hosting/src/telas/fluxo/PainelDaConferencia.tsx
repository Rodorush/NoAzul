import { type ReactNode, useState } from 'react';
import type { Gravacao } from '../../casa/gravacao.ts';
import {
  type Conferencia,
  type ContaNaConferencia,
  diferenca,
  diferencaTotal,
  novaAncora,
  novasAncoras,
  type Saldos,
} from '../../regras/conferencia.ts';
import { type Dia, hojeNoAparelho } from '../../regras/dias.ts';
import { centavosComSinalDe, paraEditarSaldo, trocarSinal } from '../../regras/dinheiro.ts';
import type { Conta, Lancamento } from '../../regras/modelos.ts';
import { CampoDeTexto } from '../comum/campos.tsx';
import { type Alvo, textoSumiu } from '../comum/mensagens.ts';
import { marcaDoPush, type Nomes } from '../comum/opcoes.ts';
import { Painel } from '../comum/Painel.tsx';
import { useEnvio } from '../comum/useEnvio.ts';
import { diaEMes, reais } from '../formatos.ts';
import { textoDaDiferenca, textoDaDiferencaTotal } from './textos.ts';

const DO_SALDO: Alvo = { parte: 'saldo' };

type Props = {
  /** A conta que se confere, ou `null` para todas. */
  conta: Conta | null;
  conferencia: Conferencia;
  nomes: Nomes;
  /** A conferência de novo, no dia do Salvar, que pode não ser mais o da abertura. */
  conferirEm: (hoje: Dia) => Conferencia;
  gravacao: Gravacao;
  avisar: (erro: string) => void;
  /** Abre por cima um lançamento sem conta, para ele ganhar uma. O saldo digitado fica. Na conta fora do fluxo, não há nenhum. */
  aoAbrir?: (lancamento: Lancamento) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children?: ReactNode;
};

/**
 * A conferência dos saldos: cada campo já vem com o que se espera no banco, e o casal muda só os que o banco
 * mostra diferentes. Antes de gravar, ele vê a diferença. A de todas as contas grava todas e só salva com todos os
 * campos preenchidos: a conta que nunca foi conferida vem vazia. A de uma só deixa as outras como estão e mostra os
 * realizados sem conta: o que é dela já está no saldo do banco e segue no total até ganhar a conta. Essa lista avisa e
 * não trava o Salvar. Na conta fora do fluxo de caixa, a diferença não se explica pelo que falta lançar.
 */
export function PainelDaConferencia({ conta, conferencia, nomes, conferirEm, gravacao, avisar, aoAbrir, aoFechar, children }: Props) {
  // O texto digitado em cada conta, pelo id. A que não está aqui segue o que se espera, mesmo que mude.
  const [textos, setTextos] = useState<Textos>({});
  const { enviando, erro, enviar } = useEnvio(avisar, aoFechar);

  const contas = conta === null ? conferencia.contas : conferencia.contas.filter((c) => c.conta.id === conta.id);
  const saldos = saldosDe(contas, textos);
  const completo = contas.length > 0 && saldos.size === contas.length;
  const sumiu = conta !== null && contas.length === 0 && enviando === null;
  const doTotal = textoDaDiferencaTotal(conta === null ? diferencaTotal(conferencia, saldos) : null);
  const algumaDiferenca = doTotal !== null || contas.some((c) => textoDaDiferenca(diferencaDe(c, saldos)) !== null);
  const { total, semConta, realizadosSemConta } = conferencia;

  const daConta = (agora: Conferencia, id: string) =>
    agora.contas
      .filter((c) => c.conta.id === id)
      .map((c) => novaAncora(agora, c, saldosDe([c], textos).get(id) ?? 0));

  const salvar = () => {
    if (!completo) return;
    // O dia pode ter virado com o painel aberto.
    const agora = conferirEm(hojeNoAparelho());
    const novas = conta === null ? novasAncoras(agora, saldosDe(agora.contas, textos)) : daConta(agora, conta.id);
    if (novas !== null) enviar('salvar', DO_SALDO, () => gravacao.conferir(novas));
  };

  return (
    <Painel
      titulo={conta === null ? 'Conferir os saldos' : `Conferir ${nomes.conta(conta.id)}`}
      ocupado={enviando !== null}
      foraFecha={contas.every((c) => textoNoCampo(c, textos).trim() === textoNoCampo(c, {}))}
      aoFechar={aoFechar}
      aoEnviar={salvar}
    >
      {!sumiu && <p>{instrucao(conta, contas.length)}</p>}
      <fieldset className="campos" disabled={enviando !== null}>
        {contas.map((c, i) => (
          <CampoDoSaldo
            key={c.conta.id}
            conta={c}
            nome={nomes.conta(c.conta.id)}
            texto={textoNoCampo(c, textos)}
            foco={i === 0}
            aoMudar={(texto) => setTextos((atuais) => ({ ...atuais, [c.conta.id]: texto }))}
          />
        ))}
      </fieldset>
      {conta === null && total !== null && (
        <div>
          {semConta !== 0 && <p>Sem conta, desde a última conferência de todas: <span className="numero">{reais(semConta)}</span></p>}
          <p>Total pelo app: <span className="numero">{reais(total)}</span></p>
          {doTotal !== null && <p className="negativo">{doTotal}</p>}
        </div>
      )}
      {algumaDiferenca && conta?.fluxoDeCaixa !== false && (
        <p className="fraco">
          A diferença é o que falta lançar ou marcar com ✓.
          {conta === null && semConta !== 0 && ' A diferença de uma conta pode ser um lançamento sem conta: dê a conta a ele.'}
        </p>
      )}
      {conta !== null && !sumiu && realizadosSemConta.length > 0 && (
        <>
          <h3>Lançamentos sem conta</h3>
          <ul className="compras">
            {realizadosSemConta.map((l) => (
              <li key={l.id} onClick={() => enviando === null && aoAbrir?.(l)}>
                <div>
                  <button type="button" className="abrir" aria-haspopup="dialog">
                    {nomes.lugar(l) ?? l.descricao}
                  </button>
                  <small>{nomes.lugar(l) === null ? diaEMes(l.data) : `${diaEMes(l.data)} · ${marcaDoPush(l, nomes)}`}</small>
                </div>
                <span className="numero">{reais(l.valorCentavos)}</span>
              </li>
            ))}
          </ul>
          <p className="fraco">
            Se algum é desta conta, abra-o e dê a conta antes de salvar. Sem ela, ele conta duas vezes no total.
          </p>
        </>
      )}
      <p role="alert" className="erro">
        {sumiu ? textoSumiu(DO_SALDO) : erro}
      </p>
      <footer className="acoes">
        <button type="button" className="discreto" disabled={enviando !== null} onClick={aoFechar}>
          Cancelar
        </button>
        <button type="submit" disabled={enviando !== null || !completo}>
          {enviando === 'salvar' ? 'Salvando…' : 'Salvar'}
        </button>
      </footer>
      {children}
    </Painel>
  );
}

type PropsDoSaldo = { conta: ContaNaConferencia; nome: string; texto: string; foco: boolean; aoMudar: (texto: string) => void };

/**
 * O saldo de uma conta no banco. Embaixo, a diferença para o que se espera, só quando há uma. Ao ganhar o foco, o
 * valor fica todo marcado, e digitar o troca.
 */
function CampoDoSaldo({ conta, nome, texto, foco, aoMudar }: PropsDoSaldo) {
  const saldo = centavosComSinalDe(texto);
  const invalido = texto.trim() !== '' && saldo === null;
  const sobra = textoDaDiferenca(saldo === null ? null : diferenca(conta, saldo));
  const primeira = conta.esperadoNoBanco === null && !invalido;
  const dica = primeira
    ? 'Primeira conferência: o saldo vira o ponto de partida.'
    : saldo === null
      ? 'Exemplo: 1.234,56, ou -50,00 no negativo'
      : sobra && <span className="negativo">{sobra}</span>;
  return (
    <CampoDeTexto
      rotulo={nome}
      inputMode="decimal"
      valor={texto}
      invalido={invalido}
      foco={foco}
      aoMudar={aoMudar}
      doCampo={{ onFocus: (e) => e.target.select() }}
      dica={dica}
      botao={
        // Nem todo teclado de celular tem o "-". O do computador tem, e o Tab vai direto ao próximo saldo.
        <button
          type="button"
          className="discreto"
          tabIndex={-1}
          aria-label={`Trocar o sinal do saldo: ${nome}`}
          // O campo não perde o foco, e o teclado continua aberto.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => aoMudar(trocarSinal(texto))}
        >
          +/−
        </button>
      }
    />
  );
}

function instrucao(conta: Conta | null, quantas: number): string {
  if (conta !== null) {
    return 'O saldo já vem como o app espera. Mude se o banco mostra diferente. As outras contas ficam como estão.';
  }
  if (quantas === 0) return 'Nenhuma conta está no fluxo de caixa. Marque uma em Cadastros.';
  return 'O saldo de cada conta já vem como o app espera. Mude só o que o banco mostra diferente.';
}

type Textos = Readonly<Record<string, string>>;

/** O que o campo da conta mostra: o digitado ou, sem ele, o que se espera. Vazio na que nunca foi conferida. */
function textoNoCampo({ conta, esperadoNoBanco }: ContaNaConferencia, textos: Textos): string {
  return textos[conta.id] ?? (esperadoNoBanco === null ? '' : paraEditarSaldo(esperadoNoBanco));
}

/** Os saldos dos campos. O campo vazio e o que não é um valor ficam de fora. */
function saldosDe(contas: readonly ContaNaConferencia[], textos: Textos): Saldos {
  const saldos = new Map<string, number>();
  for (const c of contas) {
    const saldo = centavosComSinalDe(textoNoCampo(c, textos));
    if (saldo !== null) saldos.set(c.conta.id, saldo);
  }
  return saldos;
}

function diferencaDe(conta: ContaNaConferencia, saldos: Saldos): number | null {
  const saldo = saldos.get(conta.conta.id);
  return saldo === undefined ? null : diferenca(conta, saldo);
}
