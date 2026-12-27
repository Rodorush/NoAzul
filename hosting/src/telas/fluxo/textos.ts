import type { Conferencia, ContaNaConferencia } from '../../regras/conferencia.ts';
import { type Dia, maisMeses } from '../../regras/dias.ts';
import { aberta, type Fatura, type ItemDaFatura, itensDe, mesDaCompra, vencimento } from '../../regras/faturas.ts';
import type { Coluna, LinhaDoFluxo } from '../../regras/fluxoDoMes.ts';
import { avisoNoVermelho, type MenorSaldo } from '../../regras/menorSaldo.ts';
import type { LugarConhecido } from '../../regras/lugaresConhecidos.ts';
import type { Cartao, Casa, Categoria, Compra } from '../../regras/modelos.ts';
import type { Motivo, Pendente } from '../../regras/pendente.ts';
import { deEPara } from '../../regras/transferencia.ts';
import { diaEMes, diaMesEAno, reais } from '../formatos.ts';

/* Os textos do fluxo de caixa, com as palavras do app (`strings.xml`). */

const DESCONHECIDO = '(não encontrado)';

const TEXTO_DA_COLUNA: Record<Coluna, string> = {
  aReceber: 'a receber',
  recebido: 'recebido',
  aPagar: 'a pagar',
  pago: 'pago',
};

/** O nome das contas, dos cartões e das categorias pelo id. */
export type Nomes = {
  conta: (id: string | null) => string;
  cartao: (id: string | null) => string | null;
  categoria: (id: string | null) => string | null;
};

export function nomesDe({ contas, cartoes, categorias }: Pick<Casa, 'contas' | 'cartoes' | 'categorias'>): Nomes {
  const porConta = new Map(contas.map((c) => [c.id, c.nome]));
  const porCartao = new Map(cartoes.map((c) => [c.id, c.nome]));
  const porCategoria = nomesDasCategorias(categorias);
  return {
    conta: (id) => (id === null ? 'Sem conta' : (porConta.get(id) ?? DESCONHECIDO)),
    cartao: (id) => (id === null ? null : (porCartao.get(id) ?? null)),
    categoria: (id) => (id === null ? null : (porCategoria.get(id) ?? null)),
  };
}

/** A subcategoria vem com a categoria: "Transporte › Uber". */
export function nomesDasCategorias(categorias: readonly Categoria[]): Map<string, string> {
  const porId = new Map(categorias.map((c) => [c.id, c.nome]));
  return new Map(categorias.map((c) => [c.id, c.mae === null ? c.nome : `${porId.get(c.mae) ?? DESCONHECIDO} › ${c.nome}`]));
}

/**
 * Uma linha do fluxo de caixa como a tela a mostra.
 *
 * @property marcas o que não tem coluna própria na tela larga: o fechamento da fatura, a projeção e a origem.
 * @property detalhe tudo numa linha só, como no app, para a tela estreita.
 * @property aRealizar se o ✓ aparece: o previsto lançado à mão. A fatura que os estornos zeraram não tem o que
 * pagar, e a projetada ainda é estimativa.
 */
export type LinhaNaTela = {
  id: string;
  dia: string;
  descricao: string;
  situacao: string;
  marcas: string[];
  categoria: string | null;
  conta: string | null;
  detalhe: string;
  valor: number;
  saldo: number | null;
  previsto: boolean;
  ehFatura: boolean;
  aRealizar: boolean;
};

/** @param faturas as faturas dos cartões, pelo id. */
export function linhaNaTela(linha: LinhaDoFluxo, faturas: ReadonlyMap<string, Fatura>, nomes: Nomes, hoje: Dia): LinhaNaTela {
  const l = linha.lancamento;
  const previsto = l.status === 'previsto';
  const fatura = l.cartao === null ? undefined : faturas.get(l.id);
  const marcas = [
    fatura && previsto && textoFechamento(fatura, hoje),
    fatura?.projecao && textoProjetada(fatura),
    l.origem === 'import' && 'planilha',
    l.origem === 'captura' && 'push',
    l.recorrencia !== null && 'recorrente',
  ].filter((marca) => typeof marca === 'string');

  const dia = diaEMes(l.data);
  const situacao = TEXTO_DA_COLUNA[linha.coluna];
  const categoria = nomes.categoria(l.categoria);
  const conta = textoDaConta(l, nomes);
  return {
    id: l.id,
    dia,
    descricao: l.descricao,
    situacao,
    marcas,
    categoria,
    conta,
    detalhe: [dia, situacao, ...marcas, categoria, conta].filter((parte) => parte !== null).join(' · '),
    valor: linha.valor,
    saldo: linha.saldo,
    previsto,
    ehFatura: fatura !== undefined,
    aRealizar: previsto && l.origem === 'manual' && l.valorCentavos !== 0 && (fatura?.projecao ?? null) === null,
  };
}

