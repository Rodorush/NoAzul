import { expect, test, vi } from 'vitest';
import type { Casa, Recorrencia } from '../regras/modelos.ts';
import type { Resultado } from './gravacao.ts';
import type { CasaLida } from './observarCasa.ts';
import { geradorDoPrevisto } from './useGeracao.ts';

const HOJE = '2026-12-18';

const recorrencia = (id: string, resto: Partial<Recorrencia> = {}): Recorrencia => ({
  id,
  descricao: id,
  valorCentavos: -100,
  natureza: 'despesa',
  regra: 'fixo',
  dia: 25,
  inicio: null,
  conta: null,
  categoria: null,
  geradoAte: null,
  contraConta: null,
  arquivada: false,
  valorConfirmado: false,
  ...resto,
});
const lida = (recorrencias: Recorrencia[], aoVivo = true): CasaLida => {
  const casa: Casa = { pessoas: [], contas: [], cartoes: [], categorias: [], nomesDosLugares: [], lancamentos: [], compras: [], recorrencias, ancoras: [] };
  return { casa, pendentes: [], aoVivo };
};

/** O gerador, com o que ele pediu e a resposta de cada pedido na mão do teste. */
function montar() {
  const respostas: ((resultado: Resultado) => void)[] = [];
  const gerarPrevisto = vi.fn((_id: string) => new Promise<Resultado>((responder) => void respostas.push(responder)));
  const pedidos = () => gerarPrevisto.mock.calls.map(([id]) => id);
  const responder = async (resultado: Resultado) => {
    respostas.shift()!(resultado);
    await new Promise((seguir) => setTimeout(seguir));
  };
  return { gerar: geradorDoPrevisto({ gerarPrevisto }), gerarPrevisto, pedidos, responder };
}

test('pede o que falta de cada recorrência, e nada da que está em dia, arquivada ou com a conta fora do fluxo', () => {
  const { gerar, gerarPrevisto, pedidos } = montar();
  const casa = lida([
    recorrencia('nova'),
    recorrencia('de novembro', { geradoAte: '2026-12' }),
    recorrencia('em dia', { geradoAte: '2027-01' }),
    recorrencia('arquivada', { arquivada: true }),
    recorrencia('sem conta no fluxo', { conta: 'c1' }),
  ]);
  gerar(casa, HOJE);
  expect(pedidos()).toEqual(['nova', 'de novembro']);
  expect(gerarPrevisto).toHaveBeenCalledWith('nova', casa.casa.contas, HOJE);
});

test('a mesma não vai duas vezes ao mesmo tempo, e a que falhou vai de novo na mudança seguinte', async () => {
  const { gerar, pedidos, responder } = montar();
  gerar(lida([recorrencia('a')]), HOJE);
  gerar(lida([recorrencia('a'), recorrencia('b')]), HOJE);
  expect(pedidos()).toEqual(['a', 'b']);
  await responder('semConexao');
  expect(pedidos()).toEqual(['a', 'b']);
  gerar(lida([recorrencia('a'), recorrencia('b')]), HOJE);
  expect(pedidos()).toEqual(['a', 'b', 'a']);
});

test('sem conexão, espera ela voltar', () => {
  const { gerar, pedidos } = montar();
  gerar(lida([recorrencia('a')], false), HOJE);
  expect(pedidos()).toEqual([]);
  gerar(lida([recorrencia('a')]), HOJE);
  expect(pedidos()).toEqual(['a']);
});

test('a virada do mês gera o mês novo', () => {
  const { gerar, pedidos } = montar();
  const emDia = lida([recorrencia('a', { geradoAte: '2027-01' })]);
  gerar(emDia, '2026-12-31');
  expect(pedidos()).toEqual([]);
  gerar(emDia, '2027-01-01');
  expect(pedidos()).toEqual(['a']);
});
