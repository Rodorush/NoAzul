import { type Dia, mesDe } from '../../regras/dias.ts';
import { COLUNAS, type ColunaDoFechamento, type Fechamento, type FechamentoDoMes } from '../../regras/fechamentoDoMes.ts';
import type { Fatura } from '../../regras/faturas.ts';
import type { ItemDoFechamento, LinhaDoFechamento } from '../../regras/itensDoFechamento.ts';
import type { Categoria } from '../../regras/modelos.ts';
import type { Grupo, ItemDoRelatorio, Relatorio, Saldo, Soma } from '../../regras/relatorio.ts';
import { marcaDoPush, type Nomes } from '../comum/opcoes.ts';
import { ATE_O_LIMITE, TEXTO_DA_CONFERENCIA, textoDaConta, textoDoItem } from '../fluxo/textos.ts';
import { diaEMes, diaMesEAno, mesPorExtenso, reais } from '../formatos.ts';

/* Os textos dos relatórios. */

export type Lado = 'receitas' | 'despesas';

export const TITULO: Record<Lado | 'resultado', string> = { receitas: 'Receitas', despesas: 'Despesas', resultado: 'Resultado' };

export const SALDO_POR_CATEGORIA = 'Saldo por categoria';

/** A pergunta que cada parte do relatório responde, embaixo do título dela. */
export const PERGUNTA = {
  fechamento: 'Quanto tínhamos, o que mudou e quanto fica no fim do mês?',
  receitas: 'Quanto ganhamos neste mês?',
  despesas: 'Quanto gastamos neste mês?',
  resultado: 'Quanto ganhamos a mais do que gastamos neste mês?',
  saldoPorCategoria: 'O que deu lucro e o que deu prejuízo?',
  porDespesa: 'Em que gastamos?',
  porReceita: 'De onde veio o dinheiro?',
};

const SOBRE_O_SALDO =
  'Cada coluna já inclui a anterior. O realizado é o que já aconteceu. O confirmado soma o previsto de valor confirmado, e o projetado, também o que ainda pode mudar, como a conta de luz e a fatura sem o valor do banco.';

const SOBRE_O_INICIAL = 'O saldo inicial muda de uma coluna para outra porque há previsto de antes deste mês.';

export const SEM_SALDO = 'Sem conferência até o fim deste mês, não há saldo.';

const SOBRE_O_CALCULADO =
  'Sem conferência antes deste mês, o saldo inicial é calculado pelos lançamentos. O que faltou lançar até a primeira conferência está dentro dele.';

const SOBRE_O_SEM_LANCAMENTO =
  'Sem lançamento é a diferença entre os saldos conferidos e os lançamentos. Ela fica fora do resultado e diminui quando se lança o que falta, com data de até o dia dela no fluxo de caixa, ou se põe a conta no lançamento que está sem.';

const SOBRE_O_FORA_DO_SALDO =
  'Fora do saldo é o que se lançou sem conta, ou numa conta antes da primeira conferência dela. Depois de conferir todas as contas, o que se lança assim já entra no saldo.';

export const NOME_DA_COLUNA: Record<ColunaDoFechamento, string> = {
  realizado: 'Realizado',
  confirmado: 'Confirmado',
  projetado: 'Projetado',
};

export const NOME_DA_LINHA: Record<LinhaDoFechamento, string> = {
  receitas: TITULO.receitas,
  despesas: TITULO.despesas,
  transferencias: 'Transferências',
  primeiraConferencia: TEXTO_DA_CONFERENCIA.primeiraConferencia.nome,
  semLancamento: TEXTO_DA_CONFERENCIA.semLancamento.nome,
  foraDoSaldo: 'Fora do saldo',
};

const lados = (fechamento: FechamentoDoMes) => COLUNAS.map((coluna) => fechamento[coluna]);

/**
 * Uma linha do quadro que vai do saldo inicial ao final, com o valor de cada coluna e o sinal do que ela faz no saldo.
 *
 * @property linha a que se abre na lista de cada valor, ou `null` no saldo inicial e no final.
 */
