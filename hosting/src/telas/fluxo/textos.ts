import { chequeEspecialDe, type Conferencia, disponivel } from '../../regras/conferencia.ts';
import { type Dia, maisDias } from '../../regras/dias.ts';
import { aberta, type Fatura, type ItemDaFatura, type UsoDoLimite } from '../../regras/faturas.ts';
import type { Coluna, LinhaDeConferencia, LinhaDeLancamento } from '../../regras/fluxoDoMes.ts';
import { avisoNoVermelho, foraDoChequeEspecial, type MenorSaldo } from '../../regras/menorSaldo.ts';
import type { Compra, Lancamento } from '../../regras/modelos.ts';
import type { Motivo, Pendente } from '../../regras/pendente.ts';
import { podeConfirmar, podeMudar, podeRealizar } from '../../regras/previsto.ts';
import type { ProjecaoDaFatura } from '../../regras/projecaoDaFatura.ts';
import { deEPara } from '../../regras/transferencia.ts';
import { marcaDoPush, type Nomes } from '../comum/opcoes.ts';
import { corDoSaldo, corDoValor, diaEMes, diaMesEAno, reais } from '../formatos.ts';
import { textoDoFinal } from '../lancamento/textos.ts';

/* Os textos do fluxo de caixa, com as palavras do app (`strings.xml`). */

const TEXTO_DA_COLUNA: Record<Coluna, string> = {
  aReceber: 'a receber',
  recebido: 'recebido',
  aPagar: 'a pagar',
  pago: 'pago',
  entreContas: 'entre contas',
};

/**
 * Uma linha do fluxo de caixa como a tela a mostra.
 *
 * @property marcas o que não tem coluna própria na tela larga: se o valor do previsto pode mudar, o fechamento da
 * fatura, a projeção e a origem.
 * @property detalhe tudo numa linha só, como no app, para a tela estreita.
 * @property cor a classe da cor do valor. A transferência entre contas do fluxo fica na cor do texto em volta.
 * @property corDoSaldo a classe da cor do saldo, que é uma projeção quando há previsto dentro dele.
 * @property fundo a classe do fundo da linha, no previsto. O realizado não a tem.
 * @property aRealizar se o ✓ aparece.
 * @property aConfirmar se o botão que confirma o valor aparece, ao lado do ✓.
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
  cor: string | undefined;
  saldo: number | null;
  corDoSaldo: string | undefined;
  fundo: 'podeMudar' | 'confirmado' | undefined;
  ehFatura: boolean;
  aRealizar: boolean;
  aConfirmar: boolean;
};

/** O nome e a explicação da linha que a conferência põe no fluxo de caixa. */
export const TEXTO_DA_CONFERENCIA: Record<LinhaDeConferencia['coluna'], { nome: string; detalhe: string }> = {
  semLancamento: { nome: 'Sem lançamento', detalhe: 'diferença entre a conferência e os lançamentos' },
  primeiraConferencia: { nome: 'Primeira conferência', detalhe: 'o que a conta já tinha, fora os lançamentos' },
};

/** @param faturas as faturas dos cartões, pelo id. */
export function linhaNaTela(linha: LinhaDeLancamento, faturas: ReadonlyMap<string, Fatura>, nomes: Nomes, hoje: Dia): LinhaNaTela {
  const l = linha.lancamento;
  const previsto = l.status === 'previsto';
  const fatura = l.cartao === null ? undefined : faturas.get(l.id);
  const incerto = podeMudar(l, fatura);
  const marcas = [
    previsto && (incerto ? 'pode mudar' : 'confirmado'),
    fatura && previsto && textoFechamento(fatura, hoje),
    fatura && ehProjetada(fatura) && textoProjetada(fatura),
    l.origem === 'import' && 'planilha',
    marcaDoPush(l, nomes),
    l.recorrencia !== null && 'recorrente',
  ].filter((marca) => typeof marca === 'string');

  const dia = diaEMes(l.data);
  const situacao = TEXTO_DA_COLUNA[linha.coluna];
  const categoria = nomes.categoria(l.categoria);
  const conta = textoDaConta(l, nomes);
  return {
    id: l.id,
    dia,
    descricao: nomes.lugar(l) ?? l.descricao,
    situacao,
    marcas,
    categoria,
    conta,
    detalhe: [dia, situacao, ...marcas, categoria, conta].filter((parte) => parte !== null).join(' · '),
    valor: linha.valor,
    cor: linha.coluna === 'entreContas' ? undefined : corDoValor(linha.valor),
    saldo: linha.saldo,
    corDoSaldo: corDoSaldo(linha.saldo ?? 0, linha.temPrevisto),
    fundo: previsto ? (incerto ? 'podeMudar' : 'confirmado') : undefined,
    ehFatura: fatura !== undefined,
    aRealizar: podeRealizar(l, fatura, hoje),
    aConfirmar: podeConfirmar(l, fatura, hoje),
  };
}

