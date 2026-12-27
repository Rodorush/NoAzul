import type { ReactNode } from 'react';
import { BANCOS, descricaoSugerida, type Pendente } from '../../regras/pendente.ts';
import { Painel } from '../comum/Painel.tsx';
import { diaEHora } from '../formatos.ts';
import { textoDoMotivo } from './textos.ts';

type Props = {
  pendentes: readonly Pendente[];
  /** Os avisos com um pedido a caminho do servidor. */
  gravando: ReadonlySet<string>;
  aoLancar: (aviso: Pendente) => void;
  aoDescartar: (aviso: Pendente) => void;
  aoLerDeNovo: (aviso: Pendente) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/**
 * Os avisos do banco que a Cloud Function não conseguiu lançar, o mais novo primeiro, cada um com o texto como
 * chegou e o que faltou nele.
 */
export function PainelDaCaixa({ pendentes, gravando, aoLancar, aoDescartar, aoLerDeNovo, aoFechar, children }: Props) {
  return (
    <Painel titulo="Caixa de entrada" ocupado={false} foraFecha aoFechar={aoFechar}>
      {pendentes.length === 0 && <p>Nada para ver. O aviso do banco que não vira lançamento sozinho aparece aqui.</p>}
      <ul className="pendentes">
        {pendentes.map((aviso) => {
          const botao = (rotulo: string, aoClicar: (aviso: Pendente) => void) => (
            <button
              type="button"
              className="discreto"
              aria-label={`${rotulo}: ${descricaoSugerida(aviso)}`}
              disabled={gravando.has(aviso.id)}
              onClick={() => aoClicar(aviso)}
            >
              {rotulo}
            </button>
          );
          return (
            <li key={aviso.id}>
              <small>{`${BANCOS[aviso.pacote] ?? aviso.pacote} · ${diaEHora(aviso.postedAt)}`}</small>
              {aviso.titulo?.trim() && <h3>{aviso.titulo}</h3>}
              <p>{aviso.texto}</p>
              <p className="fraco">{textoDoMotivo(aviso)}</p>
              <div className="botoes">
                {aviso.status === 'semCadastro' && botao('Ler de novo', aoLerDeNovo)}
                {botao('Descartar', aoDescartar)}
                {botao('Lançar', aoLancar)}
              </div>
            </li>
          );
        })}
      </ul>
      <footer className="acoes">
        <button type="button" className="discreto" onClick={aoFechar}>
          Fechar
        </button>
      </footer>
      {children}
    </Painel>
  );
}
