import { type ReactNode, useState } from 'react';
import type { Gravacao } from '../../casa/gravacao.ts';
import {
  type Conferencia,
  type ContaNaConferencia,
  conferenciaDe,
  diferenca,
  diferencaTotal,
  novaAncora,
  novasAncoras,
  type Saldos,
} from '../../regras/conferencia.ts';
import { hojeNoAparelho } from '../../regras/dias.ts';
import { centavosComSinalDe, trocarSinal } from '../../regras/dinheiro.ts';
import type { Conta, Lancamento } from '../../regras/modelos.ts';
import type { Movimento } from '../../regras/saldoProjetado.ts';
import { CampoDeTexto } from '../comum/campos.tsx';
import { type Alvo, textoSumiu } from '../comum/mensagens.ts';
import { Painel } from '../comum/Painel.tsx';
import { useEnvio } from '../comum/useEnvio.ts';
import { diaEMes, reais } from '../formatos.ts';
import { textoDaDiferenca, textoDaDiferencaTotal, textoDoEsperado } from './textos.ts';

const DO_SALDO: Alvo = { parte: 'saldo' };

type Props = {
  /** A conta que se confere, ou `null` para todas. */
  conta: Conta | null;
  conferencia: Conferencia;
  movimento: Movimento;
  gravacao: Gravacao;
  avisar: (erro: string) => void;
  /** Abre por cima um lançamento sem conta, para ele ganhar uma. O saldo digitado fica. */
  aoAbrir: (lancamento: Lancamento) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/**
 * A conferência dos saldos: o casal digita o saldo de cada conta do fluxo de caixa como o banco mostra e vê,
 * antes de gravar, a diferença para o que se espera. A de todas as contas só salva com todos os campos
 * preenchidos. A de uma só deixa as outras como estão e mostra os realizados sem conta: o que é dela já está no
 * saldo do banco e segue no total até ganhar a conta. Essa lista avisa e não trava o Salvar.
 */
export function PainelDaConferencia({ conta, conferencia, movimento, gravacao, avisar, aoAbrir, aoFechar, children }: Props) {
  // O texto digitado em cada conta, pelo id.
  const [textos, setTextos] = useState<Readonly<Record<string, string>>>({});
  const { enviando, erro, enviar } = useEnvio(avisar, aoFechar);

  const contas = conta === null ? conferencia.contas : conferencia.contas.filter((c) => c.conta.id === conta.id);
  const saldos = saldosDe(contas, textos);
  const completo = contas.length > 0 && saldos.size === contas.length;
  const sumiu = conta !== null && contas.length === 0 && enviando === null;
  const doTotal = conta === null ? diferencaTotal(conferencia, saldos) : null;
  const algumaDiferenca = [doTotal, ...contas.map((c) => diferencaDe(c, saldos))].some((d) => d !== null && d !== 0);
  const { total, semConta, realizadosSemConta } = conferencia;

  const salvar = () => {
    if (!completo) return;
    // O dia pode ter virado com o painel aberto.
    const agora = conferenciaDe(movimento, hojeNoAparelho());
    const novas =
      conta === null
        ? novasAncoras(agora, saldos)
        : agora.contas.filter((c) => c.conta.id === conta.id).map((c) => novaAncora(agora, c, saldos.get(conta.id) ?? 0));
    if (novas !== null) enviar('salvar', DO_SALDO, () => gravacao.conferir(novas));
  };

  return (
    <Painel
      titulo={conta === null ? 'Conferir os saldos' : `Conferir ${conta.nome}`}
      ocupado={enviando !== null}
      foraFecha={Object.values(textos).every((texto) => texto.trim() === '')}
      aoFechar={aoFechar}
      aoEnviar={salvar}
    >
      {!sumiu && <p>{instrucao(conta, contas.length)}</p>}
      <fieldset className="campos" disabled={enviando !== null}>
        {contas.map((c, i) => (
          <CampoDoSaldo
            key={c.conta.id}
            conta={c}
            texto={textos[c.conta.id] ?? ''}
            foco={i === 0}
            aoMudar={(texto) => setTextos((atuais) => ({ ...atuais, [c.conta.id]: texto }))}
          />
        ))}
      </fieldset>
      {conta === null && total !== null && (
        <div>
          {semConta !== 0 && <p>Sem conta, desde a última conferência de todas: <span className="numero">{reais(semConta)}</span></p>}
          <p>Total pelo app: <span className="numero">{reais(total)}</span></p>
          {doTotal !== null && <p className={doTotal === 0 ? undefined : 'negativo'}>{textoDaDiferencaTotal(doTotal)}</p>}
        </div>
      )}
      {algumaDiferenca && (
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
              <li key={l.id} onClick={() => enviando === null && aoAbrir(l)}>
                <div>
                  <button type="button" className="abrir" aria-haspopup="dialog">
                    {l.descricao}
                  </button>
                  <small>{diaEMes(l.data)}</small>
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

type PropsDoSaldo = { conta: ContaNaConferencia; texto: string; foco: boolean; aoMudar: (texto: string) => void };

/** O saldo de uma conta no banco. Embaixo, o que se espera e, depois de digitar, a diferença. */
function CampoDoSaldo({ conta, texto, foco, aoMudar }: PropsDoSaldo) {
  const saldo = centavosComSinalDe(texto);
  const invalido = texto.trim() !== '' && saldo === null;
  const sobra = saldo === null ? null : diferenca(conta, saldo);
  return (
    <CampoDeTexto
      rotulo={conta.conta.nome}
      inputMode="decimal"
      valor={texto}
      invalido={invalido}
      foco={foco}
      aoMudar={aoMudar}
      dica={
        <>
          {invalido ? 'Exemplo: 1.234,56, ou -50,00 no negativo' : textoDoEsperado(conta)}
          {sobra !== null && <span className={sobra === 0 ? 'diferenca' : 'diferenca negativo'}>{textoDaDiferenca(sobra)}</span>}
        </>
      }
      botao={
        // Nem todo teclado de celular tem o "-". O do computador tem, e o Tab vai direto ao próximo saldo.
        <button
          type="button"
          className="discreto"
          tabIndex={-1}
          aria-label={`Trocar o sinal do saldo: ${conta.conta.nome}`}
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
  if (conta !== null) return 'Digite o saldo da conta como o app do banco mostra agora. As outras contas ficam como estão.';
  // Os cadastros ainda não têm tela aqui.
  if (quantas === 0) return 'Nenhuma conta está no fluxo de caixa. Marque uma em Cadastros, no app.';
  return 'Digite o saldo de cada conta como o app do banco mostra agora. Todas entram, e a conta zerada vai com 0.';
}

/** Os saldos já digitados. O campo vazio e o que não é um valor ficam de fora. */
function saldosDe(contas: readonly ContaNaConferencia[], textos: Readonly<Record<string, string>>): Saldos {
  const saldos = new Map<string, number>();
  for (const { conta } of contas) {
    const saldo = centavosComSinalDe(textos[conta.id] ?? '');
    if (saldo !== null) saldos.set(conta.id, saldo);
  }
  return saldos;
}

function diferencaDe(conta: ContaNaConferencia, saldos: Saldos): number | null {
  const saldo = saldos.get(conta.conta.id);
  return saldo === undefined ? null : diferenca(conta, saldo);
}