export type LinhaDoQuadro = { linha: LinhaDoFechamento | null; nome: string; valores: number[] };

/** O caminho do saldo inicial ao final. O que pode não haver no mês, como a transferência, só entra quando há. */
export function linhasDoFechamento(fechamento: FechamentoDoMes): LinhaDoQuadro[] {
  const saldo = (nome: string, valor: (f: Fechamento) => number) => ({ linha: null, nome, valores: lados(fechamento).map(valor) });
  const linha = (qual: LinhaDoFechamento, valor: (f: Fechamento) => number) => ({ ...saldo(NOME_DA_LINHA[qual], valor), linha: qual });
  const opcionais = [
    linha('transferencias', (f) => f.transferenciasCentavos),
    linha('primeiraConferencia', (f) => f.primeiraConferenciaCentavos),
    linha('semLancamento', (f) => f.semLancamentoCentavos),
    linha('foraDoSaldo', (f) => f.foraDoSaldoCentavos),
  ];
  return [
    saldo('Saldo inicial', (f) => f.inicialCentavos),
    linha('receitas', (f) => f.receitasCentavos),
    linha('despesas', (f) => 0 - f.despesasCentavos),
    ...opcionais.filter(({ valores }) => valores.some((valor) => valor !== 0)),
    saldo('Saldo final', (f) => f.finalCentavos),
  ];
}

const SOBRE_A_COLUNA: Record<ColunaDoFechamento, string> = {
  realizado: 'O que já aconteceu.',
  confirmado: 'O que já aconteceu e o previsto de valor confirmado.',
  projetado: 'O confirmado e o que ainda pode mudar.',
};

/** O que explica a lista de um valor do quadro. */
export function notaDaLista(linha: LinhaDoFechamento, coluna: ColunaDoFechamento): string {
  switch (linha) {
    case 'receitas':
    case 'despesas':
      return SOBRE_A_COLUNA[coluna];
    case 'transferencias':
      return `${SOBRE_A_COLUNA[coluna]} A transferência entre duas contas do fluxo de caixa não muda o total e não entra aqui.`;
    case 'primeiraConferencia':
      return 'O que uma conta já tinha antes da primeira conferência dela, fora os lançamentos.';
    case 'semLancamento':
      return SOBRE_O_SEM_LANCAMENTO;
    case 'foraDoSaldo':
      return `${SOBRE_O_FORA_DO_SALDO} O sinal vem trocado, porque aqui se desconta o que já conta nas outras linhas.`;
  }
}

/**
 * O que explica o quadro: as colunas e, quando há, o saldo inicial que muda de uma para outra ou é calculado, o que
 * falta lançar e o que não conta.
 */
export function notasDoFechamento(fechamento: FechamentoDoMes): string[] {
  const ha = (valor: (f: Fechamento) => number) => lados(fechamento).some((f) => valor(f) !== 0);
  const iniciais = new Set(lados(fechamento).map((f) => f.inicialCentavos));
  return [
    SOBRE_O_SALDO,
    ...(iniciais.size > 1 ? [SOBRE_O_INICIAL] : []),
    ...(fechamento.calculado ? [SOBRE_O_CALCULADO] : []),
    ...(ha((f) => f.semLancamentoCentavos) ? [SOBRE_O_SEM_LANCAMENTO] : []),
    ...(ha((f) => f.foraDoSaldoCentavos) ? [SOBRE_O_FORA_DO_SALDO] : []),
  ];
}

export const SEM_NADA: Record<Lado, string> = {
  receitas: 'Nenhuma receita neste mês nem nos 12 anteriores.',
  despesas: 'Nenhuma despesa neste mês nem nos 12 anteriores.',
};

export const SOBRE_O_SALDO_DA_CATEGORIA = 'O que entrou menos o que saiu nesta categoria, com o previsto junto.';

