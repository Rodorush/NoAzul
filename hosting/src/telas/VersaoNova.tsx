import { useEffect, useState } from 'react';
import { VERSAO, versaoNoAr } from '../versao.ts';

/**
 * Avisa, na aba aberta antes de uma publicação, que há uma versão nova. Confere quando se volta para a aba. Quem
 * recarrega é a pessoa: sozinha, a página perderia o que está sendo digitado.
 */
export function VersaoNova() {
  const [noAr, setNoAr] = useState(VERSAO);

  useEffect(() => {
    const conferir = async () => {
      if (document.visibilityState !== 'visible') return;
      const lida = await versaoNoAr();
      if (lida !== null) setNoAr(lida);
    };
    // A troca de aba muda a visibilidade, e a de janela pode mudar só o foco.
    document.addEventListener('visibilitychange', conferir);
    window.addEventListener('focus', conferir);
    return () => {
      document.removeEventListener('visibilitychange', conferir);
      window.removeEventListener('focus', conferir);
    };
  }, []);

  return (
    <div role="status" className="versao-nova">
      {noAr !== VERSAO && (
        <div>
          <span>Há uma versão nova da página.</span>
          <button type="button" className="discreto" onClick={() => location.reload()}>
            Recarregar
          </button>
        </div>
      )}
    </div>
  );
}
