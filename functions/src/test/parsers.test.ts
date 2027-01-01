// Parsers de cada banco, com fixtures sintéticas no formato dos avisos reais: nomes, valores e
// finais são inventados.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bradesco } from '../parsers/bradesco.js';
import { lerCarteira } from '../parsers/carteira.js';
import { inter } from '../parsers/inter.js';
import { mercadoPago } from '../parsers/mercadopago.js';
import { nubank } from '../parsers/nubank.js';
import { xp } from '../parsers/xp.js';
import { centavos, nomeComparavel, temValor } from '../valor.js';

describe('valor', () => {
  test('lê o valor com e sem milhar, com e sem centavos', () => {
    assert.equal(centavos('4.321', '09'), 432109);
    assert.equal(centavos('3210', '98'), 321098);
    assert.equal(centavos('187'), 18700);
    assert.equal(centavos('12', '5'), 1250);
    assert.equal(centavos('1.234.567', '89'), 123456789);
  });

  test('compara o nome sem acento, maiúscula nem espaço a mais', () => {
    assert.equal(nomeComparavel('  Conceição  de Tal '), 'CONCEICAO DE TAL');
    assert.equal(nomeComparavel('CONCEICAO DE TAL'), nomeComparavel('Conceição de Tal'));
  });

  test('sabe se o texto tem valor em reais', () => {
    assert.ok(temValor('Compra de R$ 1,00'));
    assert.ok(temValor('R$1.500'));
    assert.ok(!temValor('Aumente seu limite com 7% de cashback'));
  });
});

describe('Nubank', () => {
  test('compra no crédito, com o final do cartão', () => {
    assert.deepEqual(
      nubank('Compra no crédito aprovada', 'Compra de R$ 1.250,90 APROVADA em PADARIA EXEMPLO 12 para o cartão com final 1234.'),
      { tipo: 'credito', valorCentavos: 125090, estabelecimento: 'PADARIA EXEMPLO 12', final: '1234' },
    );
  });

  test('a compra negada é informativa', () => {
    assert.equal(
      nubank('Compra no crédito negada', 'Compra de R$ 125,90 NEGADA em PADARIA EXEMPLO para o cartão com final 1234, pois o limite disponível não é suficiente.'),
      'informativo',
    );
  });

  test('compra no débito, sem final', () => {
    assert.deepEqual(nubank('Compra no débito aprovada', 'Compra de R$ 7,80 em LojaExemplo'), {
      tipo: 'debito',
      valorCentavos: 780,
      estabelecimento: 'LojaExemplo',
    });
    // O mesmo texto com outro título não é a compra no débito.
    assert.equal(nubank('Outro título', 'Compra de R$ 7,80 em LojaExemplo'), null);
  });

  test('transferência recebida, sem o CPF do fim do nome e sem a pessoa quando ele vem', () => {
    assert.deepEqual(
      nubank('Transferência recebida', 'Você recebeu uma transferência de R$ 310,00 de FULANA DE TAL EXEMPLO 12345678901.'),
      { tipo: 'entrada', valorCentavos: 31000, descricao: 'Transferência de FULANA DE TAL EXEMPLO' },
    );
    assert.deepEqual(
      nubank('Transferência recebida', 'Você recebeu uma transferência de R$ 26,00 de BELTRANO EXEMPLO.'),
      { tipo: 'entrada', valorCentavos: 2600, descricao: 'Transferência de BELTRANO EXEMPLO', pessoa: 'BELTRANO EXEMPLO' },
    );
  });

  test('transferência de empresa, com o CPF e o CNPJ, é entrada sem a pessoa', () => {
    assert.deepEqual(
      nubank('Transferência recebida', 'Você recebeu uma transferência de FULANA DE TAL EXEMPLO 12345678901, CNPJ: 12.3**.***/****-** no valor: R$ 1.310,05'),
      { tipo: 'entrada', valorCentavos: 131005, descricao: 'Transferência de FULANA DE TAL EXEMPLO' },
    );
    // Sem o CPF no nome, o CNPJ basta para não ser a conta da pessoa.
    assert.deepEqual(
      nubank('Transferência recebida', 'Você recebeu uma transferência de EMPRESA EXEMPLO LTDA, CNPJ: 12.3**.***/****-** no valor: R$ 26,00.'),
      { tipo: 'entrada', valorCentavos: 2600, descricao: 'Transferência de EMPRESA EXEMPLO LTDA' },
    );
  });

  test('transferência com o CPF escondido é de uma pessoa, que pode ser da casa', () => {
    const recebida = (resto: string) => nubank('Transferência recebida', `Você recebeu uma transferência de ${resto}`);
    assert.deepEqual(recebida('Beltrano de Exemplo, CPF: •••.123.456-•• no valor: R$ 1.310,05'), {
      tipo: 'entrada', valorCentavos: 131005, descricao: 'Transferência de Beltrano de Exemplo', pessoa: 'Beltrano de Exemplo',
    });
    // Só por tolerância: nas capturas, o CPF vem com •, o CNPJ, com *, e o aviso, sem o ponto final.
    assert.deepEqual(recebida('BELTRANO DE EXEMPLO, CPF: ***.123.456-** no valor: R$ 26.'), {
      tipo: 'entrada', valorCentavos: 2600, descricao: 'Transferência de BELTRANO DE EXEMPLO', pessoa: 'BELTRANO DE EXEMPLO',
    });
    assert.deepEqual(recebida('FULANA DE TAL EXEMPLO 12345678901, CNPJ: ••.345.678/0001-•• no valor: R$ 26,00'), {
      tipo: 'entrada', valorCentavos: 2600, descricao: 'Transferência de FULANA DE TAL EXEMPLO',
    });
    assert.equal(recebida('Beltrano de Exemplo, CPF: •••.123.456-••'), null);
  });

  test('transferência da própria pessoa, sem nome', () => {
    assert.deepEqual(nubank('Transferência recebida', 'Recebemos sua transferência de R$ 4.000,04.'), {
      tipo: 'entrada',
      valorCentavos: 400004,
      descricao: 'Transferência recebida',
      propria: true,
    });
  });

  test('o aviso sem formato conhecido não é reconhecido', () => {
    assert.equal(nubank('Seu saldo aumentou! 💰', 'Identificamos transferências na sua conta conectada.'), null);
  });
});

