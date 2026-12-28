import type { Firestore } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { registrarFalha } from '../registro.ts';
import { type CasaLida, observarCasa } from './observarCasa.ts';

/**
 * A casa ao vivo, ou `null` enquanto o servidor não respondeu.
 *
 * @param aoFalhar a leitura parou, como para quem deixou de ser membro com a página aberta.
 */
export function useCasa(db: Firestore, hid: string, aoFalhar: (erro: unknown) => void): CasaLida | null {
  const [lida, setLida] = useState<CasaLida | null>(null);

  useEffect(
    () =>
      observarCasa(db, hid, setLida, (e) => {
        registrarFalha('observarCasa', e);
        aoFalhar(e);
      }),
    [db, hid, aoFalhar],
  );
  return lida;
}
