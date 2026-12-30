// O Pix entre contas da casa: a pessoa, o par dos dois bancos e a outra conta. Fixtures sintéticas, no
// formato dos avisos reais: nomes, valores e contas são inventados.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { classificar } from '../classificar.js';
import { JANELA_PIX_MS, destinoDoPix, lancarSaque, lancarTransferencia, type Destino } from '../transferencia.js';
import type { Conta, Pessoa } from '../tipos.js';
import type { Vizinha } from '../vizinhas.js';

const T0 = Date.UTC(2026, 11, 16, 12, 0, 0);
const ANA: Pessoa = { id: 'ana', nome: 'Ana', nomeCompleto: 'Ana Conceição Exemplo' };
const BETO: Pessoa = { id: 'beto', nome: 'Beto', nomeCompleto: 'Beto de Tal' };
const PESSOAS = [ANA, BETO];

function conta(id: string, titular: string, banco: string | undefined, extra: Partial<Conta> = {}): Conta {
  return { id, tipo: 'caixa', titular, banco, fluxoDeCaixa: true, arquivada: false, ...extra };
}

/** A Ana tem uma conta corrente, o Nubank, e o Beto, duas: Bradesco e Mercado Pago. */
const CONTAS = [
  conta('nu', 'ana', 'nubank'),
  conta('caixinha', 'ana', 'nubank', { tipo: 'investimento' }),
  conta('carteira', 'ana', undefined),
  conta('brad', 'beto', 'bradesco'),
  conta('mp', 'beto', 'mercadopago'),
];

function aviso(id: string, segundos: number, pacote: string, titulo: string, texto: string, extra: Partial<Vizinha> = {}): Vizinha {
  return { id, pacote, titulo, texto, postedAtMs: T0 + segundos * 1000, status: 'nova', ...extra };
}

const nubankRecebe = (id: string, s: number, valor = '50,00', de = 'BETO DE TAL', extra: Partial<Vizinha> = {}) =>
  aviso(id, s, 'com.nu.production', 'Transferência recebida', `Você recebeu uma transferência de R$ ${valor} de ${de}.`, extra);
const bradescoEnvia = (id: string, s: number, valor = '50,00', para = 'Ana Conceicao Exemplo', extra: Partial<Vizinha> = {}) =>
  aviso(id, s, 'com.bradesco', 'Pix enviado', `Você enviou um Pix de R$ ${valor} pra ${para}`, extra);
const bradescoRecebe = (id: string, s: number, valor = '50,00', de = 'Ana Conceicao Exemplo', extra: Partial<Vizinha> = {}) =>
  aviso(id, s, 'com.bradesco', 'Pix recebido', `Você recebeu um Pix de R$ ${valor} de ${de}`, extra);
const mercadoPagoRecebe = (id: string, s: number, valor = '50,00', de = 'Beto de Tal', extra: Partial<Vizinha> = {}) =>
  aviso(id, s, 'com.mercadopago.wallet', `Você recebeu R$ ${valor}`, `O valor que ${de} te transferiu via Pix já está rendendo.`, extra);

function destino(esta: Vizinha, vizinhas: Vizinha[] = [], contas = CONTAS, pessoas = PESSOAS): Destino | null {
  const r = classificar(esta);
  assert.ok(r.status === 'reconhecida');
  return destinoDoPix(esta, r.banco, r.aviso, [esta, ...vizinhas], pessoas, contas);
}

/** O destino em poucas palavras: "de>para", com "+par" quando absorve, "=par" no já lançado, ou o tipo. */
function resumo(d: Destino | null): string | null {
  if (!d) return null;
  if (d.tipo === 'jaLancada') return `=${d.par.id}`;
  if (d.tipo === 'ambigua') return 'ambigua';
  return `${d.de.id}>${d.para.id}${d.par ? `+${d.par.id}` : ''}`;
}