describe('Inter', () => {
  test('compra no crédito, nacional e internacional', () => {
    assert.deepEqual(
      inter('Compra no crédito', 'Olá, Fulano. Você acaba de comprar R$ 21,45 em Exemplo EXEMPLO * PENDING. A compra foi no crédito nacional, com o cartão final 4321.'),
      { tipo: 'credito', valorCentavos: 2145, estabelecimento: 'Exemplo EXEMPLO * PENDING', final: '4321' },
    );
    assert.equal(
      (inter('Compra no crédito', 'Olá, Fulano. Você acaba de comprar R$ 9,00 em LOJA. A compra foi no crédito internacional, com o cartão final 4321.') as { final: string }).final,
      '4321',
    );
  });

  test('a tentativa de compra a reconhecer é informativa', () => {
    assert.equal(inter('Reconhecer transação', 'Houve uma tentativa de compra no valor de R$\u00a0125,90 em LOJA EXEMPLO 12. Clique aqui para mais detalhes.'), 'informativo');
  });

  test('a propaganda com valor não é compra', () => {
    assert.equal(inter('Oferta', 'Garanta 7% de cashback em compras a partir de R$ 50.'), null);
  });
});

describe('Mercado Pago', () => {
  test('compra no cartão de crédito, pelo título, sem final', () => {
    assert.deepEqual(mercadoPago('Você pagou R$ 207,30 a 12.345.678 FULANO DE T', 'O valor vai entrar na próxima fatura do seu Cartão Mercado Pago.'), {
      tipo: 'credito',
      valorCentavos: 20730,
      estabelecimento: '12.345.678 FULANO DE T',
    });
    assert.deepEqual(mercadoPago('Você pagou R$ 187 a LOJA EXEMPLO', 'O valor vai entrar na próxima fatura do seu Cartão Mercado Pago.'), {
      tipo: 'credito',
      valorCentavos: 18700,
      estabelecimento: 'LOJA EXEMPLO',
    });
  });

  test('o estorno, com a loja e o valor do título', () => {
    assert.deepEqual(mercadoPago('LOJA EXEMPLO te devolveu R$ 1.234,56', 'Para mais detalhes, acesse aqui.'), {
      tipo: 'estorno',
      valorCentavos: 123456,
      estabelecimento: 'LOJA EXEMPLO',
    });
    assert.equal(mercadoPago('LOJA EXEMPLO te devolveu R$ 10 em cupons', 'Para mais detalhes, acesse aqui.'), null);
  });

  test('o cashback tem o tipo dele, porque pode ter uma subconta', () => {
    assert.deepEqual(mercadoPago('Você ganhou R$ 0,47 de cashback', 'Continue usando seu Cartão de Crédito Mercado Pago para ganhar mais.'), {
      tipo: 'cashback',
      valorCentavos: 47,
      descricao: 'Cashback Mercado Pago',
    });
  });

  test('o Pix recebido entra na conta, com o nome de quem mandou', () => {
    assert.deepEqual(mercadoPago('Você recebeu R$ 1.234,50', 'O valor que Fulana de Tal te transferiu via Pix já está rendendo.'), {
      tipo: 'entrada',
      valorCentavos: 123450,
      descricao: 'Pix de Fulana de Tal',
      pessoa: 'Fulana de Tal',
    });
  });

  test('o mesmo título sem o texto do Pix não é entrada', () => {
    assert.equal(mercadoPago('Você recebeu R$ 20', 'Use na sua próxima compra no Mercado Livre.'), null);
    assert.equal(mercadoPago('Você recebeu R$ 20', 'Peça para quem te transferiu via Pix e ganhe mais.'), null);
    assert.equal(mercadoPago('Você recebeu R$ 20 de desconto', 'O valor que Fulana te transferiu via Pix já está rendendo.'), null);
  });

  test('a fatura fechada e a propaganda com valor são informativas', () => {
    assert.equal(mercadoPago('Você já pode pagar seu cartão', 'A fatura fechou e vence em 21 de dezembro'), 'informativo');
    assert.equal(mercadoPago('Vai deixar o prêmio passar?', 'Concorra ao prêmio de R$ 800 mil.'), 'informativo');
    assert.equal(mercadoPago('Você tem um empréstimo pré-aprovado!', 'Aproveite seus R$ 1.500.'), 'informativo');
    assert.equal(mercadoPago('Compre, raspe e ganhe mais!', 'A partir de R$ 50 no Mercado Livre.'), 'informativo');
    assert.equal(mercadoPago('Concorra a R$800.000! 💳', 'Você já acumulou 123 número(s) da sorte. Clique aqui e participe da compra da sorte!'), 'informativo');
    assert.equal(mercadoPago('Seu crédito segue disponível! ✅', 'Financie o seu carro hoje mesmo com o seu crédito aprovado de R$50.000.'), 'informativo');
    assert.equal(mercadoPago('Parcele suas compras feitas à vista', 'Fulano de Tal, você tem 3 compras elegíveis somando R$ 450 para parcelar. Veja agora.'), 'informativo');
    assert.equal(mercadoPago('Aproveite seus R$ 1.500 disponivell! 🤑', 'Aproveite o Mercado Parcelado para comprar agora e pagar em até 12x 🛍️✨'), 'informativo');
    assert.equal(mercadoPago('Você tem R$ 1.500 disponíveis⚡', 'Aproveite e parcele suas compras como quiser — fácil, rápido e no seu tempo.'), 'informativo');
    assert.equal(mercadoPago('R$ 1.500 para usar com Mercado Parcelado 💳', 'Aproveite antes que expire, use já para comprar o que quiser!'), 'informativo');
  });

  test('o pagamento sem a fatura do cartão não é reconhecido', () => {
    assert.equal(mercadoPago('Você pagou R$ 11,00 a LOJA', 'O dinheiro saiu da sua conta.'), null);
    // A palavra de propaganda no nome da loja não descarta o pagamento.
    assert.equal(mercadoPago('Você pagou R$ 11,00 a LOJA PROMOÇÃO', 'O dinheiro saiu da sua conta.'), null);
    assert.equal(mercadoPago('Você pagou R$ 11,00 a LOJA', 'O dinheiro saiu do seu cofrinho.'), null);
    assert.equal(mercadoPago('Você pagou R$ 11,00 a LOTERIA DA SORTE', 'O dinheiro saiu da sua conta.'), null);
    // Nem o aviso de dinheiro num formato que ainda não tem parser.
    assert.equal(mercadoPago('Pix enviado', 'Você enviou R$ 11,00 para LOTERIA DA SORTE.'), null);
    assert.equal(mercadoPago('Parcela paga', 'Você pagou R$ 11,00 do Mercado Parcelado.'), null);
    assert.equal(mercadoPago('Pix enviado', 'Você enviou R$ 11,00 para Fulano de Tal. Aproveite o Mercado Parcelado.'), null);
    assert.equal(mercadoPago('Dinheiro de volta', 'Você recebeu R$ 11,00 pelas suas compras elegíveis.'), null);
    assert.equal(mercadoPago('Você recebeu R$ 11,00', 'Aproveite: o dinheiro já está rendendo.'), null);
    assert.equal(mercadoPago('Você pagou R$ 11,00 com Mercado Parcelado', 'Aproveite antes que expire o prazo para antecipar parcelas.'), null);
    assert.deepEqual(mercadoPago('Você pagou R$ 11,00 a LOTERIA DA SORTE', 'O valor vai entrar na próxima fatura do seu Cartão Mercado Pago.'), {
      tipo: 'credito',
      valorCentavos: 1100,
      estabelecimento: 'LOTERIA DA SORTE',
    });
  });
});