/** O que há nas linhas que não são uma categoria. */
export const SOBRE_O_GRUPO: Partial<Record<Grupo['tipo'], string>> = {
  semCompra:
    'O que as faturas com o valor do banco cobraram além das compras lançadas: tarifa, juros ou compra que faltou lançar. Com o sinal de menos, o banco cobrou menos que as compras.',
  estimativa:
    'O que as faturas abertas e as próximas ainda devem receber de compras até fechar, pela média por dia de cada cartão. A compra nova vai para a categoria dela, e a estimativa diminui.',
};

const DOS_OUTROS: Record<Exclude<Grupo['tipo'], 'categoria'>, string> = {
  semCategoria: 'Sem categoria',
  semCompra: 'Fatura sem compra lançada',
  estimativa: 'Estimativa das faturas abertas',
};

/** O nome da linha do relatório com este [id], que é o de uma categoria ou um dos outros tipos dela. */
export function nomeDoGrupo(id: string, categorias: readonly Categoria[]): string {
  if (id === 'semCategoria' || id === 'semCompra' || id === 'estimativa') return DOS_OUTROS[id];
  return categorias.find((c) => c.id === id)?.nome ?? DOS_OUTROS.semCategoria;
}

/**
 * O nome de uma das [partes] da categoria: a subcategoria, ou o que foi posto direto na categoria. Sem subcategoria
 * nenhuma, a parte é a categoria toda, e o nome é `null`.
 */
export function nomeDaParte(id: string | null, partes: readonly unknown[], categorias: readonly Categoria[]): string | null {
  if (id === null && partes.length === 1) return null;
  return categorias.find((c) => c.id === id)?.nome ?? 'Sem subcategoria';
}

/** De que meses a média é, em que mês conta a compra no cartão e, num mês que ainda não acabou, o que há do previsto. */
export function textoDaMedia({ mes, mesesDaMedia }: Relatorio, hoje: Dia): string {
  const [ultimo, primeiro] = [mesesDaMedia[0], mesesDaMedia[mesesDaMedia.length - 1]];
  const daMedia =
    ultimo === undefined
      ? 'Sem média ainda: ela precisa de um mês inteiro antes deste, e o primeiro mês da casa não conta.'
      : ultimo === primeiro
        ? `A média é de 1 mês: ${mesPorExtenso(ultimo)}.`
        : `A média é de ${mesesDaMedia.length} meses: de ${mesPorExtenso(primeiro)} a ${mesPorExtenso(ultimo)}.`;
  const comACompra = `${daMedia} A compra no cartão conta no mês em que a fatura dela é paga.`;
  return mes < mesDe(hoje) ? comACompra : `${comACompra} O valor em destaque é o confirmado. O projetado e os valores por categoria somam também o que ainda pode mudar, com a estimativa das faturas abertas.`;
}

/** "média R$ 90,00", ou `null` quando nenhum mês conta nela. */
export function textoMedia(centavos: number | null): string | null {
  return centavos === null ? null : `média ${reais(centavos)}`;
}

/** "12 meses R$ 90,00", com o mês à vista entre eles. */
export const textoEm12Meses = ({ em12MesesCentavos }: Saldo): string => `12 meses ${reais(em12MesesCentavos)}`;

/** "projetado R$ 90,00", com o que ainda pode mudar, ou `null` quando ele é o próprio valor confirmado. */
export function textoProjetado({ valorCentavos, podeMudarCentavos }: Soma): string | null {
  return podeMudarCentavos === 0 ? null : `projetado ${reais(valorCentavos)}`;
}

/**
 * Um item do relatório como a tela o mostra.
 *
 * @property id o do lançamento ou da compra, ou `null` na fatura e na estimativa, que se abrem no fluxo de caixa.
 */
export type ItemNaTela = { chave: string; id: string | null; nome: string; detalhe: string; valorCentavos: number };