/** A conta do lançamento ou, na transferência, de onde e para onde o dinheiro vai. A conta `null` é o caixa todo. */
export function textoDaConta({ natureza, conta, contraConta, valorCentavos }: Lancamento, nomes: Nomes): string | null {
  if (natureza !== 'transferencia') return conta === null ? null : nomes.conta(conta);
  const { de, para } = deEPara({ conta, contraConta, valorCentavos });
  return `${nomes.conta(de)} → ${nomes.conta(para)}`;
}

export function textoDasSugestoes(quantas: number): string {
  return quantas === 1 ? '1 categoria sugerida' : `${quantas} categorias sugeridas`;
}

/** "fecha em 15/12" enquanto a fatura recebe compras, e "fechada em 15/12" depois. */
export function textoFechamento(fatura: Fatura, hoje: Dia): string {
  return `${aberta(fatura, hoje) ? 'fecha' : 'fechada'} em ${diaEMes(fatura.fechamento)}`;
}

/** O que é o valor da [fatura] no topo: o gasto até agora, na que ainda soma as compras, ou o que falta pagar. */
export function textoDoGasto(fatura: Fatura, hoje: Dia): string {
  return fatura.gravada === null && aberta(fatura, hoje) ? 'até agora' : 'a pagar';
}

/** Se o valor da [fatura] na lista passa do que já foi gasto, pela estimativa ou por compras previstas. */
export function ehProjetada({ gravada, projecao, previstas }: Fatura): boolean {
  return gravada === null && (projecao !== null || previstas.length > 0);
}

/** O que da fatura projetada já foi gasto e o que está previsto: o resto do valor da linha é estimativa. */
function textoProjetada({ itens, previstas, derivada, previstasCentavos }: Fatura): string {
  const partes = [
    itens.length > 0 && `${semSinal(derivada.valorCentavos)} em compras`,
    previstas.length > 0 && `${semSinal(previstasCentavos)} em previstas`,
  ].filter((parte) => typeof parte === 'string');
  return partes.length === 0 ? 'projetada, ainda sem compras' : `projetada, com ${partes.join(' e ')}`;
}

/** A conta, a data em que a fatura fecha e a em que ela vence. */
export function textoDasDatas(fatura: Fatura, nomes: Nomes, hoje: Dia): string {
  return [
    textoFechamento(fatura, hoje),
    `vence em ${diaMesEAno(fatura.vencimento)}`,
    `debitada em ${nomes.conta(fatura.lancamento.conta)}`,
  ].join(' · ');
}

/** O limite do cartão, quanto dele está usado e quanto resta. */
export function textoDoLimite({ limiteCentavos, usadoCentavos, disponivelCentavos }: UsoDoLimite): string {
  return `Limite de ${reais(limiteCentavos)} · usado ${reais(usadoCentavos)} · disponível ${reais(disponivelCentavos)}`;
}

/** O que a fatura já tem de compras e de onde o valor dela vem. */
export function textoDoValor(fatura: Fatura): string {
  if (fatura.gravada === null) return 'A soma das compras. Troque pelo valor do banco quando ele for diferente.';
  const soma = semSinal(fatura.somaCentavos);
  return `Valor gravado: a compra nova e o estorno deste ciclo não mudam mais a fatura. As compras somam ${soma}.`;
}

/** O que impede de salvar a fatura que é a soma das compras só com a data trocada. */
export const SO_A_DATA_DA_FATURA = 'Para mudar a data, ponha o valor do banco. Se ele é esta soma, marque "É o valor do banco".';

/** O fim do texto da estimativa que parou no limite do cartão. A média por dia vezes os dias passa do valor dela. */
export const ATE_O_LIMITE = ', até o limite do cartão';

/** O nome das compras de um [final] do cartão dentro da fatura, ou das que não têm um. */
export const nomeDoFinal = (final: string | null): string => (final === null ? 'Sem final' : `Final ${final}`);

