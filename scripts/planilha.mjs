#!/usr/bin/env node
// Lê a planilha de referência do casal (.xlsx) e confere cada aba mensal: as
// somas batem com a linha de SUM, e a âncora mais os previstos dá o
// S.Acumulado. Imprime o resumo por aba, os avisos e os erros.
//
// Com --casa, compara os lançamentos das abas até o mês de --ate com os
// importados da casa e imprime o que mudaria, sem gravar. Com --gravar, grava
// em households/{hid}/transactions pela sessão da Firebase CLI
// (scripts/lib/firestore-cli.mjs), por cima das regras. O reimport não
// duplica: o id do importado sai da data e da descrição
// (scripts/planilha/importar.mjs).
//
// Uso:
//   node scripts/planilha.mjs <planilha.xlsx> [--regras <json>] [--json <saída>] [--hoje AAAA-MM-DD]
//                             [--casa <hid> [--gravar] [--ate AAAA-MM]]
//
// As regras (transferências para conta própria) vêm de --regras, ou de
// dados-reais/planilha-regras.json quando o arquivo existe. O --json grava o
// resultado completo; como ele tem dado real, o destino é dados-reais/. O
// --ate vale por padrão o mês de --hoje.
// Sai com código 1 se alguma aba tiver erro, ou se o import não puder gravar.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { deCampos, firestore, idDe, paraCampos, projeto } from './lib/firestore-cli.mjs';
import { lerPlanilha } from './planilha/interpretar.mjs';
import { CAMPOS_DO_IMPORT, lancamentosDoImport, planoDeSincronia } from './planilha/importar.mjs';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const REGRAS_PADRAO = path.join(RAIZ, 'dados-reais', 'planilha-regras.json');
const ID = /^[A-Za-z0-9_-]{1,128}$/;
// O commit da API REST aceita até 500 escritas.
const LOTE = 500;
const USO =
  'uso: planilha.mjs <planilha.xlsx> [--regras <json>] [--json <saída>] [--hoje AAAA-MM-DD] [--casa <hid> [--gravar] [--ate AAAA-MM]]';
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const reais = (centavos) => BRL.format(centavos / 100);

function falhar(mensagem) {
  console.error(`planilha: ${mensagem}`);
  process.exit(1);
}

function resumo(aba) {
  const soma = (filtro) => aba.lancamentos.filter(filtro).reduce((t, l) => t + l.valorCentavos, 0);
  const previstos = aba.lancamentos.filter((l) => l.status === 'previsto').length;
  const transferencias = aba.lancamentos.filter((l) => l.natureza === 'transferencia').length;
  const ok = aba.erros.length === 0 ? 'confere' : `${aba.erros.length} erro(s)`;
  return (
    `${aba.aba}: ${aba.lancamentos.length} lançamentos (${previstos} previstos, ${transferencias} transferências), ` +
    `entradas ${reais(soma((l) => l.valorCentavos > 0))}, saídas ${reais(-soma((l) => l.valorCentavos < 0))}, ` +
    `âncora ${aba.ancora ? reais(aba.ancora.valorCentavos) : '-'}: ${ok}`
  );
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      regras: { type: 'string' },
      json: { type: 'string' },
      hoje: { type: 'string' },
      casa: { type: 'string' },
      gravar: { type: 'boolean' },
      ate: { type: 'string' },
    },
  });
  if (positionals.length !== 1) falhar(USO);
  const hoje = values.hoje ?? new Date().toLocaleDateString('sv-SE');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hoje)) falhar('--hoje no formato AAAA-MM-DD');
  const ate = values.ate ?? hoje.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(ate)) falhar('--ate no formato AAAA-MM');
  if (values.casa !== undefined && !ID.test(values.casa)) falhar('--casa com o id da casa');
  if (values.gravar && values.casa === undefined) falhar('--gravar pede --casa <hid>');

  const arquivoRegras = values.regras ?? (existsSync(REGRAS_PADRAO) ? REGRAS_PADRAO : null);
  const regras = arquivoRegras ? JSON.parse(readFileSync(arquivoRegras, 'utf8')) : {};
  if (!arquivoRegras) console.log('sem arquivo de regras: nenhuma linha vira transferência');

  const { abas, ignoradas } = lerPlanilha(readFileSync(positionals[0]), { regras, hoje });
  for (const nome of ignoradas) console.log(`aba ignorada, não é mensal: ${nome}`);
  for (const aba of abas) {
    console.log(resumo(aba));
    for (const { linha, texto } of aba.erros) console.log(`  ERRO linha ${linha ?? '-'}: ${texto}`);
    for (const { linha, texto } of aba.avisos) console.log(`  aviso linha ${linha}: ${texto}`);
  }

  if (values.json) {
    writeFileSync(values.json, `${JSON.stringify({ hoje, abas }, null, 2)}\n`);
    console.log(`resultado gravado em ${values.json}`);
  }
  const comErro = abas.filter((a) => a.erros.length > 0).length;
  console.log(`${abas.length} abas mensais, ${comErro} com erro`);
  if (values.casa !== undefined) await importar(abas, { hid: values.casa, ate, gravar: values.gravar === true });
  if (comErro > 0) process.exit(1);
}