describe('aviso de um banco só', () => {
  test('a outra pessoa com uma conta corrente dá a transferência, no sentido do aviso', () => {
    assert.equal(resumo(destino(bradescoRecebe('a', 0))), 'nu>brad');
    assert.equal(resumo(destino(bradescoEnvia('a', 0))), 'brad>nu');
    assert.equal(resumo(destino(mercadoPagoRecebe('a', 0, '50,00', 'Ana Conceição Exemplo'))), 'nu>mp');
  });

  test('com mais de uma, é ambígua, e a arquivada, a sem banco e o investimento não contam', () => {
    assert.equal(resumo(destino(nubankRecebe('a', 0))), 'ambigua');
    const soBradesco = CONTAS.map((c) => (c.id === 'mp' ? { ...c, arquivada: true } : c));
    assert.equal(resumo(destino(nubankRecebe('a', 0), [], soBradesco)), 'brad>nu');
  });

  test('no Nubank com o documento, o CPF acha a pessoa da casa, e o CNPJ é receita', () => {
    const soBradesco = CONTAS.filter((c) => c.id !== 'mp');
    const recebe = (documento: string) => aviso('a', 0, 'com.nu.production', 'Transferência recebida',
      `Você recebeu uma transferência de Beto De Tal, ${documento} no valor: R$ 50,00`);
    assert.equal(resumo(destino(recebe('CPF: •••.123.456-••'), [], soBradesco)), 'brad>nu');
    assert.equal(resumo(destino(recebe('CPF: •••.123.456-••'), [bradescoEnvia('b', -3)])), 'brad>nu+b');
    assert.equal(destino(recebe('CNPJ: 12.3**.***/****-**'), [], soBradesco), null);
  });

  test('sem outra conta no app, é receita: o dinheiro veio de fora', () => {
    assert.equal(destino(nubankRecebe('a', 0, '50,00', 'ANA CONCEICAO EXEMPLO')), null);
    assert.equal(destino(aviso('a', 0, 'com.nu.production', 'Transferência recebida', 'Recebemos sua transferência de R$ 50,00.')), null);
  });

  test('entre contas da mesma pessoa', () => {
    assert.equal(resumo(destino(mercadoPagoRecebe('a', 0))), 'brad>mp');
    const ditoPeloBanco = aviso('a', 0, 'com.nu.production', 'Transferência recebida', 'Recebemos sua transferência de R$ 50,00.');
    assert.equal(resumo(destino(ditoPeloBanco, [], [...CONTAS, conta('inter', 'ana', 'inter')])), 'inter>nu');
  });

  test('quem não é da casa, o nome com documento e a pessoa sem nome completo dão receita ou despesa', () => {
    assert.equal(destino(bradescoRecebe('a', 0, '50,00', 'Fulana Exemplo')), null);
    assert.equal(destino(bradescoRecebe('a', 0, '50,00', 'Ana')), null);
    assert.equal(destino(bradescoRecebe('a', 0, '50,00', 'ANA CONCEICAO EXEMPLO 12345678901')), null);
    assert.equal(destino(bradescoRecebe('a', 0), [], CONTAS, [{ id: 'ana', nome: 'Ana' }, BETO]), null);
  });

  test('a conta do aviso que falta ou está fora do fluxo de caixa não dá transferência', () => {
    assert.equal(destino(bradescoRecebe('a', 0), [], CONTAS.filter((c) => c.id !== 'brad')), null);
    assert.equal(destino(bradescoRecebe('a', 0), [], CONTAS.map((c) => (c.id === 'brad' ? { ...c, fluxoDeCaixa: false } : c))), null);
  });
});