/** A conta do lançamento ou, na transferência, de onde e para onde o dinheiro vai. A conta `null` é o caixa todo. */
function textoDaConta({ natureza, conta, contraConta, valorCentavos }: LinhaDoFluxo['lancamento'], nomes: Nomes): string | null {
  if (natureza !== 'transferencia') return conta === null ? null : nomes.conta(conta);
  const { de, para } = deEPara({ conta, contraConta, valorCentavos });
  return `${nomes.conta(de)} → ${nomes.conta(para)}`;
}

/** O tipo no formulário: a natureza do lançamento, ou `cartao`, que faz dele uma compra. */
export const TEXTO_DO_TIPO = {
  despesa: 'Despesa',
  receita: 'Receita',
  transferencia: 'Transferência',
  cartao: 'Cartão',
  fatura: 'Fatura',
};

/** Tudo o que o toque no [lugar] preenche além do nome: o tipo, a conta ou o cartão e a categoria. */
export function textoDoLugar({ natureza, conta, para, cartao, categoria }: LugarConhecido, nomes: Nomes): string {
  const daConta = conta === null ? null : nomes.conta(conta);
  const forma = para === null ? (daConta ?? nomes.cartao(cartao)) : `${daConta} → ${nomes.conta(para)}`;
  return [TEXTO_DO_TIPO[natureza ?? 'cartao'], forma, nomes.categoria(categoria)].filter((parte) => parte !== null).join(' · ');
}

export function textoDasSugestoes(quantas: number): string {
  return quantas === 1 ? '1 categoria sugerida' : `${quantas} categorias sugeridas`;
}

/** "fecha em 15/12" enquanto a fatura recebe compras, e "fechada em 15/12" depois. */
export function textoFechamento(fatura: Fatura, hoje: Dia): string {
  return `${aberta(fatura, hoje) ? 'fecha' : 'fechada'} em ${diaEMes(fatura.fechamento)}`;
}

/** O que da fatura projetada já foi gasto: o resto do valor da linha é estimativa. */
function textoProjetada(fatura: Fatura): string {
  if (fatura.itens.length === 0) return 'projetada, ainda sem compras';
  return `projetada, com ${semSinal(fatura.derivada.valorCentavos)} em compras`;
}

/** A conta, a data em que a fatura fecha e a em que ela vence. */
export function textoDasDatas(fatura: Fatura, nomes: Nomes, hoje: Dia): string {
  return [
    textoFechamento(fatura, hoje),
    `vence em ${diaMesEAno(fatura.vencimento)}`,
    `debitada em ${nomes.conta(fatura.lancamento.conta)}`,
  ].join(' · ');
}

/** O que a fatura já tem de compras e de onde o valor dela vem. */
export function textoDoValor(fatura: Fatura): string {
  if (fatura.gravada === null) return 'A soma das compras. Troque pelo valor do banco quando ele for diferente.';
  const soma = semSinal(fatura.somaCentavos);
  return `Valor gravado: a compra nova e o estorno deste ciclo não mudam mais a fatura. As compras somam ${soma}.`;
}

/** Quanto a fatura deve somar no fechamento, ou `null` se ela não tem projeção. */
export function textoDaProjecao({ projecao }: Fatura): string | null {
  if (projecao === null) return null;
  const { valorCentavos, porDiaCentavos, dias, cicloInteiro } = projecao;
  const nosDias = cicloInteiro
    ? dias === 1 ? 'no dia do ciclo' : `nos ${dias} dias do ciclo`
    : dias === 1 ? 'no dia que falta' : `nos ${dias} dias que faltam`;
  return `Projetada em ${semSinal(valorCentavos)} até fechar: ${semSinal(porDiaCentavos)} por dia ${nosDias}.`;
}

