/** Código de um erro do Firebase, como `auth/popup-blocked` ou `unavailable`, ou `null` em outro erro. */
export function codigoDoErro(erro: unknown): string | null {
  const codigo = (erro as { code?: unknown } | null)?.code;
  return typeof codigo === 'string' ? codigo : null;
}

/** Põe no console só onde falhou e o código: a mensagem do erro pode trazer dado da conta ou da casa. */
export function registrarFalha(onde: string, erro: unknown): void {
  console.warn(`${onde}: ${codigoDoErro(erro) ?? 'erro sem código'}`);
}
