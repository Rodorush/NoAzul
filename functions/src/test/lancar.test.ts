// Onde o aviso reconhecido cai: o cartão pelo final, a conta pelo banco. Fixtures sintéticas.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { diaDe, lancar } from '../lancar.js';
import type { Cartao, Conta } from '../tipos.js';

const QUANDO = new Date('2026-12-16T02:30:00Z'); // 15/12, 23h30 em Brasília
const contas: Conta[] = [
  { id: 'nu', tipo: 'caixa', titular: 'ana', banco: 'nubank', fluxoDeCaixa: true, arquivada: false },
  { id: 'caixinha', tipo: 'investimento', titular: 'ana', banco: 'nubank', fluxoDeCaixa: true, arquivada: false },
  { id: 'brad', tipo: 'caixa', titular: 'ana', banco: 'bradesco', fluxoDeCaixa: true, arquivada: false },
  { id: 'xp', tipo: 'caixa', titular: 'ana', banco: 'xp', fluxoDeCaixa: false, arquivada: false },
  { id: 'itau-velha', tipo: 'caixa', titular: 'ana', banco: 'itau', fluxoDeCaixa: true, arquivada: true },
];
const cartoes: Cartao[] = [
  { id: 'nu-gold', banco: 'nubank', finais: ['1234', '5678'], arquivada: false },
  { id: 'mp', banco: 'mercadopago', finais: [], arquivada: false },
  { id: 'inter-velho', banco: 'inter', finais: ['4321'], arquivada: true },
];

describe('dia', () => {
  test('é o de Brasília, não o de UTC', () => {
    assert.equal(diaDe(QUANDO), '2026-12-15');
    assert.equal(diaDe(new Date('2026-12-16T03:00:00Z')), '2026-12-16');
  });
});

describe('compra no crédito', () => {
  test('cai no cartão do banco que tem o final, à vista, com o id cap-', () => {
    const r = lancar('abc', 'nubank', { tipo: 'credito', valorCentavos: 670, estabelecimento: 'PADARIA', final: '5678' }, QUANDO, contas, cartoes);
    assert.deepEqual(r, {
      colecao: 'purchases',
      id: 'cap-abc',
      dados: { cartao: 'nu-gold', final: '5678', data: '2026-12-15', descricao: 'PADARIA', valorCentavos: -670, parcelas: 1, origem: 'captura', captura: 'abc' },
    });
  });

  test('sem final no aviso, cai no único cartão ativo do banco', () => {
    const r = lancar('abc', 'mercadopago', { tipo: 'credito', valorCentavos: 1000, estabelecimento: 'LOJA' }, QUANDO, contas, cartoes);
    assert.equal('dados' in r && r.dados.cartao, 'mp');
  });

  test('sem final no aviso, a compra leva o único do cartão, e nenhum quando há dois ou não há', () => {
    const final = (finais: string[]) => {
      const aviso = { tipo: 'credito' as const, valorCentavos: 1000, estabelecimento: 'LOJA' };
      const r = lancar('abc', 'mercadopago', aviso, QUANDO, contas, [{ id: 'mp', banco: 'mercadopago', finais, arquivada: false }]);
      assert.ok('dados' in r);
      return r.dados;
    };
    assert.equal(final(['3333']).final, '3333');
    // O campo não vai, em vez de ir vazio: o Firestore recusa o `undefined`.
    assert.ok(!('final' in final(['1111', '2222'])));
    assert.ok(!('final' in final([])));
  });

  test('sem cartão com o final, sem cartão ativo ou com dois, não cai em nenhum', () => {
    const aviso = { tipo: 'credito' as const, valorCentavos: 1, estabelecimento: 'X', final: '0000' };
    assert.deepEqual(lancar('a', 'nubank', aviso, QUANDO, contas, cartoes), { semCadastro: 'semCartao' });
    assert.deepEqual(lancar('a', 'inter', { ...aviso, final: '4321' }, QUANDO, contas, cartoes), { semCadastro: 'semCartao' });
    const dois = [...cartoes, { id: 'mp2', banco: 'mercadopago', finais: [], arquivada: false }];
    assert.deepEqual(lancar('a', 'mercadopago', { ...aviso, final: undefined }, QUANDO, contas, dois), { semCadastro: 'cartaoAmbiguo' });
  });

  test('a descrição perde os espaços repetidos e fica em até 200 caracteres', () => {
    const r = lancar('a', 'mercadopago', { tipo: 'credito', valorCentavos: 1, estabelecimento: `  LOJA   ${'x'.repeat(300)}` }, QUANDO, contas, cartoes);
    assert.ok('dados' in r);
    const descricao = String(r.dados.descricao);
    assert.equal(descricao.length, 200);
    assert.ok(descricao.startsWith('LOJA x'));
  });
});

