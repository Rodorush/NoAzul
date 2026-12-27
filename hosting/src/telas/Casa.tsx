import type { Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { registrarFalha } from '../registro.ts';
import { type Conta, observarContas } from '../sessao/casa.ts';

type Props = { db: Firestore; hid: string; aoFalhar: () => void };

/**
 * As contas ativas da casa, só com o nome.
 *
 * @param aoFalhar a leitura parou, como para quem deixou de ser membro com a página aberta.
 */
export function Casa({ db, hid, aoFalhar }: Props) {
  const [contas, setContas] = useState<Conta[] | null>(null);

  useEffect(
    () =>
      observarContas(db, hid, setContas, (e) => {
        registrarFalha('observarContas', e);
        aoFalhar();
      }),
    [db, hid, aoFalhar],
  );

  return (
    <section>
      <h2>Contas da casa</h2>
      {contas === null && <p role="status">Carregando…</p>}
      {contas?.length === 0 && <p>Nenhuma conta cadastrada.</p>}
      {contas !== null && contas.length > 0 && (
        <ul className="lista">
          {contas.map((c) => (
            <li key={c.id}>{c.nome}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
