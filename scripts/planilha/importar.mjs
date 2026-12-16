// Transforma as abas lidas da planilha nos lançamentos que o import grava em
// households/{hid}/transactions, e compara com o que já está na casa. Funções
// puras: a leitura e a gravação no Firestore ficam no scripts/planilha.mjs.
//
// O importado espelha a planilha, que é a referência: o app muda nele só a
// categoria. O id é determinístico, para o reimport não duplicar:
//   imp-<AAAA-MM>-<12 hex do sha256 de "data|descrição">-<k>
// em que k é a ordem, pela linha, das linhas de mesma data e descrição no mês.
// Mudar o valor ou o status na planilha atualiza o mesmo documento e mantém a
// categoria; mudar a data ou a descrição remove o documento e cria outro. O
// valor fica fora da chave de propósito: ajustar o valor previsto é a mudança
// mais comum. A linha de mesma data e descrição inserida acima de outra
// desloca o k, e a categoria passa para ela, que é o mesmo tipo de gasto.

import { createHash } from 'node:crypto';

/** Os campos que o import grava. A categoria, que o app põe, fica de fora. */
export const CAMPOS_DO_IMPORT = ['data', 'descricao', 'valorCentavos', 'status', 'natureza', 'origem', 'contraConta'];

/** Tamanho máximo da descrição, o mesmo de firestore.rules. */
export const DESCRICAO_MAX = 200;

const hash12 = (texto) => createHash('sha256').update(texto).digest('hex').slice(0, 12);

/**
 * Os lançamentos a gravar, das abas até o mês `ate`.
 *
 * @param abas as abas que `lerPlanilha` devolve.
 * @param opcoes.contas as contas da casa, `{ id, nome, tipo, arquivada }`, onde
 *   a transferência acha a `contraConta` pelo nome e pelo tipo do destino.
 * @param opcoes.ate "AAAA-MM": a aba de mês depois dele fica de fora. O mês que
 *   o casal fecha no app em paralelo fica fora assim.
 * @returns `{ lancamentos, meses, fora, erros }`: os campos de cada lançamento
 *   por id, os meses importados, os deixados de fora e o que impede a gravação.
 *   Com erro, nada se grava.
 */
export function lancamentosDoImport(abas, { contas, ate }) {
  const lancamentos = new Map();
  const meses = [];
  const fora = [];
  const erros = [];
  for (const aba of abas) {
    if (aba.mes > ate) {
      fora.push(aba.mes);
      continue;
    }
    meses.push(aba.mes);
    if (aba.erros.length > 0) {
      erros.push(`${aba.aba}: a aba tem erro, corrija antes de importar`);
      continue;
    }
    const vistos = new Map();
    // Os lançamentos vêm em ordem de data e de linha: o k segue a linha.
    for (const l of aba.lancamentos) {
      const chave = `${l.data}|${l.descricao}`;
      const k = vistos.get(chave) ?? 0;
      vistos.set(chave, k + 1);
      const id = `imp-${aba.mes}-${hash12(chave)}-${k}`;
      const onde = `${aba.aba}, linha ${l.linha}`;
      const campos = {
        data: l.data,
        descricao: l.descricao,
        valorCentavos: l.valorCentavos,
        status: l.status,
        natureza: l.natureza,
        origem: 'import',
      };
      if (l.natureza === 'transferencia') {
        const { destino, tipo } = l.destino;
        const achadas = contas.filter((c) => !c.arquivada && c.nome === destino && c.tipo === tipo);
        if (achadas.length !== 1) {
          erros.push(
            `${onde}: a transferência para "${destino}" pede uma conta ${tipo} ativa com esse nome na casa, e há ${achadas.length}`,
          );
          continue;
        }
        campos.contraConta = achadas[0].id;
      }
      const problema = foraDaRegra(campos);
      if (problema) {
        erros.push(`${onde}: ${problema}`);
        continue;
      }
      lancamentos.set(id, campos);
    }
  }
  return { lancamentos, meses, fora, erros };
}

/**
 * O que, no lançamento, firestore.rules recusa, ou null. O admin grava por
 * cima das regras, mas o importado fora delas não aceita nem a categoria pelo
 * app.
 */
function foraDaRegra(c) {
  if (c.descricao.trim().length === 0) return 'descrição vazia';
  if ([...c.descricao].length > DESCRICAO_MAX) return `descrição com mais de ${DESCRICAO_MAX} caracteres`;
  if (!Number.isSafeInteger(c.valorCentavos) || c.valorCentavos === 0) return 'valor zero ou não inteiro';
  if (c.natureza === 'receita' && c.valorCentavos < 0) return 'receita com valor negativo';
  if ((c.natureza === 'despesa' || c.natureza === 'fatura') && c.valorCentavos > 0) {
    return `${c.natureza} com valor positivo`;
  }
  return null;
}

/** Os campos do import iguais nos dois lançamentos, ignorando a categoria. */
function iguais(a, b) {
  return CAMPOS_DO_IMPORT.every((campo) => (a[campo] ?? null) === (b[campo] ?? null));
}

/**
 * O que o import muda na casa.
 *
 * @param desejados os lançamentos por id, de `lancamentosDoImport`.
 * @param existentes os importados que a casa já tem, por id, com origem `import`.
 * @param meses os meses importados: só neles o importado que saiu da planilha
 *   é removido.
 * @returns `{ criar, atualizar, iguais, remover }`, listas de ids.
 */
export function planoDeSincronia(desejados, existentes, meses) {
  const plano = { criar: [], atualizar: [], iguais: [], remover: [] };
  for (const [id, campos] of desejados) {
    const atual = existentes.get(id);
    if (!atual) plano.criar.push(id);
    else if (iguais(campos, atual)) plano.iguais.push(id);
    else plano.atualizar.push(id);
  }
  const importados = new Set(meses);
  for (const [id, campos] of existentes) {
    if (!desejados.has(id) && campos.origem === 'import' && importados.has(String(campos.data).slice(0, 7))) {
      plano.remover.push(id);
    }
  }
  return plano;
}
