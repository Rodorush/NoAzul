import { Timestamp } from 'firebase/firestore';
import { BANCOS_DO_CADASTRO } from '../regras/cadastros.ts';
import { ehDia, ehMes } from '../regras/dias.ts';
import type { Ancora, Cartao, Categoria, Compra, Conta, Lancamento, NomeDeLugar, Pessoa, Recorrencia } from '../regras/modelos.ts';
import { MOTIVOS, type Pendente, STATUS_PENDENTES } from '../regras/pendente.ts';

/*
 * Os documentos da casa como o Firestore os guarda, lidos com a tolerância do app: o documento em que falta um
 * campo obrigatório, ou que tem um valor não reconhecido, vira `null` e fica fora da conta.
 */

/** Os campos de um documento, que as regras do Firestore conferem na gravação, mas o import e os scripts não. */
export type Campos = Record<string, unknown>;

const NATUREZAS = ['receita', 'despesa', 'fatura', 'transferencia'] as const;

export function pessoaDe(id: string, d: Campos): Pessoa | null {
  const nome = texto(d.nome);
  if (nome === null) return null;
  return { id, nome, nomeCompleto: texto(d.nomeCompleto), entrouNoApp: texto(d.uid) !== null, arquivada: d.arquivada === true };
}

export function contaDe(id: string, d: Campos): Conta | null {
  const nome = texto(d.nome);
  const titular = texto(d.titular);
  const tipo = umDe(d.tipo, ['caixa', 'investimento']);
  if (nome === null || tipo === null || titular === null) return null;
  // A conta gravada antes da marca segue o tipo, como a conta nova.
  const fluxoDeCaixa = typeof d.fluxoDeCaixa === 'boolean' ? d.fluxoDeCaixa : tipo === 'caixa';
  const banco = umDe(d.banco, BANCOS_DO_CADASTRO);
  return {
    id,
    nome,
    tipo,
    titular,
    banco,
    arquivada: d.arquivada === true,
    fluxoDeCaixa,
    mae: texto(d.mae),
    recebeCashback: d.recebeCashback === true,
    chequeEspecialCentavos: inteiro(d.chequeEspecialCentavos),
  };
}

export function cartaoDe(id: string, d: Campos): Cartao | null {
  const nome = texto(d.nome);
  const titular = texto(d.titular);
  const contaDebito = texto(d.contaDebito);
  const diaFechamento = inteiro(d.diaFechamento);
  const diaVencimento = inteiro(d.diaVencimento);
  if (nome === null || titular === null) return null;
  if (contaDebito === null || diaFechamento === null || diaVencimento === null) return null;
  return {
    id,
    nome,
    titular,
    banco: umDe(d.banco, BANCOS_DO_CADASTRO),
    // Um texto só, como "0001,5678": a regra do Firestore não percorre lista.
    finais: (texto(d.finais) ?? '').split(',').filter((final) => final !== ''),
    contaDebito,
    diaFechamento,
    diaVencimento,
    arquivada: d.arquivada === true,
    limiteCentavos: inteiro(d.limiteCentavos),
  };
}

export function categoriaDe(id: string, d: Campos): Categoria | null {
  const nome = texto(d.nome);
  return nome === null ? null : { id, nome, mae: texto(d.mae), arquivada: d.arquivada === true };
}

/** O nome dado a um lugar. O id do documento só repete a chave dele. */
export function nomeDeLugarDe(_id: string, d: Campos): NomeDeLugar | null {
  const lugar = texto(d.lugar);
  const nome = texto(d.nome);
  return lugar === null || nome === null ? null : { lugar, nome };
}

export function lancamentoDe(id: string, d: Campos): Lancamento | null {
  const data = dia(d.data);
  const descricao = texto(d.descricao);
  const valorCentavos = inteiro(d.valorCentavos);
  const status = umDe(d.status, ['previsto', 'realizado']);
  const natureza = umDe(d.natureza, NATUREZAS);
  const origem = umDe(d.origem, ['manual', 'import', 'captura']);
  if (data === null || descricao === null || valorCentavos === null) return null;
  if (status === null || natureza === null || origem === null) return null;
  return {
    id,
    data,
    descricao,
    valorCentavos,
    status,
    natureza,
    origem,
    conta: texto(d.conta),
    categoria: texto(d.categoria),
    contraConta: texto(d.contraConta),
    recorrencia: texto(d.recorrencia),
    cartao: texto(d.cartao),
    captura: texto(d.captura),
    valorConfirmado: d.valorConfirmado === true,
  };
}