describe('Bradesco', () => {
  test('compra no débito, com o final do cartão', () => {
    assert.deepEqual(bradesco('BRADESCO', 'Você fez uma compra com seu cartão de débito final 9876, de R$ 11,00, em: ESTACIONAMENTO EX.'), {
      tipo: 'debito',
      valorCentavos: 1100,
      estabelecimento: 'ESTACIONAMENTO EX',
      final: '9876',
    });
  });

  test('saque no caixa eletrônico', () => {
    assert.deepEqual(bradesco('BRADESCO', 'Você fez um saque com o cartão de débito final 9876 de R$ 1.200,00 no caixa eletrônico 1234567.'), {
      tipo: 'saque',
      valorCentavos: 120000,
    });
  });

  test('Pix recebido e enviado', () => {
    assert.deepEqual(bradesco('Pix recebido', 'Você recebeu um Pix de R$ 11,00 de Fulana de Tal'), {
      tipo: 'entrada',
      valorCentavos: 1100,
      descricao: 'Pix de Fulana de Tal',
      pessoa: 'Fulana de Tal',
    });
    assert.deepEqual(bradesco('Pix enviado', 'Você enviou um Pix de R$ 4.321,09 pra Beltrano Exemplo'), {
      tipo: 'saida',
      valorCentavos: 432109,
      descricao: 'Pix para Beltrano Exemplo',
      pessoa: 'Beltrano Exemplo',
    });
  });

  test('TED recebida, só com o banco de origem', () => {
    assert.deepEqual(bradesco('BRADESCO', 'Você recebeu uma transferência (TED) de R$ 3210,98 do banco 999, agência 12, conta 345678.'), {
      tipo: 'entrada',
      valorCentavos: 321098,
      descricao: 'TED do banco 999',
    });
  });

  test('o aviso sem formato conhecido não é reconhecido', () => {
    assert.equal(bradesco('BRADESCO', 'Vimos que você transferiu dinheiro para outro banco.'), null);
  });
});

