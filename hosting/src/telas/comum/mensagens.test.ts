import { expect, test } from 'vitest';
import { textoDaFalha, textoDasNaoAceitas, textoDoErro, textoDoErroDaRecorrencia } from './mensagens.ts';

test('a falha diz o que aconteceu com o que se tentou', () => {
  const lancamento = { parte: 'lancamentos' } as const;
  expect(textoDaFalha('salvar', 'semConexao', lancamento)).toBe('Sem conexão. Nada foi salvo.');
  expect(textoDaFalha('apagar', 'recusado', lancamento)).toBe('O servidor recusou. Nada foi apagado.');
  expect(textoDaFalha('desfazer', 'semResposta', lancamento)).toBe(
    'O servidor não respondeu, e não dá para saber se desfez. Tente de novo: nada se repete.',
  );
  expect(textoDaFalha('voltar', 'semConexao', lancamento)).toBe('Sem conexão. A fatura continua como estava.');
  expect(textoDaFalha('salvar', 'sumiu', lancamento)).toBe('Este lançamento foi apagado em outro aparelho.');
  expect(textoDaFalha('salvar', 'sumiu', { parte: 'compras' })).toBe('Esta compra foi apagada em outro aparelho.');
  expect(textoDaFalha('salvar', 'mudou', lancamento)).toBe(
    'Este previsto já foi pago, mudou ou foi apagado em outro aparelho. Nada foi salvo.',
  );
  const aviso = { parte: 'aviso' } as const;
  expect(textoDaFalha('descartar', 'semConexao', aviso)).toBe('Sem conexão. O aviso continua na caixa.');
  expect(textoDaFalha('lerDeNovo', 'recusado', aviso)).toBe('O servidor recusou. O aviso continua na caixa.');
  expect(textoDaFalha('salvar', 'recusado', { parte: 'saldo' })).toBe('O servidor recusou. Nada foi salvo.');
  expect(textoDaFalha('salvar', 'sumiu', aviso)).toBe('Este aviso já saiu da caixa de entrada. Se foi lançado, está na lista.');
});

test('das categorias aceitas, só se diz o que falhou', () => {
  const compra = { parte: 'compras' } as const;
  expect(textoDasNaoAceitas(['feito'], compra)).toBeNull();
  expect(textoDasNaoAceitas(['feito', 'sumiu', 'feito'], compra)).toBeNull();
  expect(textoDasNaoAceitas(['sumiu'], compra)).toBe('Esta compra foi apagada em outro aparelho.');
  expect(textoDasNaoAceitas(['semConexao'], compra)).toBe('Sem conexão. Nada foi salvo.');
  expect(textoDasNaoAceitas(['recusado', 'recusado'], compra)).toBe('O servidor recusou. Nada foi salvo.');
  const nemTudo = (n: number, total: number) =>
    `Nem tudo foi salvo: ${n} de ${total} categorias sem confirmação do servidor. Tente de novo: nada se repete.`;
  expect(textoDasNaoAceitas(['feito', 'recusado', 'feito'], compra)).toBe(nemTudo(1, 3));
  expect(textoDasNaoAceitas(['semConexao', 'semResposta'], compra)).toBe(nemTudo(2, 2));
  expect(textoDasNaoAceitas(['sumiu', 'semConexao', 'semConexao'], compra)).toBe(nemTudo(2, 3));
});

test('arquivar fala do cadastro ou da recorrência, conforme o que se arquiva', () => {
  expect(textoDaFalha('arquivar', 'semConexao', { parte: 'cadastro' })).toBe('Sem conexão. O cadastro continua como estava.');
  expect(textoDaFalha('arquivar', 'semConexao', { parte: 'recorrencia' })).toBe('Sem conexão. A recorrência continua como estava.');
  expect(textoDaFalha('reativar', 'recusado', { parte: 'recorrencia' })).toBe('O servidor recusou. A recorrência continua como estava.');
});

test('o dia da recorrência vai até o da regra escolhida', () => {
  expect(textoDoErroDaRecorrencia('diaInvalido', { natureza: 'despesa', regra: 'fixo' })).toBe('O dia vai de 1 a 31.');
  expect(textoDoErroDaRecorrencia('diaInvalido', { natureza: 'despesa', regra: 'util' })).toBe('O dia vai de 1 a 23.');
  expect(textoDoErroDaRecorrencia('diaInvalido', { natureza: 'despesa', regra: 'semanas' })).toBe('De 1 a 4 semanas.');
});

test('na transferência, a conta inválida fala das duas pontas', () => {
  expect(textoDoErro('contaInvalida')).toBe('Escolha uma conta do fluxo de caixa.');
  expect(textoDoErro('contaInvalida', 'transferencia')).toBe('Uma das duas contas tem de ser do fluxo de caixa.');
  expect(textoDoErroDaRecorrencia('contaInvalida', { natureza: 'despesa', regra: 'fixo' })).toBe('Escolha uma conta do fluxo de caixa.');
  expect(textoDoErroDaRecorrencia('contaInvalida', { natureza: 'transferencia', regra: 'fixo' })).toBe(
    'Uma das duas contas tem de ser do fluxo de caixa.',
  );
});
