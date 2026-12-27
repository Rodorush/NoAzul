import { onAuthStateChanged } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type Firebase, ligarFirebase } from '../firebase.ts';
import { registrarFalha } from '../registro.ts';
import { casaDe, refazerConexao } from './casa.ts';
import { entrarComGoogle, falhaDoLogin, sair } from './login.ts';
import { FalhaDeRede } from './rede.ts';
import { SESSAO_INICIAL, type Sessao, type Tela, telaDe } from './situacao.ts';

/** Uma ligação por página: ligar duas vezes o mesmo projeto falha. A que falhou pode ser refeita. */
let ligacao: Promise<Firebase> | null = null;

function ligar(): Promise<Firebase> {
  ligacao ??= ligarFirebase().catch((e: unknown) => {
    ligacao = null;
    throw e;
  });
  return ligacao;
}

const etapaDaFalha = (erro: unknown) => (erro instanceof FalhaDeRede ? 'semConexao' : 'erro');

export type Acoes = {
  entrar: () => void;
  sair: () => void;
  tentarDeNovo: () => void;
  /** A leitura da casa parou, pelo [erro]. Só o usuário tenta de novo: sozinha, a página repetiria sem fim. */
  falharNaCasa: (erro: unknown) => void;
};

/** A tela da vez, o Firebase depois de ligado e o que os botões fazem. */
export function useSessao(): { tela: Tela; firebase: Firebase | null; acoes: Acoes } {
  const [sessao, setSessao] = useState<Sessao>(SESSAO_INICIAL);
  const [firebase, setFirebase] = useState<Firebase | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const mudar = useCallback((parte: Partial<Sessao>) => setSessao((s) => ({ ...s, ...parte })), []);

  useEffect(() => {
    let vale = true;
    ligar().then(
      (ligado) => {
        if (!vale) return;
        setFirebase(ligado);
        mudar({ firebase: 'pronto' });
      },
      (e: unknown) => {
        if (!vale) return;
        registrarFalha('ligar', e);
        mudar({ firebase: etapaDaFalha(e) });
      },
    );
    return () => {
      vale = false;
    };
  }, [tentativa, mudar]);

  useEffect(() => {
    if (!firebase) return;
    let logado: string | null = null;
    return onAuthStateChanged(firebase.auth, (u) => {
      // Ao sair ou trocar de conta, nesta aba ou em outra, a página recomeça sem nada do anterior na memória.
      if (logado !== null && logado !== u?.uid) {
        window.location.reload();
        return;
      }
      logado = u?.uid ?? null;
      mudar({ usuario: u && { uid: u.uid, nome: u.displayName }, login: 'parado' });
    });
  }, [firebase, mudar]);

  const uid = sessao.usuario?.uid;
  useEffect(() => {
    if (!firebase || !uid) return;
    let vale = true;
    casaDe(firebase.db, uid).then(
      (hid) => vale && mudar({ casa: { hid } }),
      (e: unknown) => {
        if (!vale) return;
        registrarFalha('casaDe', e);
        mudar({ casa: etapaDaFalha(e) });
      },
    );
    return () => {
      vale = false;
    };
  }, [firebase, uid, tentativa, mudar]);

  const tentarDeNovo = useCallback(() => {
    if (firebase) refazerConexao(firebase.db);
    setSessao((s) => ({ ...s, firebase: s.firebase === 'pronto' ? 'pronto' : 'esperando', casa: 'esperando' }));
    setTentativa((n) => n + 1);
  }, [firebase]);

  // O Firebase leva segundos para notar a janela fechada, e o botão segue valendo nesse meio-tempo: a nova
  // tentativa cancela a anterior, que não muda mais a tela.
  const ultimaEntrada = useRef(0);
  const entrar = useCallback(() => {
    if (!firebase) return;
    const esta = ++ultimaEntrada.current;
    mudar({ login: 'entrando' });
    entrarComGoogle(firebase.auth).catch((e: unknown) => {
      if (esta !== ultimaEntrada.current) return;
      const falha = falhaDoLogin(e, navigator.onLine);
      if (falha) registrarFalha('entrar', e);
      mudar({ login: falha ?? 'parado' });
    });
  }, [firebase, mudar]);

  const falharNaCasa = useCallback((erro: unknown) => mudar({ casa: etapaDaFalha(erro) }), [mudar]);

  const encerrar = useCallback(() => {
    if (firebase) sair(firebase.auth).catch((e: unknown) => registrarFalha('sair', e));
  }, [firebase]);

  return { tela: telaDe(sessao), firebase, acoes: { entrar, sair: encerrar, tentarDeNovo, falharNaCasa } };
}