/** Um item da lista de um valor do quadro, com o sinal do que ele faz no saldo. O que a conferência achou não se abre. */
export function itemDoFechamentoNaTela({ data, valorCentavos, item }: ItemDoFechamento, linha: LinhaDoFechamento, nomes: Nomes): ItemNaTela {
  if (item !== null) return { ...itemNaTela(item, nomes, true), valorCentavos };
  const detalhe = linha === 'primeiraConferencia' || linha === 'semLancamento' ? TEXTO_DA_CONFERENCIA[linha].detalhe : '';
  return { chave: data, id: null, nome: `Conferência de ${diaMesEAno(data)}`, detalhe, valorCentavos };
}

/** De que dia é a [fatura] na lista de um valor do quadro, e se o valor dela ainda pode mudar. */
export function detalheDaFatura({ noFluxo }: Fatura, itens: readonly ItemDoFechamento[]): string {
  const dia = diaMesEAno(noFluxo.data);
  if (noFluxo.status === 'realizado') return `paga em ${dia}`;
  return `prevista para ${dia} · ${itens.some(({ item }) => item?.podeMudar) ? 'pode mudar' : 'confirmado'}`;
}

/**
 * @param noQuadro se o item vai na lista de um valor do quadro "Como o mês fecha". Ela mistura as categorias, e por isso
 * diz a do item. A fatura da compra já está em cima dela.
 */
export function itemNaTela(item: ItemDoRelatorio, nomes: Nomes, noQuadro = false): ItemNaTela {
  const { data, valorCentavos, previsto } = item;
  const certeza = previsto && (item.podeMudar ? 'pode mudar' : 'confirmado');
  const juntas = (...partes: (string | false | null)[]) => partes.filter((parte) => parte).join(' · ');
  const dia = diaMesEAno(data);
  if (item.tipo === 'fatura') {
    const { id, descricao, origem, valorCentavos: cobrado } = item.fatura;
    const detalhe =
      item.comprasCentavos === 0
        ? 'nenhuma compra lançada'
        : item.comprasCentavos > 0
          ? `os estornos passam das compras em ${reais(item.comprasCentavos)}`
          : `o banco cobrou ${reais(0 - cobrado)}, e as compras somam ${reais(0 - item.comprasCentavos)}`;
    return {
      chave: id,
      id: null,
      nome: descricao,
      detalhe: juntas(dia, previsto && 'prevista', certeza, origem === 'import' && 'planilha', detalhe),
      valorCentavos,
    };
  }
  if (item.tipo === 'compra') {
    const { compra, parcela } = item.item;
    return {
      // O crédito do estorno pode cair no mesmo mês da compra dele.
      chave: `${compra.id}-${parcela}`,
      id: compra.id,
      nome: textoDoItem(item.item, nomes).nome,
      detalhe: juntas(
        dia,
        compra.prevista && 'prevista',
        item.podeMudar && 'pode mudar',
        marcaDoPush(compra, nomes),
        noQuadro ? nomes.categoria(compra.categoria) : `fatura ${item.fatura.cartao.nome} de ${diaEMes(item.fatura.noFluxo.data)}`,
      ),
      valorCentavos,
    };
  }
  if (item.tipo === 'estimativa') {
    const { lancamento, projecao } = item.fatura;
    const { dias = 0, porDiaCentavos = 0, noLimite = false } = projecao ?? {};
    const media = `${reais(0 - porDiaCentavos)} por dia em ${dias} ${dias === 1 ? 'dia' : 'dias'}${noLimite ? ATE_O_LIMITE : ''}`;
    return { chave: lancamento.id, id: null, nome: lancamento.descricao, detalhe: juntas(dia, certeza, media), valorCentavos };
  }
  const { lancamento: l } = item;
  return {
    chave: l.id,
    // A fatura se abre no fluxo de caixa.
    id: l.natureza === 'fatura' ? null : l.id,
    nome: nomes.lugar(l) ?? l.descricao,
    detalhe: juntas(
      dia,
      previsto && 'previsto',
      certeza,
      l.origem === 'import' && 'planilha',
      marcaDoPush(l, nomes),
      l.recorrencia !== null && 'recorrente',
      noQuadro && nomes.categoria(l.categoria),
      textoDaConta(l, nomes),
    ),
    valorCentavos,
  };
}
