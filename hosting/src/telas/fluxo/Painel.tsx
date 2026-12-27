import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';

type Props = {
  titulo: string;
  /** O que está indo ao servidor. Enquanto isso, o Esc e o clique fora não fecham. */
  ocupado: boolean;
  /** Se o clique fora do painel o fecha. No formulário, um clique errado perderia o que foi digitado. */
  foraFecha?: boolean;
  aoFechar: () => void;
  /** Sem ele, o painel não tem o que enviar. */
  aoEnviar?: () => void;
  children: ReactNode;
};

/** Um formulário por cima da página: à direita na tela larga, e na tela toda na estreita. */
export function Painel({ titulo, ocupado, foraFecha = false, aoFechar, aoEnviar, children }: Props) {
  const idDoTitulo = useId();
  const dialogo = useRef<HTMLDialogElement>(null);

  // O fechar antes de sair da página devolve o foco ao que abriu o painel.
  useLayoutEffect(() => {
    const aberto = dialogo.current;
    aberto?.showModal();
    // O campo que pede o foco o recebe. Sem ele, o painel: no primeiro campo, o celular abriria o teclado.
    (aberto?.querySelector<HTMLElement>('[data-foco]') ?? aberto)?.focus();
    return () => aberto?.close();
  }, []);

  return (
    <dialog
      ref={dialogo}
      className="painel"
      tabIndex={-1}
      aria-labelledby={idDoTitulo}
      // O segundo clique de um duplo na lista já cai fora do painel que o primeiro abriu.
      onClick={(e) => e.target === dialogo.current && e.detail < 2 && foraFecha && !ocupado && aoFechar()}
      onCancel={(e) => {
        e.preventDefault();
        if (!ocupado) aoFechar();
      }}
      onClose={() => !dialogo.current?.open && aoFechar()}
    >
      <form
        className="conteudo"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          aoEnviar?.();
        }}
      >
        <h2 id={idDoTitulo}>{titulo}</h2>
        {children}
      </form>
    </dialog>
  );
}
