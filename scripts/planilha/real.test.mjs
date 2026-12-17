// Teste com a planilha real, em dados-reais/planilha.xlsx, que o git ignora.
// É pulado quando o arquivo não existe. Confere só a consistência das abas,
// sem nenhum valor real no código.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { lerPlanilha } from './interpretar.mjs';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const PLANILHA = path.join(RAIZ, 'dados-reais', 'planilha.xlsx');
const REGRAS = path.join(RAIZ, 'dados-reais', 'planilha-regras.json');

test('a planilha real confere em todas as abas mensais', { skip: !existsSync(PLANILHA) && 'sem dados-reais/planilha.xlsx' }, () => {
  const regras = existsSync(REGRAS) ? JSON.parse(readFileSync(REGRAS, 'utf8')) : {};
  const hoje = new Date().toLocaleDateString('sv-SE');
  const { abas } = lerPlanilha(readFileSync(PLANILHA), { regras, hoje });
  assert.ok(abas.length > 0, 'nenhuma aba mensal');
  for (const aba of abas) {
    assert.deepEqual(aba.erros, [], `erros na aba ${aba.aba}`);
    assert.deepEqual(aba.conferencia, { somas: true, saldo: true }, `conferência da aba ${aba.aba}`);
    assert.ok(aba.ancora, `sem âncora na aba ${aba.aba}`);
    assert.ok(aba.ancora.conferidaEm >= aba.ancora.data, `âncora conferida antes da linha 2 na aba ${aba.aba}`);
    assert.ok(aba.saldoPlanilha, `sem o saldo da planilha na aba ${aba.aba}`);
    for (const l of aba.lancamentos) assert.equal(l.data.slice(0, 7), aba.mes, `data fora do mês na aba ${aba.aba}`);
  }
});