/** Uma compra na fatura: o nome, com a parcela, e o detalhe, com o estorno. O crédito tem a sua própria linha. */
export function textoDoItem({ compra, parcela, situacao, data }: ItemDaFatura, nomes: Nomes): { nome: string; detalhe: string } {
  if (situacao === 'credito') return { nome: `Estorno: ${compra.descricao}`, detalhe: diaMesEAno(data) };
  const detalhe = [
    diaMesEAno(data),
    compra.origem === 'captura' && 'push',
    // Também na que a fatura fechada cobrou: o crédito dela está em outra fatura.
    compra.estornadaEm !== null && `estornada em ${diaMesEAno(compra.estornadaEm)}`,
    nomes.categoria(compra.categoria),
  ].filter((parte) => typeof parte === 'string');
  return {
    nome: compra.parcelas > 1 ? `${compra.descricao} ${parcela}/${compra.parcelas}` : compra.descricao,
    detalhe: detalhe.join(' · '),
  };
}

/** A fatura em que a compra do dia [data] cai, ou as da primeira e da última parcela. */
export function textoDasParcelas(cartao: Cartao, data: Dia, parcelas: number): string {
  const primeira = mesDaCompra(cartao, data);
  const venceEm = (i: number) => diaMesEAno(vencimento(cartao, maisMeses(primeira, i)));
  if (parcelas === 1) return `Entra na fatura que vence em ${venceEm(0)}.`;
  return `Uma parcela em cada fatura, de ${venceEm(0)} a ${venceEm(parcelas - 1)}.`;
}

/** O que o estorno da [compra] faz nas faturas do [cartao], ou `null` se ele é de antes dela. */
export function textoDoEstorno(compra: Compra, cartao: Cartao): string | null {
  if (compra.estornadaEm === null || compra.estornadaEm < compra.data) return null;
  const credito = itensDe(compra, cartao).find(({ item }) => item.situacao === 'credito');
  if (credito === undefined) return 'A compra fica riscada e sai da soma da fatura.';
  const venceEm = diaMesEAno(vencimento(cartao, credito.mes));
  return `A fatura da compra já tinha fechado nesse dia: o crédito de ${reais(credito.item.valorCentavos)} entra na que vence em ${venceEm}.`;
}

/** De quando é o saldo do banco à vista, no total ou na [conta]. */
export function textoDaConferencia(conferencia: Conferencia, conta: string | null): string {
  const dia = conta === null ? conferencia.conferidaEm : conferencia.contas.find((c) => c.conta.id === conta)?.conferidaEm;
  if (dia === null || dia === undefined) {
    return conta === null ? 'Nenhum saldo conferido' : 'Esta conta ainda não foi conferida.';
  }
  const qual = conta === null && conferencia.emDiasDiferentes ? 'Conferência mais antiga:' : 'Conferido em';
  return `No banco hoje, pelo app. ${qual} ${diaEMes(dia)}.`;
}

/** As contas que ainda não têm conferência, ou `null` se todas têm ou se nenhum saldo foi conferido. */
export function textoSemConferencia({ conferidaEm, contasSemConferencia: n }: Conferencia): string | null {
  if (conferidaEm === null || n === 0) return null;
  return n === 1 ? '1 conta sem conferência' : `${n} contas sem conferência`;
}

/** O que se espera no banco na conta que se confere. */
export function textoDoEsperado({ esperadoNoBanco }: ContaNaConferencia): string {
  if (esperadoNoBanco === null) return 'Primeira conferência: o saldo vira o ponto de partida.';
  return `O app espera: ${reais(esperadoNoBanco)}`;
}

/** O saldo digitado menos o esperado, com o "+" na sobra. */
export function textoDaDiferenca(diferenca: number): string {
  return diferenca === 0 ? 'Bate com o app.' : `Diferença: ${comSinal(diferenca)}`;
}

export function textoDaDiferencaTotal(diferenca: number): string {
  return diferenca === 0 ? 'O total bate com o app.' : `Diferença no total: ${comSinal(diferenca)}`;
}

function comSinal(centavos: number): string {
  return `${centavos > 0 ? '+' : ''}${reais(centavos)}`;
}

/** O menor saldo da conta escolhida, mesmo positivo. */
export function textoDoMenorSaldo({ menor }: MenorSaldo, ate: Dia, hoje: Dia): string {
  return `Menor saldo até ${diaEMes(ate)}: ${reais(menor.saldoCentavos)} ${textoDoDia(menor.data, hoje)}`;
}