describe('XP', () => {
  test('Pix recebido, com o nome de quem tem CPF, que pode ser da casa', () => {
    const pix = (documento: string, valor: string) => xp('Pix recebido', `Você recebeu um Pix de Fulana de Exemplo, ${documento} de R$ ${valor}.`);
    assert.deepEqual(pix('CPF: ***.123.456-**', '1.234,56'), {
      tipo: 'entrada', valorCentavos: 123456, descricao: 'Pix de Fulana de Exemplo', pessoa: 'Fulana de Exemplo',
    });
    assert.deepEqual(pix('CNPJ: 12.345.678/0001-90', '7'), { tipo: 'entrada', valorCentavos: 700, descricao: 'Pix de Fulana de Exemplo' });
    assert.equal(xp('Outro título', 'Você recebeu um Pix de Fulana de Exemplo, CPF: ***.123.456-** de R$ 5,00.'), null);
  });

  test('o aviso da fatura é informativo', () => {
    assert.equal(xp('Cartão XP', 'Sua fatura de dezembro possui saldo menor ou igual a R$ 10. Por isso, você não precisará pagá-la.'), 'informativo');
    assert.equal(xp('Cartão XP', 'Outro aviso com R$ 10.'), null);
  });
});

describe('Carteira do Google', () => {
  test('compra por aproximação, com o NBSP depois do R$', () => {
    assert.equal(lerCarteira('PADARIA EXEMPLO', 'R$\u00a04,20 com Banco Exemplo Mastercard ••1234'), 420);
    assert.equal(lerCarteira('POSTO EXEMPLO 1', 'R$\u00a01.250,21 com Banco Exemplo Elo Internacional'), 125021);
  });

  test('Pix por aproximação', () => {
    assert.equal(lerCarteira('Seu Pix de R$\u00a047,00 foi concluído', 'Você pagou Fulana Exemplo'), 4700);
  });

  test('a compra recusada é informativa', () => {
    assert.equal(lerCarteira('PADARIA EXEMPLO', 'RECUSADA: R$\u00a0125,90 com Banco Exemplo Mastercard ••1234'), 'informativo');
  });

  test('outro formato não é lido', () => {
    assert.equal(lerCarteira('', 'R$\u00a04,20 com Banco Exemplo'), null);
    assert.equal(lerCarteira('Seu Pix de R$ 47,00 foi concluído', 'Pix agendado'), null);
    assert.equal(lerCarteira('Reembolso', 'Você recebeu R$ 5,00 de volta'), null);
  });
});
