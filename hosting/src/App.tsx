import { useSessao } from './sessao/useSessao.ts';
import { Falha } from './telas/Falha.tsx';
import { FluxoDeCaixa } from './telas/fluxo/FluxoDeCaixa.tsx';
import { Login } from './telas/Login.tsx';
import { Moldura } from './telas/Moldura.tsx';
import { SemCasa } from './telas/SemCasa.tsx';

/** A página inteira: uma tela por situação da sessão. */
export function App() {
  const { tela, firebase, acoes } = useSessao();
  switch (tela.nome) {
    case 'carregando':
      return (
        <Moldura>
          <p role="status">Carregando…</p>
        </Moldura>
      );
    case 'login':
      return <Login entrando={tela.entrando} falha={tela.falha} aoEntrar={acoes.entrar} />;
    case 'falha':
      return (
        <Moldura usuario={tela.usuario} aoSair={acoes.sair}>
          <Falha motivo={tela.motivo} aoTentarDeNovo={acoes.tentarDeNovo} />
        </Moldura>
      );
    case 'semCasa':
      return (
        <Moldura usuario={tela.usuario} aoSair={acoes.sair}>
          <SemCasa aoTentarDeNovo={acoes.tentarDeNovo} />
        </Moldura>
      );
    case 'casa':
      return (
        <Moldura usuario={tela.usuario} aoSair={acoes.sair}>
          {firebase && <FluxoDeCaixa key={tela.hid} db={firebase.db} hid={tela.hid} aoFalhar={acoes.falharNaCasa} />}
        </Moldura>
      );
  }
}