/** O nome da linha com o que a [fatura] ainda deve receber, com o último dia em que uma compra entra nela. */
export function nomeDaEstimativa({ fechamento }: Fatura): string {
  return `Estimativa até ${diaEMes(maisDias(fechamento, -1))}`;
}

/** A média por dia e os dias em que a estimativa a conta, e se ela parou no limite do cartão. */
export function textoDaEstimativa({ porDiaCentavos, dias, cicloInteiro, noLimite }: ProjecaoDaFatura): string {
  const nosDias = cicloInteiro
    ? dias === 1 ? 'no dia do ciclo' : `nos ${dias} dias do ciclo`
    : dias === 1 ? 'no dia que falta' : `nos ${dias} dias que faltam`;
  return `${semSinal(porDiaCentavos)} por dia ${nosDias}${noLimite ? ATE_O_LIMITE : ''}`;
}

/** De onde vem a média por dia: quanto se gastou, em quantas compras e em que dias. */
export function textoDaMedia({ porDiaCentavos, media }: ProjecaoDaFatura): string {
  const { compras, gastoCentavos, desde, dias } = media;
  const emCompras = `${compras.length} ${compras.length === 1 ? 'compra' : 'compras'}`;
  const ate = maisDias(desde, dias - 1);
  return `${semSinal(porDiaCentavos)} por dia: ${semSinal(gastoCentavos)} em ${emCompras}, de ${diaEMes(desde)} a ${diaEMes(ate)} (${dias} dias).`;
}

/** O que fica fora da média, e como tirar dela uma compra. */
export const SOBRE_A_MEDIA =
  'A parcelada e a estornada não contam. Se uma destas não se repete, toque nela e marque "Não contar na média".';

/**
 * Uma compra na fatura: o nome do lugar, com a parcela, e o detalhe, com o estorno e a marca da média. O crédito tem a sua própria linha,
 * com o texto do banco só quando o casal deu nome ao lugar: sem ele, o texto já está no nome.
 */
export function textoDoItem({ compra, parcela, situacao, data }: ItemDaFatura, nomes: Nomes): { nome: string; detalhe: string } {
  const dado = nomes.lugar(compra);
  const lugar = dado ?? compra.descricao;
  if (situacao === 'credito') {
    const doBanco = dado === null ? '' : ` · ${marcaDoPush(compra, nomes)}`;
    return { nome: `Estorno: ${lugar}`, detalhe: `${diaMesEAno(data)}${doBanco}` };
  }
  const detalhe = [
    compra.prevista ? `prevista para ${diaMesEAno(data)}` : diaMesEAno(data),
    // As previstas não se separam pelo final na fatura.
    compra.prevista && compra.final !== null && textoDoFinal(compra.final),
    marcaDoPush(compra, nomes),
    // Também na que a fatura fechada cobrou: o crédito dela está em outra fatura.
    compra.estornadaEm !== null && `estornada em ${diaMesEAno(compra.estornadaEm)}`,
    compra.foraDaMedia && 'fora da média',
    nomes.categoria(compra.categoria),
  ].filter((parte) => typeof parte === 'string');
  return {
    nome: compra.parcelas > 1 ? `${lugar} ${parcela}/${compra.parcelas}` : lugar,
    detalhe: detalhe.join(' · '),
  };
}

