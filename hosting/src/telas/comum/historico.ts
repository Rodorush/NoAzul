/*
 * Os passos que a página põe no histórico do navegador, para o Voltar do celular fechar o painel ou a tela em vez de
 * sair dela. O endereço não muda.
 */

/**
 * @property tela a tela aberta. A primeira, o fluxo de caixa, não põe passo nenhum.
 * @property paineis quantos painéis a tela tinha abertos.
 */
type Passo = { tela?: string; paineis?: number };

/** O passo em que o navegador está. */
export const passoAtual = (): Passo => (window.history.state as Passo | null) ?? {};

let voltando = false;

/**
 * Volta [passos] no histórico, um pedido por vez: dois seguidos poderiam voltar mais do que se quer e sair da página.
 * A tela muda quando o navegador chega lá, no `popstate`.
 */
export function voltar(passos: number): void {
  if (voltando || passos <= 0) return;
  voltando = true;
  // Na captura, para quem ouve o mesmo `popstate` já poder pedir outro.
  window.addEventListener('popstate', () => (voltando = false), { once: true, capture: true });
  window.history.go(-passos);
}
