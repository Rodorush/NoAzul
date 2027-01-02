import { expect, test } from 'vitest';
import { casaNoDia } from './casaNoDia.ts';
import { somar } from './centavos.ts';
import { maisMeses, type Mes, mesesDe } from './dias.ts';
import type { Cartao, Casa, Categoria, Compra, Conta, Lancamento } from './modelos.ts';
import { relatorioDoMes } from './relatorio.ts';

/*
 * O que vale para qualquer casa: as partes somam o todo. Os resultados esperados, somados à mão, estão em
 * `casos/relatorio.json`, que o app também lê.
 */

const HOJE = '2027-03-10';

const corrente: Conta = {
  id: 'corrente',
  nome: 'Corrente',
  tipo: 'caixa',
  titular: 'p1',
  banco: null,
  arquivada: false,
  fluxoDeCaixa: true,
  mae: null,
  recebeCashback: false,
  chequeEspecialCentavos: null,
};

const lancamento = (id: string, data: string, valorCentavos: number, resto: Partial<Lancamento> = {}): Lancamento => ({
  id,
  data,
  descricao: id,
  valorCentavos,
  status: 'realizado',
  natureza: valorCentavos > 0 ? 'receita' : 'despesa',
  origem: 'manual',
  conta: 'corrente',
  categoria: null,
  contraConta: null,
  recorrencia: null,
  cartao: null,
  captura: null,
  valorConfirmado: false,
  ...resto,
});

const compra = (id: string, data: string, valorCentavos: number, resto: Partial<Compra> = {}): Compra => ({
  id,
  cartao: 'azul',
  final: null,
  data,
  descricao: id,
  valorCentavos,
  parcelas: 1,
  categoria: null,
  origem: 'captura',
  captura: null,
  estornadaEm: null,
  foraDaMedia: false,
  prevista: false,
  ...resto,
});

const categoria = (id: string, mae: string | null = null, arquivada = false): Categoria => ({ id, nome: id, mae, arquivada });

// Fecha no dia 20 e vence no 28 do mesmo mês.
const azul: Cartao = {
  id: 'azul',
  nome: 'Azul',
  titular: 'p1',
  banco: null,
  finais: [],
  limiteCentavos: null,
  contaDebito: 'corrente',
  diaFechamento: 20,
  diaVencimento: 28,
  arquivada: false,
};

const vazia: Casa = {
  pessoas: [],
  contas: [corrente],
  cartoes: [azul],
  categorias: [
    categoria('moradia'),
    categoria('aluguel', 'moradia'),
    categoria('luz', 'moradia', true),
    categoria('salario'),
    categoria('transporte', null, true),
    categoria('uber', 'transporte'),
  ],
  nomesDosLugares: [],
  lancamentos: [],
  compras: [],
  recorrencias: [],
  ancoras: [],
};

const faturaDoAzul = (mes: Mes, valorCentavos: number) =>
  lancamento(`fatura-azul-${mes}`, `${mes}-28`, valorCentavos, { natureza: 'fatura', cartao: 'azul' });

const casa: Casa = {
  ...vazia,
  lancamentos: [
    lancamento('cashback', '2026-12-13', 1000, { origem: 'captura' }),
    lancamento('salario-1', '2027-01-07', 500000, { categoria: 'salario' }),
    lancamento('salario-2', '2027-02-05', 500000, { categoria: 'salario' }),
    lancamento('salario-3', '2027-03-05', 520000, { categoria: 'salario' }),
    lancamento('aluguel-1', '2027-01-15', -150000, { categoria: 'aluguel' }),
    lancamento('aluguel-2', '2027-02-15', -150000, { categoria: 'aluguel' }),
    lancamento('aluguel-3', '2027-03-15', -150000, { categoria: 'aluguel', status: 'previsto' }),
    lancamento('condominio', '2027-03-08', -40000, { categoria: 'moradia' }),
    lancamento('conta de luz', '2027-01-20', -12000, { categoria: 'luz' }),
    lancamento('aporte', '2027-03-06', -70000, { natureza: 'transferencia', contraConta: 'reserva' }),
    lancamento('resgate', '2027-03-06', 30000, { natureza: 'transferencia', contraConta: 'reserva' }),
    // As compras somam 533,34 em janeiro, 563,33 em fevereiro e 58,34 em março.
    faturaDoAzul('2027-01', -60000),
    faturaDoAzul('2027-02', -56333),
    faturaDoAzul('2027-03', -5000),
    lancamento('Cartão da planilha', '2027-01-10', -80000, { natureza: 'fatura', origem: 'import', conta: null }),
  ],
  compras: [
    compra('geladeira', '2026-12-20', -100000, { parcelas: 3 }),
    compra('tv', '2027-02-25', -100001, { parcelas: 10 }),
    compra('corrida 1', '2027-02-10', -3000, { categoria: 'uber' }),
    compra('corrida 2', '2027-03-02', -2500, { categoria: 'uber' }),
    compra('devolvida', '2027-03-03', -99999, { categoria: 'uber', estornadaEm: '2027-03-04' }),
    compra('devolvida em 3x', '2027-01-05', -60000, { parcelas: 3, estornadaEm: '2027-03-01' }),
  ],
};

const { faturas } = casaNoDia(casa, HOJE);
const noMes = (mes: Mes) => relatorioDoMes(casa, faturas, mes, HOJE);

test('as partes somam o grupo, os grupos somam o total, e os meses somam tudo o que há na casa', () => {
  const meses = mesesDe('2026-11', '2028-01');
  const total = { receitas: 0, despesas: 0 };
  for (const mes of meses) {
    const r = noMes(mes);
    for (const lado of ['receitas', 'despesas'] as const) {
      const { grupos, valorCentavos, podeMudarCentavos, porMes } = r[lado];
      expect(porMes).toEqual(porMes.map((_, i) => somar(grupos.map((g) => g.porMes[i]))));
      expect(somar(grupos.map((g) => g.podeMudarCentavos))).toBe(podeMudarCentavos);
      for (const g of grupos) {
        expect(g.porMes).toEqual(porMes.map((_, i) => somar(g.partes.map((p) => p.porMes[i]))));
        for (const p of g.partes) expect(somar(p.itens.map((i) => i.valorCentavos))).toBe(p.valorCentavos);
      }
      // O que um mês diz dos anteriores é o que cada um deles diz de si.
      expect(porMes).toEqual(porMes.map((_, i) => noMes(maisMeses(mes, -i))[lado].valorCentavos));
      total[lado] += valorCentavos;
    }
  }
  const soma = (natureza: Lancamento['natureza']) =>
    somar(casa.lancamentos.filter((l) => l.natureza === natureza).map((l) => l.valorCentavos));
  expect(total.receitas).toBe(soma('receita'));
  // As faturas que ainda não foram gravadas: as 9 últimas parcelas da tv e a estimativa da de abril, 55,00 em 29 dias.
  expect(total.despesas).toBe(0 - soma('despesa') - soma('fatura') + 9 * 10000 + 5879);
});
