import { type Tela, TELAS } from './useTela.ts';

/** O menu das telas da casa, no cabeçalho. */
export function Menu({ tela, aoIr }: { tela: Tela; aoIr: (tela: Tela) => void }) {
  return (
    <nav className="menu" aria-label="Telas">
      {(Object.keys(TELAS) as Tela[]).map((id) => (
        <button key={id} type="button" aria-current={id === tela ? 'page' : undefined} onClick={() => aoIr(id)}>
          {TELAS[id]}
        </button>
      ))}
    </nav>
  );
}
