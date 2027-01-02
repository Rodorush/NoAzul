import type { Cadastro } from './cadastros.ts';
import type { Ancora, Compra, Lancamento, Recorrencia } from './modelos.ts';

/*
 * Os documentos do Firestore, com os campos que `firestore.rules` aceita. O id não vai, porque é o do
 * documento, e o campo `null` também não: gravado inteiro, o documento perde o que foi tirado. O valor
 * confirmado só vai quando é `true`: o previsto sem ele é o que pode mudar. A compra fora da média e a prevista, também:
 * sem a marca, ela conta e já foi feita.
 */

type Valor = string | number | boolean;
export type Documento = Record<string, Valor>;

export function documentoDoLancamento({ id: _, ...campos }: Lancamento): Documento {
  return semVazios({ ...campos, valorConfirmado: campos.valorConfirmado || null });
}

export function documentoDaCompra({ id: _, ...campos }: Compra): Documento {
  return semVazios({ ...campos, foraDaMedia: campos.foraDaMedia || null, prevista: campos.prevista || null });
}

export function documentoDaRecorrencia({ id: _, ...campos }: Recorrencia): Documento {
  return semVazios({ ...campos, valorConfirmado: campos.valorConfirmado || null });
}

export function documentoDaAncora(ancora: Ancora): Documento {
  return semVazios(ancora);
}

/**
 * O que o formulário do [cadastro] grava. O campo `null` é o que sai do documento. O arquivamento não vai, porque se
 * grava à parte, nem se a pessoa entrou no app, que só o script de admin muda.
 */
export function camposDoCadastro({ parte, valor: v }: Cadastro): Record<string, Valor | null> {
  switch (parte) {
    case 'pessoas':
      return { nome: v.nome, nomeCompleto: v.nomeCompleto };
    case 'contas': {
      const { nome, tipo, titular, fluxoDeCaixa, banco, mae, chequeEspecialCentavos } = v;
      return { nome, tipo, titular, fluxoDeCaixa, banco, mae, recebeCashback: v.recebeCashback || null, chequeEspecialCentavos };
    }
    case 'cartoes': {
      const { nome, titular, contaDebito, diaFechamento, diaVencimento, banco, finais, limiteCentavos } = v;
      return { nome, titular, contaDebito, diaFechamento, diaVencimento, banco, finais: finais.join(',') || null, limiteCentavos };
    }
    case 'categorias':
      return { nome: v.nome, mae: v.mae };
  }
}

/** O id da âncora junta a conta e a data: conferir de novo no mesmo dia troca a daquele dia. */
export function idDaAncora({ conta, data }: Ancora): string {
  return conta === null ? `caixa-${data}` : `conta-${conta}-${data}`;
}

export function semVazios(campos: Record<string, Valor | null>): Documento {
  return Object.fromEntries(Object.entries(campos).filter((par): par is [string, Valor] => par[1] !== null));
}
