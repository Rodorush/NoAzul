import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { somar } from './centavos.ts';
import { fimDoMes, type Mes } from './dias.ts';
import { fluxoDoMes } from './fluxoDoMes.ts';
import type { Casa, Conta, Lancamento } from './modelos.ts';
import { relatorioDoMes } from './relatorio.ts';
import { projetar } from './saldoProjetado.ts';

/*
 * O teste de aceitação com a planilha real, que o git ignora: o mesmo do app (`SaldoProjetadoPlanilhaTest.kt`).
 * Ele lê o resultado do leitor e é pulado sem ele. Nenhum valor real fica no código: o gabarito é o
 * S.Acumulado da própria planilha.
 */

type Aba = {
  aba: string;
  mes: Mes;
  erros: unknown[];
  ancora: { conferidaEm: string; valorCentavos: number };
  lancamentos: (Pick<Lancamento, 'data' | 'descricao' | 'valorCentavos' | 'natureza'> & {
    statusPlanilha: Lancamento['status'];
    destino?: { tipo: string } | null;
  })[];
  saldoPlanilha: { finalCentavos: number; menor: { data: string; valorCentavos: number } };
};

const ARQUIVO = new URL('../../../dados-reais/planilha.json', import.meta.url);

const conta = (id: string, tipo: Conta['tipo']): Conta => ({
  id,
  nome: id,
  tipo,
  titular: 'p1',
  banco: null,
  arquivada: false,
  fluxoDeCaixa: tipo === 'caixa',
  mae: null,
  recebeCashback: false,
  chequeEspecialCentavos: null,
});
const CONTAS = [conta('investimento', 'investimento'), conta('outra-caixa', 'caixa')];

/** O lançamento com o status que a planilha mostra, sem a troca do mês fechado. */
function lancamento(l: Aba['lancamentos'][number], i: number): Lancamento {
  const destino = l.destino ? (l.destino.tipo === 'investimento' ? 'investimento' : 'outra-caixa') : null;
  return {
    id: String(i),
    data: l.data,
    descricao: l.descricao,
    valorCentavos: l.valorCentavos,
    status: l.statusPlanilha,
    natureza: l.natureza,
    origem: 'import',
    conta: null,
    categoria: null,
    contraConta: l.natureza === 'transferencia' ? destino : null,
    recorrencia: null,
    cartao: null,
    captura: null,
    valorConfirmado: false,
  };
}

test.skipIf(!existsSync(ARQUIVO))('o saldo final, a última linha do fluxo e o menor saldo de cada aba são os da planilha', () => {
  const { abas } = JSON.parse(readFileSync(ARQUIVO, 'utf8')) as { abas: Aba[] };
  expect(abas.length).toBeGreaterThan(0);
  for (const { aba, mes, erros, ancora, lancamentos, saldoPlanilha } of abas) {
    expect(erros, `erros na aba ${aba}: corrija e rode o planilha.mjs de novo`).toHaveLength(0);
    const movimento = {
      ancoras: [{ conta: null, data: ancora.conferidaEm, valorCentavos: ancora.valorCentavos }],
      lancamentos: lancamentos.map(lancamento),
      contas: CONTAS,
    };
    const projecao = projetar(movimento, `${mes}-01`, fimDoMes(mes));
    const { data, valorCentavos } = saldoPlanilha.menor;
    expect(projecao?.final.saldoCentavos, `saldo final da aba ${aba}`).toBe(saldoPlanilha.finalCentavos);
    expect(projecao?.menor, `menor saldo da aba ${aba}`).toEqual({ data, saldoCentavos: valorCentavos });
    expect(fluxoDoMes(movimento, mes).saldoFinal, `última linha do fluxo da aba ${aba}`).toBe(saldoPlanilha.finalCentavos);
  }
});

test.skipIf(!existsSync(ARQUIVO))('o relatório de cada aba tem as entradas e as saídas dela, sem as transferências', () => {
  const { abas } = JSON.parse(readFileSync(ARQUIVO, 'utf8')) as { abas: Aba[] };
  // As abas juntas, para a média e os outros meses também terem o que somar.
  const lancamentos = abas.flatMap((a) => a.lancamentos.map(lancamento)).map((l, i) => ({ ...l, id: String(i) }));
  const casa: Casa = { pessoas: [], contas: CONTAS, cartoes: [], categorias: [], nomesDosLugares: [], lancamentos, compras: [], recorrencias: [], ancoras: [] };
  for (const { aba, mes, lancamentos: daAba } of abas) {
    const { receitas, despesas } = relatorioDoMes(casa, [], mes, fimDoMes(mes));
    const soma = (entra: boolean) =>
      somar(daAba.filter((l) => l.natureza !== 'transferencia' && l.valorCentavos > 0 === entra).map((l) => l.valorCentavos));
    expect(receitas.valorCentavos, `entradas da aba ${aba}`).toBe(soma(true));
    expect(despesas.valorCentavos, `saídas da aba ${aba}`).toBe(0 - soma(false));
  }
});