describe('aviso dos dois bancos', () => {
  test('o par que ainda não foi lançado é absorvido, e diz qual é a outra conta', () => {
    assert.equal(resumo(destino(nubankRecebe('a', 1), [bradescoEnvia('b', 0)])), 'brad>nu+b');
    assert.equal(resumo(destino(bradescoEnvia('b', 5), [nubankRecebe('a', 0, '50,00', 'BETO DE TAL', { status: 'semCadastro' })])), 'brad>nu+a');
  });

  test('com o par já lançado, não lança de novo', () => {
    assert.equal(resumo(destino(nubankRecebe('a', 1), [bradescoEnvia('b', 0, '50,00', 'Ana Conceicao Exemplo', { status: 'lancada' })])), '=b');
  });

  test('o par está em até 5 min, antes ou depois', () => {
    const limite = JANELA_PIX_MS / 1000;
    assert.equal(resumo(destino(nubankRecebe('a', 0), [bradescoEnvia('b', limite)])), 'brad>nu+b');
    assert.equal(resumo(destino(nubankRecebe('a', 0), [bradescoEnvia('b', -limite)])), 'brad>nu+b');
    assert.equal(resumo(destino(nubankRecebe('a', 0), [bradescoEnvia('b', limite + 1)])), 'ambigua');
  });

  test('outro valor, o mesmo sentido, outra pessoa e o aviso descartado não são par', () => {
    const a = nubankRecebe('a', 0);
    assert.equal(resumo(destino(a, [bradescoEnvia('b', 0, '50,01')])), 'ambigua');
    assert.equal(resumo(destino(a, [bradescoRecebe('b', 0)])), 'ambigua');
    assert.equal(resumo(destino(a, [bradescoEnvia('b', 0, '50,00', 'Fulana Exemplo')])), 'ambigua');
    assert.equal(resumo(destino(a, [bradescoEnvia('b', 0, '50,00', 'Ana Conceicao Exemplo', { status: 'ignorada' })])), 'ambigua');
  });

  test('dois Pix iguais seguidos têm cada um o seu par', () => {
    const b1 = bradescoEnvia('b1', 0, '50,00', 'Ana Conceicao Exemplo', { status: 'lancada' });
    const b2 = bradescoEnvia('b2', 25, '50,00', 'Ana Conceicao Exemplo', { status: 'lancada' });
    const a1 = nubankRecebe('a1', 1);
    assert.equal(resumo(destino(a1, [b1, b2])), '=b1');
    const a1Lida: Vizinha = { ...a1, status: 'duplicada', duplicadaDe: 'b1' };
    assert.equal(resumo(destino(nubankRecebe('a2', 2), [b1, b2, a1Lida])), '=b2');
  });

  test('a repetição do aviso e a captura da Carteira não ocupam o lugar do par', () => {
    const b = bradescoEnvia('b', 0, '50,00', 'Ana Conceicao Exemplo', { status: 'lancada' });
    const repetida = bradescoEnvia('b9', 1, '50,00', 'Ana Conceicao Exemplo', { status: 'duplicada', duplicadaDe: 'b' });
    const carteira = aviso('w', 2, 'com.google.android.apps.walletnfcrel', 'Seu Pix de R$ 50,00 foi concluído', 'Você pagou Ana', { status: 'duplicada', duplicadaDe: 'b' });
    assert.equal(resumo(destino(nubankRecebe('a', 3), [b, repetida, carteira])), '=b');
    // A repetição ainda não lida não é par: ela vira duplicada do primeiro aviso.
    const nova = bradescoEnvia('b', 0);
    assert.equal(resumo(destino(nubankRecebe('a', 9), [nova, bradescoEnvia('b9', 8)])), 'brad>nu+b');
  });

  test('lida de novo, a captura fica com o par que já era dela', () => {
    const b = bradescoEnvia('b', 1, '50,00', 'Ana Conceicao Exemplo', { status: 'duplicada', duplicadaDe: 'a' });
    assert.equal(resumo(destino(nubankRecebe('a', 0), [b])), 'brad>nu+b');
    assert.equal(resumo(destino(nubankRecebe('a', 0), [{ ...b, duplicadaDe: 'outra' }])), 'ambigua');
  });
});