export function compraDe(id: string, d: Campos): Compra | null {
  const cartao = texto(d.cartao);
  const data = dia(d.data);
  const descricao = texto(d.descricao);
  const valorCentavos = inteiro(d.valorCentavos);
  const parcelas = inteiro(d.parcelas);
  const origem = umDe(d.origem, ['manual', 'import', 'captura']);
  if (cartao === null || data === null || descricao === null) return null;
  if (valorCentavos === null || parcelas === null || origem === null) return null;
  return {
    id,
    cartao,
    final: texto(d.final),
    data,
    descricao,
    valorCentavos,
    parcelas,
    categoria: texto(d.categoria),
    origem,
    captura: texto(d.captura),
    estornadaEm: dia(d.estornadaEm),
    foraDaMedia: d.foraDaMedia === true,
    prevista: d.prevista === true,
  };
}

export function recorrenciaDe(id: string, d: Campos): Recorrencia | null {
  const descricao = texto(d.descricao);
  const valorCentavos = inteiro(d.valorCentavos);
  const natureza = umDe(d.natureza, NATUREZAS);
  const regra = umDe(d.regra, ['fixo', 'util', 'semanas']);
  const vez = inteiro(d.dia);
  const inicio = dia(d.inicio);
  const geradoAte = texto(d.geradoAte);
  if (descricao === null || valorCentavos === null || natureza === null || regra === null || vez === null) return null;
  // Sem o começo ou o intervalo, a de semanas não tem dia nenhum.
  if (regra === 'semanas' && (inicio === null || vez < 1)) return null;
  // Sem o último mês gerado, o previsto apagado renasceria. O que não se lê não pode passar por falta.
  if (d.geradoAte !== undefined && (geradoAte === null || !ehMes(geradoAte))) return null;
  return {
    id,
    descricao,
    valorCentavos,
    natureza,
    regra,
    dia: vez,
    inicio,
    conta: texto(d.conta),
    contraConta: texto(d.contraConta),
    categoria: texto(d.categoria),
    geradoAte,
    arquivada: d.arquivada === true,
    valorConfirmado: d.valorConfirmado === true,
  };
}

/** A âncora sem conta é a do caixa todo. O id do documento só junta a conta e a data. */
export function ancoraDe(_id: string, d: Campos): Ancora | null {
  const data = dia(d.data);
  const valorCentavos = inteiro(d.valorCentavos);
  return data === null || valorCentavos === null ? null : { conta: texto(d.conta), data, valorCentavos };
}

/** O aviso que espera na caixa de entrada. O que já saiu dela vira `null`. */
export function pendenteDe(id: string, d: Campos): Pendente | null {
  const pacote = texto(d.pacote);
  const corpo = texto(d.texto);
  const postedAt = instante(d.postedAt);
  const status = umDe(d.status, STATUS_PENDENTES);
  if (pacote === null || corpo === null || postedAt === null || status === null) return null;
  const motivo = status === 'semCadastro' ? umDe(d.motivo, MOTIVOS) : null;
  return { id, pacote, titulo: texto(d.titulo), texto: corpo, postedAt, status, motivo };
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' ? valor : null;
}

function inteiro(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isSafeInteger(valor) ? valor : null;
}

function dia(valor: unknown): string | null {
  return typeof valor === 'string' && ehDia(valor) ? valor : null;
}

/** O instante do Firestore em milissegundos. */
function instante(valor: unknown): number | null {
  return valor instanceof Timestamp ? valor.toMillis() : null;
}

function umDe<const T extends string>(valor: unknown, aceitos: readonly T[]): T | null {
  return aceitos.find((aceito) => aceito === valor) ?? null;
}
