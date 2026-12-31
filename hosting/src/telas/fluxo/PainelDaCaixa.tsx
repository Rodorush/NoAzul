import type { ReactNode } from 'react';
import { BANCOS, descricaoSugerida, type Pendente } from '../../regras/pendente.ts';
import { BotaoDaSugestao } from '../comum/BotaoDaSugestao.tsx';
import { Painel } from '../comum/Painel.tsx';
import { corDoValor, diaEHora, diaMesEAno, reais } from '../formatos.ts';
import type { ReceitaNaTela, SugestaoNaTela } from './sugestoes.ts';
import { textoDoMotivo } from './textos.ts';

type Props = {
  pendentes: readonly Pendente[];
  receitas: readonly ReceitaNaTela[];
  /** Os avisos e as receitas com um pedido a caminho do servidor. */
  gravando: ReadonlySet<string>;
  aoLancar: (aviso: Pendente) => void;
  aoDescartar: (aviso: Pendente) => void;
  aoLerDeNovo: (aviso: Pendente) => void;
  aoAceitar: (sugestao: SugestaoNaTela) => void;
  aoAbrirReceita: (receita: ReceitaNaTela['lancamento']) => void;
  aoFechar: () => void;
  /** A barra de avisos, que por baixo do painel não seria vista. */
  children: ReactNode;
};

/**
 * Os avisos do banco que a Cloud Function não conseguiu lançar, o mais novo primeiro, cada um com o texto como
 * chegou e o que faltou nele. Depois deles, as receitas sem categoria, que já estão lançadas: cada uma sai daqui
 * quando ganha uma, pela sugerida, num toque, ou pelo formulário dela.
 */
export function PainelDaCaixa(props: Props) {
  const { pendentes, receitas, gravando, aoLancar, aoDescartar, aoLerDeNovo, aoAceitar, aoAbrirReceita, aoFechar, children } = props;
  return (
    <Painel titulo="Caixa de entrada" ocupado={false} foraFecha aoFechar={aoFechar}>
      {pendentes.length + receitas.length === 0 && (
        <p>Nada para ver. O aviso do banco que não vira lançamento sozinho e a receita sem categoria aparecem aqui.</p>
      )}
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
        {receitas.map(({ lancamento, dia, conta, descricao, push, valorCentavos, sugestao }) => (
          <li key={lancamento.id}>
            <small>{[conta, diaMesEAno(dia), push].filter((parte) => parte !== null).join(' · ')}</small>
            <h3>{descricao}</h3>
            <p className={corDoValor(valorCentavos)}>{reais(valorCentavos)}</p>
            <p className="fraco">Receita sem categoria. Ela já está lançada.</p>
            <div className="botoes">
              {sugestao && (
                <BotaoDaSugestao nome={sugestao.nome} disabled={gravando.has(lancamento.id)} aoAceitar={() => aoAceitar(sugestao)} />
              )}
              <button
                type="button"
                className="discreto"
                aria-label={`Escolher a categoria: ${descricao}`}
                disabled={gravando.has(lancamento.id)}
                onClick={() => aoAbrirReceita(lancamento)}
              >
                Escolher a categoria
              </button>
            </div>
          </li>
        ))}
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
