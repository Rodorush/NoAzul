type Props = { aoTentarDeNovo: () => void };

/** O servidor respondeu que a conta não é membro de nenhuma casa. */
export function SemCasa({ aoTentarDeNovo }: Props) {
  return (
    <section>
      <h2>Esta conta não está em nenhuma casa</h2>
      <p>Se você entrou com a conta errada, saia e escolha outra. O acesso à casa é dado por quem cuida dela.</p>
      <button type="button" onClick={aoTentarDeNovo}>
        Verificar de novo
      </button>
    </section>
  );
}