/** Uma compra à vista fora da fatura dela, como na lista de onde a média vem. */
export function textoDaCompra(compra: Compra, nomes: Nomes): { nome: string; detalhe: string } {
  const { data, valorCentavos } = compra;
  return textoDoItem({ compra, parcela: 1, valorCentavos, situacao: 'cobrado', data }, nomes);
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

/** O cheque especial da [conta] escolhida e quanto se pode gastar com ele, ou `null` sem conta ou sem cheque especial. */
export function textoDoChequeEspecial({ contas }: Conferencia, conta: string | null): string | null {
  const escolhida = contas.find((c) => c.conta.id === conta);
  const limite = escolhida?.conta.chequeEspecialCentavos ?? null;
  if (escolhida === undefined || limite === null) return null;
  const sobra = disponivel(escolhida);
  return `Cheque especial de ${reais(limite)}${sobra === null ? '' : ` · disponível ${reais(sobra)}`}`;
}

/** As contas que ainda não têm conferência, ou `null` se todas têm ou se nenhum saldo foi conferido. */
export function textoSemConferencia({ conferidaEm, contasSemConferencia: n }: Conferencia): string | null {
  if (conferidaEm === null || n === 0) return null;
  return n === 1 ? '1 conta sem conferência' : `${n} contas sem conferência`;
}

/** O saldo digitado menos o esperado, com o "+" na sobra, ou `null` se não há diferença ou se ela não se sabe. */
export function textoDaDiferenca(diferenca: number | null): string | null {
  return diferenca === null || diferenca === 0 ? null : `Diferença: ${comSinal(diferenca)}`;
}

export function textoDaDiferencaTotal(diferenca: number | null): string | null {
  return diferenca === null || diferenca === 0 ? null : `Diferença no total: ${comSinal(diferenca)}`;
}

function comSinal(centavos: number): string {
  return `${centavos > 0 ? '+' : ''}${reais(centavos)}`;
}

/**
 * Quando o total do fluxo de caixa entra no vermelho, se ainda piora depois, e o menor saldo com o dia. Sem
 * vermelho, só o menor saldo.
 *
 * @param noBanco o que se espera no banco hoje no total, ou `null` se não se sabe.
 */
export function textoDoMenorSaldo(m: MenorSaldo, hoje: Dia, noBanco: number | null): string {
  const valor = reais(m.menor.saldoCentavos);
  const dia = textoDoDia(m.menor.data, hoje);
  switch (avisoNoVermelho(m, hoje, noBanco)) {
    case null:
      return `Não fica no vermelho até ${diaEMes(m.ate)}. Menor saldo: ${valor} ${dia}`;
    case 'jaEsta':
      return `O fluxo de caixa já está em ${reais(noBanco ?? m.menor.saldoCentavos)}`;
    case 'jaEstaEPiora':
      return `O fluxo de caixa já está no vermelho e chega a ${valor} ${dia}`;
    case 'ficaHoje':
      return `O fluxo de caixa fica em ${valor} hoje, com o que falta pagar`;
    case 'fica':
      return `O fluxo de caixa fica em ${valor} ${dia}`;
    case 'entraEPiora':
      return `O fluxo de caixa entra no vermelho ${textoDoDia(m.primeiroNegativo ?? hoje, hoje)} e chega a ${valor} ${dia}`;
  }
}

/** Se o saldo do aviso cabe no cheque especial das contas, ou `null` quando isso não se diz. */
export function textoNoChequeEspecial(m: MenorSaldo, hoje: Dia, conferencia: Conferencia): string | null {
  const fora = foraDoChequeEspecial(m, hoje, conferencia.total, chequeEspecialDe(conferencia));
  if (fora === null) return null;
  return fora === 0 ? 'Cabe no cheque especial' : `Passa do cheque especial em ${reais(fora)}`;
}

/** Quantos avisos do banco e quantas receitas sem categoria esperam na caixa de entrada, ou `null` com ela vazia. */
export function textoDaCaixa(avisos: number, receitas: number): string | null {
  const partes = [
    avisos > 0 && `${avisos} ${avisos === 1 ? 'aviso' : 'avisos'} para ver`,
    receitas > 0 && `${receitas} ${receitas === 1 ? 'receita' : 'receitas'} sem categoria`,
  ].filter((parte) => parte !== false);
  return partes.length === 0 ? null : `${partes.join(' e ')} na caixa de entrada`;
}

const TEXTO_DO_MOTIVO: Record<Motivo, string> = {
  semCartao:
    'Nenhum cartão ativo deste banco tem o final do aviso. Ponha o banco e os finais no cartão, em Cadastros, e use Ler de novo.',
  cartaoAmbiguo: 'Mais de um cartão ativo deste banco serve para o aviso. Confira os finais em Cadastros, ou lance à mão.',
  semConta: 'O banco não tem conta corrente ativa. Ponha o banco na conta, em Cadastros, e use Ler de novo.',
  contaAmbigua: 'O banco tem mais de uma conta corrente no fluxo de caixa. Lance à mão na conta certa.',
  contaForaDoFluxo:
    'A conta corrente deste banco está fora do fluxo de caixa. Marque-a em Cadastros, e use Ler de novo, ou lance à mão.',
  contraContaAmbigua:
    'É um Pix entre contas da casa, e a outra pessoa tem mais de uma conta corrente. Lance como transferência, com a conta certa.',
  semContaDinheiro:
    'É um saque, e ele vai para a conta do dinheiro em espécie, a conta corrente sem banco. Tenha uma só, como Dinheiro, em Cadastros, e use Ler de novo, ou lance à mão.',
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