export function textoNenhumaNoVermelho(ate: Dia, { contasSemConferencia }: Conferencia): string {
  const qual = contasSemConferencia > 0 ? 'Nenhuma conta conferida' : 'Nenhuma conta';
  return `${qual} fica no vermelho até ${diaEMes(ate)}`;
}

/**
 * A conta que fica no vermelho: quando entra, se ainda piora depois, e o menor saldo com o dia.
 *
 * @param noBanco o que se espera no banco hoje nela, ou `null` se não se sabe.
 */
export function textoNoVermelho(m: MenorSaldo, hoje: Dia, noBanco: number | null): string {
  const nome = m.conta?.nome ?? 'O total das contas';
  const valor = reais(m.menor.saldoCentavos);
  const dia = textoDoDia(m.menor.data, hoje);
  switch (avisoNoVermelho(m, hoje, noBanco)) {
    case 'jaEsta':
      return `${nome} já está em ${reais(noBanco ?? m.menor.saldoCentavos)}`;
    case 'jaEstaEPiora':
      return `${nome} já está no vermelho e chega a ${valor} ${dia}`;
    case 'ficaHoje':
      return `${nome} fica em ${valor} hoje, com o que falta pagar`;
    case 'fica':
      return `${nome} fica em ${valor} ${dia}`;
    case 'entraEPiora':
      return `${nome} entra no vermelho ${textoDoDia(m.primeiroNegativo ?? hoje, hoje)} e chega a ${valor} ${dia}`;
  }
}

/** Quantos avisos do banco esperam na caixa de entrada. */
export function textoDosPendentes(quantos: number): string {
  return `${quantos} ${quantos === 1 ? 'aviso' : 'avisos'} para ver na caixa de entrada`;
}

// Os cadastros ainda não têm tela aqui.
const TEXTO_DO_MOTIVO: Record<Motivo, string> = {
  semCartao:
    'Nenhum cartão ativo deste banco tem o final do aviso. Ponha o banco e os finais no cartão, em Cadastros, no app, e use Ler de novo.',
  cartaoAmbiguo: 'Mais de um cartão ativo deste banco serve para o aviso. Confira os finais em Cadastros, no app, ou lance à mão.',
  semConta: 'O banco não tem conta corrente ativa. Ponha o banco na conta, em Cadastros, no app, e use Ler de novo.',
  contaAmbigua: 'O banco tem mais de uma conta corrente no fluxo de caixa. Lance à mão na conta certa.',
  contaForaDoFluxo:
    'A conta corrente deste banco está fora do fluxo de caixa. Marque-a em Cadastros, no app, e use Ler de novo, ou lance à mão.',
  contraContaAmbigua:
    'É um Pix entre contas da casa, e a outra pessoa tem mais de uma conta corrente. Lance como transferência, com a conta certa.',
  semContaDinheiro:
    'É um saque, e ele vai para a conta do dinheiro em espécie, a conta corrente sem banco. Tenha uma só, como Dinheiro, em Cadastros, no app, e use Ler de novo, ou lance à mão.',
  semCompra:
    'É um estorno, e nenhuma compra do cartão tem esta loja e este valor. Se ela está na fatura com outro nome, marque-a como estornada e descarte o aviso. Se ela falta, lance-a no fluxo de caixa e use Ler de novo.',
  falhaNaLeitura: 'O serviço falhou, e este aviso não chegou a ser lido. Use Ler de novo.',
};

/** Por que o aviso está na caixa de entrada, e o que fazer com ele. */
export function textoDoMotivo({ status, motivo }: Pick<Pendente, 'status' | 'motivo'>): string {
  if (status === 'naoEntendida') return 'Este aviso não foi reconhecido. Lance à mão ou descarte.';
  return motivo === null ? 'O aviso não achou a conta ou o cartão onde cair.' : TEXTO_DO_MOTIVO[motivo];
}

/** "hoje", ou "em 11/01". */
function textoDoDia(dia: Dia, hoje: Dia): string {
  return dia === hoje ? 'hoje' : `em ${diaEMes(dia)}`;
}

/** O valor de uma despesa sem o "-", onde o texto já diz que é gasto. */
export function semSinal(centavos: number): string {
  return reais(0 - centavos);
}
