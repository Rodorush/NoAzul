import { describe, expect, test } from 'vitest';
import { falhaDoLogin } from './login.ts';

const erro = (code: string) => Object.assign(new Error('detalhe que não vai para a tela'), { code });

describe('falhaDoLogin', () => {
  test.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])(
    '%s é desistência, e não falha',
    (codigo) => expect(falhaDoLogin(erro(codigo), true)).toBeNull(),
  );

  test('a janela bloqueada tem aviso próprio', () => {
    expect(falhaDoLogin(erro('auth/popup-blocked'), true)).toBe('janelaBloqueada');
  });

  test('a falta de rede tem aviso próprio', () => {
    expect(falhaDoLogin(erro('auth/network-request-failed'), true)).toBe('semConexao');
  });

  test.each([erro('auth/internal-error'), new Error('sem código'), 'texto', null, undefined])(
    'o resto é erro (%#)',
    (e) => expect(falhaDoLogin(e, true)).toBe('erro'),
  );

  test('sem rede, o erro interno do Firebase é falta de conexão', () => {
    expect(falhaDoLogin(erro('auth/internal-error'), false)).toBe('semConexao');
  });
});