describe('a transferência gravada', () => {
  const [nu, , , brad] = CONTAS;
  const quando = new Date('2026-12-16T02:30:00Z'); // 15/12, 23h30 em Brasília

  test('sai da conta de origem, no dia do aviso, com o nome das pessoas', () => {
    assert.deepEqual(lancarTransferencia('abc', nu, brad, 5000, quando, PESSOAS), {
      colecao: 'transactions',
      id: 'cap-abc',
      dados: {
        data: '2026-12-15', descricao: 'Transferência de Ana para Beto', valorCentavos: -5000, status: 'realizado',
        natureza: 'transferencia', origem: 'captura', conta: 'nu', contraConta: 'brad', captura: 'abc',
      },
    });
  });

  test('com a origem fora do fluxo de caixa, a conta é a de destino, e o valor entra', () => {
    const { dados } = lancarTransferencia('abc', { ...nu, fluxoDeCaixa: false }, brad, 5000, quando, PESSOAS);
    assert.equal(dados.conta, 'brad');
    assert.equal(dados.contraConta, 'nu');
    assert.equal(dados.valorCentavos, 5000);
  });

  test('entre contas da mesma pessoa, diz de quem são', () => {
    const { dados } = lancarTransferencia('abc', brad, conta('mp', 'beto', 'mercadopago'), 5000, quando, PESSOAS);
    assert.equal(dados.descricao, 'Transferência entre contas de Beto');
  });
});

describe('o saque', () => {
  const quando = new Date('2026-12-16T02:30:00Z'); // 15/12, 23h30 em Brasília
  const saque = (contas: Conta[]) => lancarSaque('abc', 'bradesco', 5000, quando, contas);
  const doisLados = (contas: Conta[]) => {
    const l = saque(contas);
    return 'semCadastro' in l ? l.semCadastro : `${l.dados.conta}>${l.dados.contraConta}`;
  };
  const semCarteira = CONTAS.filter((c) => c.id !== 'carteira');

  test('passa da conta do banco para a única conta corrente sem banco, de quem ela for', () => {
    assert.deepEqual(saque(CONTAS), {
      colecao: 'transactions',
      id: 'cap-abc',
      dados: {
        data: '2026-12-15', descricao: 'Saque', valorCentavos: -5000, status: 'realizado',
        natureza: 'transferencia', origem: 'captura', conta: 'brad', contraConta: 'carteira', captura: 'abc',
      },
    });
  });

  test('com mais de uma, vale a do titular da conta do saque, se ele tem uma só', () => {
    assert.equal(doisLados([...CONTAS, conta('dinheiro', 'beto', undefined)]), 'brad>dinheiro');
    assert.equal(doisLados([...CONTAS, conta('d1', 'beto', undefined), conta('d2', 'beto', undefined)]), 'semContaDinheiro');
    assert.equal(doisLados([...CONTAS, conta('outra', 'ana', undefined)]), 'semContaDinheiro');
  });

  test('sem conta sem banco, espera: a arquivada e o investimento não contam', () => {
    assert.equal(doisLados(semCarteira), 'semContaDinheiro');
    assert.equal(doisLados([...semCarteira, conta('velha', 'beto', undefined, { arquivada: true })]), 'semContaDinheiro');
    assert.equal(doisLados([...semCarteira, conta('caixinha2', 'beto', undefined, { tipo: 'investimento' })]), 'semContaDinheiro');
  });

  test('com a conta Dinheiro fora do fluxo de caixa, o dinheiro sai dele', () => {
    const l = saque([...semCarteira, conta('dinheiro', 'beto', undefined, { fluxoDeCaixa: false })]);
    assert.ok('dados' in l);
    assert.equal(l.dados.conta, 'brad');
    assert.equal(l.dados.valorCentavos, -5000);
  });

  test('sem a conta do banco, o motivo é o dela', () => {
    assert.equal(doisLados(CONTAS.filter((c) => c.id !== 'brad')), 'semConta');
  });

  test('não é Pix: não procura par em outro banco', () => {
    const s = aviso('s', 0, 'com.bradesco', 'BRADESCO', 'Você fez um saque com o cartão de débito final 9876 de R$ 50,00 no caixa eletrônico 1234567.');
    assert.equal(destino(s, [nubankRecebe('a', 1)]), null);
  });
});
