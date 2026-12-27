import { type InputHTMLAttributes, type ReactNode, useId } from 'react';
import { DESCRICAO_MAX } from '../../regras/validacao.ts';
import { DATA_MAX, DATA_MIN, dataValida, type Opcao } from './formulario.ts';

/* Os campos dos formulários. A dica e o erro ficam ligados ao campo, para o leitor de tela os dizer com ele. */

type PropsDoTexto = {
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  invalido?: boolean;
  dica?: ReactNode;
  /** Recebe o foco quando o painel abre. */
  foco?: boolean;
  /** Um botão ao lado do campo. */
  botao?: ReactNode;
} & Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode' | 'disabled' | 'autoCapitalize' | 'min' | 'max'>;

export function CampoDeTexto({ rotulo, valor, aoMudar, invalido = false, dica, foco = false, botao, ...resto }: PropsDoTexto) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="entrada">
        <input
          {...resto}
          id={id}
          value={valor}
          autoComplete="off"
          aria-invalid={invalido}
          aria-describedby={dica ? `${id}-dica` : undefined}
          data-foco={foco || undefined}
          onChange={(e) => aoMudar(e.target.value)}
        />
        {botao}
      </div>
      {dica && (
        <small id={`${id}-dica`} className={invalido ? 'negativo' : undefined}>
          {dica}
        </small>
      )}
    </div>
  );
}

type PropsDoValor = Pick<PropsDoTexto, 'valor' | 'aoMudar' | 'invalido' | 'dica' | 'foco' | 'disabled'>;

export function CampoDoValor({ invalido, dica, ...resto }: PropsDoValor) {
  return <CampoDeTexto rotulo="Valor" inputMode="decimal" invalido={invalido} dica={invalido ? 'Exemplo: 1.234,56' : dica} {...resto} />;
}

/** @param rotulo "Data", ou o nome de outro dia. */
export function CampoDeData({ rotulo = 'Data', dica, ...resto }: Omit<PropsDoTexto, 'rotulo'> & { rotulo?: string }) {
  const invalido = !resto.disabled && !dataValida(resto.valor);
  return (
    <CampoDeTexto
      rotulo={rotulo}
      type="date"
      min={DATA_MIN}
      max={DATA_MAX}
      invalido={invalido}
      dica={invalido ? 'Escolha um dia.' : dica}
      {...resto}
    />
  );
}

export function CampoDaDescricao(props: Pick<PropsDoTexto, 'valor' | 'aoMudar' | 'disabled'>) {
  const tamanho = props.valor.trim().length;
  const longa = tamanho > DESCRICAO_MAX;
  const dica = longa ? `A descrição tem até ${DESCRICAO_MAX} caracteres.` : `${tamanho}/${DESCRICAO_MAX}`;
  return <CampoDeTexto rotulo="Descrição" autoCapitalize="sentences" invalido={longa} dica={dica} {...props} />;
}

type PropsDaSelecao = {
  rotulo: string;
  valor: string;
  opcoes: readonly Opcao[];
  /** O que aparece sem nenhuma escolhida. */
  vazio: string;
  /** Se ficar sem nenhuma vale, como em "Sem conta". Senão, o vazio só pede a escolha. */
  opcional?: boolean;
  disabled?: boolean;
  aoMudar: (id: string) => void;
};

export function Selecao({ rotulo, valor, opcoes, vazio, opcional = false, disabled, aoMudar }: PropsDaSelecao) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <select id={id} value={valor} disabled={disabled} onChange={(e) => aoMudar(e.target.value)}>
        {(opcional || valor === '') && (
          <option value="" disabled={!opcional}>
            {vazio}
          </option>
        )}
        {/* O cadastro que sumiu continua à vista, em vez de parecer outra escolha. */}
        {valor !== '' && !opcoes.some((o) => o.id === valor) && <option value={valor}>(não encontrado)</option>}
        {opcoes.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nome}
          </option>
        ))}
      </select>
    </div>
  );
}

type PropsDaEscolha<T extends string> = {
  rotulo: string;
  valor: T;
  opcoes: Partial<Record<T, string>>;
  disabled?: boolean;
  aoMudar: (valor: T) => void;
};

/** Escolha única entre poucas opções, todas à vista. */
export function Escolha<T extends string>({ rotulo, valor, opcoes, disabled, aoMudar }: PropsDaEscolha<T>) {
  const nome = useId();
  return (
    <fieldset className="escolha" disabled={disabled}>
      <legend>{rotulo}</legend>
      {(Object.entries(opcoes) as [T, string][]).map(([opcao, texto]) => (
        <label key={opcao}>
          <input type="radio" name={nome} checked={opcao === valor} onChange={() => aoMudar(opcao)} />
          {texto}
        </label>
      ))}
    </fieldset>
  );
}

export const STATUS = { previsto: 'Previsto', realizado: 'Realizado' };
