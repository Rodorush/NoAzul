/** O servidor não respondeu, ou não respondeu a tempo. Quem a recebe oferece tentar de novo. */
export class FalhaDeRede extends Error {
  constructor(causa?: unknown) {
    super('sem resposta do servidor', { cause: causa });
    this.name = 'FalhaDeRede';
  }
}

/** Espera [promessa] por até [ms]. Passado o prazo, falha com [FalhaDeRede]. */
export function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolver, rejeitar) => {
    const prazo = setTimeout(() => rejeitar(new FalhaDeRede()), ms);
    promessa.then(resolver, rejeitar).finally(() => clearTimeout(prazo));
  });
}
