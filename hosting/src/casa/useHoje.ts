import { useEffect, useState } from 'react';
import { type Dia, hojeNoAparelho } from '../regras/dias.ts';

const INTERVALO_MS = 30_000;

/** O dia de hoje, que vira sozinho na página que fica aberta de um dia para o outro. */
export function useHoje(): Dia {
  const [hoje, setHoje] = useState(() => hojeNoAparelho());

  useEffect(() => {
    const conferir = () => setHoje(hojeNoAparelho());
    const intervalo = setInterval(conferir, INTERVALO_MS);
    // O navegador segura o intervalo da aba escondida, e o computador que dormiu acorda em outro dia.
    document.addEventListener('visibilitychange', conferir);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', conferir);
    };
  }, []);
  return hoje;
}
