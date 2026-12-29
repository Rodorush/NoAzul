import { type InputHTMLAttributes, type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { DESCRICAO_MAX } from '../../regras/validacao.ts';
import { DATA_MAX, DATA_MIN, dataValida } from './datas.ts';

/* Os campos dos formulários. A dica e o erro ficam ligados ao campo, para o leitor de tela os dizer com ele. */

/** Uma escolha de uma lista: o id, ou `''` para nenhuma, e o nome. */
export type Opcao = { id: string; nome: string };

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
  /** O que o próprio campo recebe a mais. */
  doCampo?: InputHTMLAttributes<HTMLInputElement>;
  /** O que fica embaixo do campo e da dica dele. */
  children?: ReactNode;
} & Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode' | 'disabled' | 'autoCapitalize' | 'min' | 'max'>;

export function CampoDeTexto(props: PropsDoTexto) {
  const { rotulo, valor, aoMudar, invalido = false, dica, foco = false, botao, doCampo, children, ...resto } = props;
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <div className="entrada">
        <input
          {...resto}
          {...doCampo}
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
      {children}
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

type PropsDaDescricao = Pick<PropsDoTexto, 'valor' | 'aoMudar' | 'disabled'> & {
  /** Os lugares que completam o texto, cada um com o que ele preenche. Sem eles, o campo é só de texto. */
  lugares?: readonly { nome: string; detalhe: string }[];
  /** O lugar escolhido, pela posição na lista. */
  aoEscolher?: (posicao: number) => void;
  /** O Esc com a lista à vista. */
  aoDispensar?: () => void;
};

/**
 * A descrição, com os lugares já usados que a completam logo abaixo. O foco fica no campo: as setas passam pelos
 * lugares, o Enter escolhe o marcado, e o Esc dispensa a lista sem fechar o painel.
 */
export function CampoDaDescricao({ lugares, aoEscolher, aoDispensar, ...props }: PropsDaDescricao) {
  const idDaLista = useId();
  const lista = useRef<HTMLUListElement>(null);
  // O lugar marcado pelas setas vale só para o texto em que elas foram usadas.
  const [marcado, setMarcado] = useState({ texto: '', posicao: -1 });
  const quantos = lugares?.length ?? 0;
  const posicao = marcado.texto === props.valor && marcado.posicao < quantos ? marcado.posicao : -1;

  useEffect(() => {
    if (quantos > 0) lista.current?.parentElement?.scrollIntoView({ block: 'nearest' });
  }, [quantos]);

  const aoTeclar = (e: KeyboardEvent) => {
    if (quantos === 0 || e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') setMarcado({ texto: props.valor, posicao: (posicao + 1) % quantos });
    else if (e.key === 'ArrowUp') setMarcado({ texto: props.valor, posicao: posicao <= 0 ? quantos - 1 : posicao - 1 });
    else if (e.key === 'Enter' && posicao >= 0) aoEscolher?.(posicao);
    else if (e.key === 'Escape') aoDispensar?.();
    else return;
    e.preventDefault();
  };

  const tamanho = props.valor.trim().length;
  const longa = tamanho > DESCRICAO_MAX;
  const combinado: InputHTMLAttributes<HTMLInputElement> = {
    role: 'combobox',
    'aria-autocomplete': 'list',
    'aria-expanded': quantos > 0,
    'aria-controls': idDaLista,
    'aria-activedescendant': posicao >= 0 ? `${idDaLista}-${posicao}` : undefined,
    onKeyDown: aoTeclar,
  };
  return (
    <CampoDeTexto
      rotulo="Descrição"
      autoCapitalize="sentences"
      invalido={longa}
      dica={longa ? `A descrição tem até ${DESCRICAO_MAX} caracteres.` : `${tamanho}/${DESCRICAO_MAX}`}
      doCampo={lugares && combinado}
      {...props}
    >
      {lugares && quantos > 0 && (
        <ul ref={lista} id={idDaLista} role="listbox" aria-label="Lugares já usados" className="lugares">
          {lugares.map(({ nome, detalhe }, i) => (
            <li
              // Só a posição distingue dois lugares iguais no texto, como em duas contas de mesmo nome.
              key={i}
              id={`${idDaLista}-${i}`}
              role="option"
              aria-selected={i === posicao}
              // O clique não tira o foco do campo.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => aoEscolher?.(i)}
            >
              {nome}
              <small>{detalhe}</small>
            </li>
          ))}
        </ul>
      )}
    </CampoDeTexto>
  );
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
  /** O que aparece entre o rótulo e a lista, como a categoria sugerida. */
  sugestao?: ReactNode;
  /** O que aparece embaixo da lista, como o botão que cadastra outra opção. */
  acao?: ReactNode;
  dica?: string;
  aoMudar: (id: string) => void;
};

export function Selecao({ rotulo, valor, opcoes, vazio, opcional = false, disabled, sugestao, acao, dica, aoMudar }: PropsDaSelecao) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      {sugestao}
      <select
        id={id}
        value={valor}
        disabled={disabled}
        aria-describedby={dica ? `${id}-dica` : undefined}
        onChange={(e) => aoMudar(e.target.value)}
      >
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
      {dica && <small id={`${id}-dica`}>{dica}</small>}
      {acao}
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

type PropsDaMarca = { rotulo: string; valor: boolean; dica: string; aoMudar: (valor: boolean) => void };

/** Um sim ou não, com o que ele quer dizer embaixo. */
export function Marca({ rotulo, valor, dica, aoMudar }: PropsDaMarca) {
  const id = useId();
  return (
    <div className="campo">
      <label className="marca">
        <input type="checkbox" checked={valor} aria-describedby={id} onChange={(e) => aoMudar(e.target.checked)} />
        {rotulo}
      </label>
      <small id={id}>{dica}</small>
    </div>
  );
}

export const STATUS = { previsto: 'Previsto', realizado: 'Realizado' };

const CERTEZA = { podeMudar: 'Pode mudar', confirmado: 'Confirmado' };

type PropsDoConfirmado = { valor: boolean; disabled?: boolean; aoMudar: (confirmado: boolean) => void };

/** Se o valor do previsto é certo, como o do aluguel, ou se ainda pode mudar, como o da conta de luz. */
export function ValorConfirmado({ valor, disabled, aoMudar }: PropsDoConfirmado) {
  return (
    <Escolha
      rotulo="Valor do previsto"
      valor={valor ? 'confirmado' : 'podeMudar'}
      opcoes={CERTEZA}
      disabled={disabled}
      aoMudar={(certeza) => aoMudar(certeza === 'confirmado')}
    />
  );
}
