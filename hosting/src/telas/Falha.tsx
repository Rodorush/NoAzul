type Props = { motivo: 'semConexao' | 'erro'; aoTentarDeNovo: () => void };

/** O servidor não respondeu, ou respondeu com erro. */
export function Falha({ motivo, aoTentarDeNovo }: Props) {
  return (
    <section role="alert">
      <h2>{motivo === 'semConexao' ? 'Sem conexão' : 'Não foi possível abrir a casa'}</h2>
      <p>{motivo === 'semConexao' ? 'Confira a internet e tente de novo.' : 'Tente de novo em alguns minutos.'}</p>
      <button type="button" onClick={aoTentarDeNovo}>
        Tentar de novo
      </button>
    </section>
  );
}
