import { describe, expect, test } from 'vitest';
import { SESSAO_INICIAL, type Sessao, telaDe } from './situacao.ts';

const ana = { uid: 'ana', nome: 'Ana' };
const sessao = (parte: Partial<Sessao>): Sessao => ({ ...SESSAO_INICIAL, firebase: 'pronto', ...parte });

describe('telaDe', () => {
  test('carrega até o Firebase ligar e dizer se há login', () => {
    expect(telaDe(SESSAO_INICIAL)).toEqual({ nome: 'carregando' });
    expect(telaDe(sessao({}))).toEqual({ nome: 'carregando' });
  });

  test('sem a configuração, mostra a falha, sem usuário', () => {
    expect(telaDe(sessao({ firebase: 'semConexao' }))).toEqual({ nome: 'falha', motivo: 'semConexao', usuario: null });
    expect(telaDe(sessao({ firebase: 'erro' }))).toEqual({ nome: 'falha', motivo: 'erro', usuario: null });
  });

  test('sem login, mostra o botão, a espera e a falha', () => {
    expect(telaDe(sessao({ usuario: null }))).toEqual({ nome: 'login', entrando: false, falha: null });
    expect(telaDe(sessao({ usuario: null, login: 'entrando' }))).toEqual({ nome: 'login', entrando: true, falha: null });
    expect(telaDe(sessao({ usuario: null, login: 'janelaBloqueada' }))).toEqual({
      nome: 'login',
      entrando: false,
      falha: 'janelaBloqueada',
    });
  });

  test('com login, carrega até a busca da casa responder', () => {
    expect(telaDe(sessao({ usuario: ana }))).toEqual({ nome: 'carregando' });
  });

  test('a busca que falhou nunca vira "sem casa"', () => {
    expect(telaDe(sessao({ usuario: ana, casa: 'semConexao' }))).toEqual({ nome: 'falha', motivo: 'semConexao', usuario: ana });
    expect(telaDe(sessao({ usuario: ana, casa: 'erro' }))).toEqual({ nome: 'falha', motivo: 'erro', usuario: ana });
  });

  test('só a resposta do servidor diz se há casa', () => {
    expect(telaDe(sessao({ usuario: ana, casa: { hid: null } }))).toEqual({ nome: 'semCasa', usuario: ana });
    expect(telaDe(sessao({ usuario: ana, casa: { hid: 'casa1' } }))).toEqual({ nome: 'casa', usuario: ana, hid: 'casa1' });
  });
});
