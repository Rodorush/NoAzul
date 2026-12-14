#!/usr/bin/env node
// Lê a planilha de referência do casal (.xlsx) e confere cada aba mensal: as
// somas batem com a linha de SUM, e a âncora mais os previstos dá o
// S.Acumulado. Imprime o resumo por aba, os avisos e os erros. Ainda não grava
// na casa: a gravação entra com o modelo de lançamentos, no C2.
//
// Uso:
//   node scripts/planilha.mjs <planilha.xlsx> [--regras <json>] [--json <saída>] [--hoje AAAA-MM-DD]
//
// As regras (transferências para conta própria) vêm de --regras, ou de
// dados-reais/planilha-regras.json quando o arquivo existe. O --json grava o
// resultado completo; como ele tem dado real, o destino é dados-reais/.
// Sai com código 1 se alguma aba tiver erro.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { lerPlanilha } from './planilha/interpretar.mjs';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const REGRAS_PADRAO = path.join(RAIZ, 'dados-reais', 'planilha-regras.json');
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

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { regras: { type: 'string' }, json: { type: 'string' }, hoje: { type: 'string' } },
  });
  if (positionals.length !== 1) falhar('uso: planilha.mjs <planilha.xlsx> [--regras <json>] [--json <saída>] [--hoje AAAA-MM-DD]');
  const hoje = values.hoje ?? new Date().toLocaleDateString('sv-SE');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hoje)) falhar('--hoje no formato AAAA-MM-DD');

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
  if (comErro > 0) process.exit(1);
}

try {
  main();
} catch (e) {
  falhar(e.message);
}