/**
 * Compara as abas até `ate` com os importados da casa `hid`, imprime o que
 * muda por mês e, com `gravar`, grava. Com erro, nada se grava.
 */
async function importar(abas, { hid, ate, gravar }) {
  const fs = await firestore(projeto());
  const casa = `${fs.docs}/households/${hid}`;
  const lida = await fs.cliente.get(casa, { resolveOnHTTPError: true });
  if (lida.status === 404) falhar(`a casa ${hid} não existe`);
  if (lida.status >= 400) falhar(`a leitura da casa falhou (HTTP ${lida.status})`);

  const consultar = async (colecao, where) => {
    const { body } = await fs.cliente.post(`${casa}:runQuery`, {
      structuredQuery: { from: [{ collectionId: colecao }], ...(where ? { where } : {}) },
    });
    return body.filter((r) => r.document).map((r) => ({ id: idDe(r.document), ...deCampos(r.document.fields) }));
  };
  const contas = await consultar('accounts');
  const daOrigem = (origem) =>
    consultar('transactions', {
      fieldFilter: { field: { fieldPath: 'origem' }, op: 'EQUAL', value: { stringValue: origem } },
    });
  const existentes = new Map((await daOrigem('import')).map(({ id, ...campos }) => [id, campos]));
  const manuais = await daOrigem('manual');

  const { lancamentos, meses, fora, erros } = lancamentosDoImport(abas, { contas, ate });
  for (const mes of fora) console.log(`import: ${mes} fica de fora, depois de --ate ${ate}`);
  if (erros.length > 0) {
    for (const e of erros) console.log(`  ERRO import: ${e}`);
    falhar(`${erros.length} erro(s) no import: nada foi gravado`);
  }

  // O mês com lançamento manual pode ser o que o casal fecha no app em
  // paralelo: importado por cima, ele contaria duas vezes no fluxo de caixa.
  for (const mes of meses) {
    const n = manuais.filter((m) => String(m.data).startsWith(mes)).length;
    if (n > 0) {
      console.log(
        `import ${mes}: aviso: ${n} lançamento(s) manual(is) neste mês na casa. ` +
          `Se é o mês feito no app em paralelo, rode com --ate ${mesAnterior(mes)}`,
      );
    }
  }

  const plano = planoDeSincronia(lancamentos, existentes, meses);
  const mesDe = (id) => (lancamentos.get(id) ?? existentes.get(id)).data.slice(0, 7);
  for (const mes of meses) {
    const conta = (lista) => lista.filter((id) => mesDe(id) === mes).length;
    console.log(
      `import ${mes}: ${conta([...plano.criar, ...plano.atualizar, ...plano.iguais])} na planilha, ` +
        `${conta(plano.criar)} novos, ${conta(plano.atualizar)} a atualizar, ${conta(plano.iguais)} iguais, ` +
        `${conta(plano.remover)} a remover`,
    );
  }
  const transferencias = [...lancamentos.values()].filter((c) => c.contraConta).length;
  console.log(
    `import: ${lancamentos.size} lançamentos de ${meses.length} meses (${transferencias} transferências com a conta resolvida): ` +
      `${plano.criar.length} novos, ${plano.atualizar.length} a atualizar, ${plano.iguais.length} iguais, ` +
      `${plano.remover.length} a remover`,
  );

  if (!gravar) {
    console.log('import: nada foi gravado. Para gravar, rode de novo com --gravar');
    return;
  }
  // O nome completo do documento, sem a barra do começo do caminho da API.
  const nome = (id) => `${casa}/transactions/${id}`.slice(1);
  const escritas = [
    // A máscara cobre só os campos do import: a categoria que o app pôs fica,
    // e a contraConta sai da linha que deixou de ser transferência.
    ...[...plano.criar, ...plano.atualizar].map((id) => ({
      update: { name: nome(id), fields: paraCampos(lancamentos.get(id)) },
      updateMask: { fieldPaths: CAMPOS_DO_IMPORT },
    })),
    ...plano.remover.map((id) => ({ delete: nome(id) })),
  ];
  for (let i = 0; i < escritas.length; i += LOTE) {
    await fs.cliente.post(`${fs.docs}:commit`, { writes: escritas.slice(i, i + LOTE) });
  }
  console.log(`import: ${escritas.length} escrita(s) gravada(s) na casa ${hid}`);
}

/** O mês anterior a "AAAA-MM". */
function mesAnterior(mes) {
  const [a, m] = mes.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
}

main().catch((e) => falhar(e.message));