describe('débito, Pix e TED', () => {
  test('o débito é despesa realizada na conta corrente do banco', () => {
    const r = lancar('d1', 'bradesco', { tipo: 'debito', valorCentavos: 780, estabelecimento: 'PADARIA', final: '9876' }, QUANDO, contas, cartoes);
    assert.deepEqual(r, {
      colecao: 'transactions',
      id: 'cap-d1',
      dados: { data: '2026-12-15', descricao: 'PADARIA', valorCentavos: -780, status: 'realizado', natureza: 'despesa', origem: 'captura', conta: 'brad', captura: 'd1' },
    });
  });

  test('a entrada é receita, e a saída, despesa', () => {
    const entrada = lancar('e1', 'nubank', { tipo: 'entrada', valorCentavos: 31000, descricao: 'Transferência de FULANA' }, QUANDO, contas, cartoes);
    assert.ok('dados' in entrada);
    assert.equal(entrada.dados.natureza, 'receita');
    assert.equal(entrada.dados.valorCentavos, 31000);
    // A caixinha do mesmo banco é investimento: a conta é a corrente.
    assert.equal(entrada.dados.conta, 'nu');
    const saida = lancar('s1', 'bradesco', { tipo: 'saida', valorCentavos: 4700, descricao: 'Pix para BELTRANO' }, QUANDO, contas, cartoes);
    assert.ok('dados' in saida);
    assert.equal(saida.dados.natureza, 'despesa');
    assert.equal(saida.dados.valorCentavos, -4700);
  });

  test('sem conta do banco, com conta fora do fluxo, arquivada ou com duas, não cai em nenhuma', () => {
    const aviso = { tipo: 'saida' as const, valorCentavos: 1, descricao: 'Pix' };
    assert.deepEqual(lancar('a', 'inter', aviso, QUANDO, contas, cartoes), { semCadastro: 'semConta' });
    assert.deepEqual(lancar('a', 'xp', aviso, QUANDO, contas, cartoes), { semCadastro: 'contaForaDoFluxo' });
    assert.deepEqual(lancar('a', 'itau', aviso, QUANDO, contas, cartoes), { semCadastro: 'semConta' });
    const duas = [...contas, { id: 'nu2', tipo: 'caixa', titular: 'ana', banco: 'nubank', fluxoDeCaixa: true, arquivada: false }];
    assert.deepEqual(lancar('a', 'nubank', aviso, QUANDO, duas, cartoes), { semCadastro: 'contaAmbigua' });
  });

  test('o cashback cai na subconta marcada do banco e, sem ela, na conta corrente', () => {
    const cashback = (outras: Partial<Conta>[] = []) => {
      const subconta = { tipo: 'investimento', titular: 'ana', fluxoDeCaixa: false, arquivada: false, recebeCashback: true };
      const daCasa = [...contas, ...outras.map((c, i): Conta => ({ id: `sub${i}`, ...subconta, ...c }))];
      return lancar('c1', 'nubank', { tipo: 'cashback', valorCentavos: 47, descricao: 'Cashback' }, QUANDO, daCasa, cartoes);
    };
    const contaDe = (r: ReturnType<typeof cashback>) => 'dados' in r && r.dados.conta;
    assert.deepEqual(cashback([{ mae: 'nu' }]), {
      colecao: 'transactions',
      id: 'cap-c1',
      dados: { data: '2026-12-15', descricao: 'Cashback', valorCentavos: 47, status: 'realizado', natureza: 'receita', origem: 'captura', conta: 'sub0', captura: 'c1' },
    });
    assert.equal(contaDe(cashback()), 'nu');
    // A sem a marca, a arquivada, a de outro banco e a da conta arquivada não valem.
    assert.equal(contaDe(cashback([{ mae: 'nu', recebeCashback: false }, { mae: 'nu', arquivada: true }, { mae: 'brad' }, { mae: 'itau-velha' }])), 'nu');
    assert.deepEqual(cashback([{ mae: 'nu' }, { mae: 'nu' }]), { semCadastro: 'contaAmbigua' });
    // Com duas correntes do banco, a marca vale onde estiver. Com uma em cada, vale a da que está no fluxo de caixa.
    const parada: Partial<Conta> = { id: 'nu-parada', tipo: 'caixa', banco: 'nubank', recebeCashback: false };
    assert.equal(contaDe(cashback([parada, { mae: 'nu-parada' }])), 'sub1');
    assert.equal(contaDe(cashback([parada, { mae: 'nu-parada' }, { mae: 'nu' }])), 'sub2');
  });

  test('das duas contas do banco, vale a que está no fluxo de caixa', () => {
    const duas = [...contas, { id: 'nu-parada', tipo: 'caixa', titular: 'ana', banco: 'nubank', fluxoDeCaixa: false, arquivada: false }];
    const r = lancar('a', 'nubank', { tipo: 'saida', valorCentavos: 1, descricao: 'Pix' }, QUANDO, duas, cartoes);
    assert.equal('dados' in r && r.dados.conta, 'nu');
  });
});
