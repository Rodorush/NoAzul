import { BANCOS, CARTEIRA, SHELL } from './bancos.js';
import type { Captura, Classificacao } from './tipos.js';
import { temValor } from './valor.js';

/**
 * Lê a captura, nesta ordem: o pacote sem parser de propósito, o canal de propaganda ou informativo,
 * o parser do banco, e o texto sem valor, que não move dinheiro. O que sobra vai para a caixa de
 * entrada.
 */
export function classificar(c: Pick<Captura, 'pacote' | 'titulo' | 'texto' | 'canal'>): Classificacao {
  if (c.pacote === CARTEIRA) return { status: 'semParser' };
  if (c.pacote === SHELL) return { status: 'ignorada', motivo: 'teste' };
  const banco = BANCOS[c.pacote];
  if (!banco) return { status: 'naoEntendida' };
  if (c.canal && banco.propaganda?.includes(c.canal)) return { status: 'ignorada', motivo: 'propaganda' };
  if (c.canal && banco.informativos?.includes(c.canal)) return { status: 'ignorada', motivo: 'informativo' };
  const titulo = (c.titulo ?? '').trim();
  const texto = c.texto.trim();
  const leitura = banco.parser?.(titulo, texto) ?? null;
  if (leitura === 'informativo') return { status: 'ignorada', motivo: 'informativo' };
  if (leitura) return { status: 'reconhecida', banco: banco.banco, aviso: leitura };
  if (!temValor(`${titulo} ${texto}`)) return { status: 'ignorada', motivo: 'informativo' };
  return { status: 'naoEntendida' };
}
