// As capturas reais, exportadas pelo `scripts/capturas.mjs exportar` para `dados-reais/`, que o git
// ignora. Pulado sem o arquivo. Imprime só contagens, sem texto nem valor.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { CARTEIRA } from '../bancos.js';
import { classificar } from '../classificar.js';
import { parDaCarteira, repeticaoDe, type Vizinha } from '../vizinhas.js';

const ARQUIVO = path.resolve(process.cwd(), '..', 'dados-reais', 'capturas.json');
const SEM_ARQUIVO = !existsSync(ARQUIVO) && 'sem dados-reais/capturas.json';

/** Títulos dos avisos de dinheiro movido vistos nas capturas reais: todos têm de ser reconhecidos. */
const TRANSACIONAIS = [
  /^Compra no crédito aprovada$/,
  /^Compra no débito aprovada$/,
  /^Compra no crédito$/,
  /^Transferência recebida$/,
  /^Pix (recebido|enviado)$/,
  /^Você pagou R\$/,
  /^Você ganhou R\$ .* de cashback$/,
  /^Você recebeu R\$ [\d.,]+$/,
];

test('as capturas reais se classificam, e todo aviso de dinheiro movido é reconhecido', { skip: SEM_ARQUIVO }, () => {
  const capturas: { id: string; pacote: string; titulo?: string; texto: string; canal?: string }[] = JSON.parse(readFileSync(ARQUIVO, 'utf8'));
  const contagem = new Map<string, number>();
  const perdidas: string[] = [];
  for (const c of capturas) {
    const r = classificar(c);
    const chave = r.status === 'reconhecida' ? `reconhecida ${r.banco} ${r.aviso.tipo}` : r.status === 'ignorada' ? `ignorada ${r.motivo}` : r.status;
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
    const transacional = c.canal !== 'NUBANK_NOTIFICATION_CHANNEL_PROMOTIONS' && TRANSACIONAIS.some((t) => t.test((c.titulo ?? '').trim()));
    if (transacional && r.status !== 'reconhecida') perdidas.push(`${c.id} (${c.pacote})`);
  }
  for (const [chave, n] of [...contagem].sort()) console.log(`  ${String(n).padStart(3)}  ${chave}`);
  assert.deepEqual(perdidas, [], 'avisos de dinheiro movido sem reconhecimento');
});

test('nas capturas reais, todo aviso da Carteira do Google acha o aviso do banco', { skip: SEM_ARQUIVO }, () => {
  const capturas: { id: string; pacote: string; titulo?: string; texto: string; canal?: string; postedAt: string; status: string }[] =
    JSON.parse(readFileSync(ARQUIVO, 'utf8'));
  // Como no reprocessamento: a Carteira volta a nova e é lida em ordem, com todos os avisos do banco já gravados.
  const vizinhas: Vizinha[] = capturas
    .map((c) => ({ ...c, postedAtMs: Date.parse(c.postedAt), status: c.pacote === CARTEIRA ? 'nova' : c.status }))
    .sort((a, b) => a.postedAtMs - b.postedAtMs);
  let pares = 0;
  let repetidas = 0;
  let maiorIntervaloMs = 0;
  const semPar: string[] = [];
  for (const w of vizinhas.filter((v) => v.pacote === CARTEIRA && classificar(v).status === 'carteira')) {
    if (repeticaoDe(w, vizinhas)) {
      repetidas++;
      continue;
    }
    const par = parDaCarteira(w, vizinhas);
    if (!par) {
      semPar.push(w.id);
      continue;
    }
    pares++;
    maiorIntervaloMs = Math.max(maiorIntervaloMs, Math.abs(par.postedAtMs - w.postedAtMs));
    Object.assign(w, { status: 'duplicada', duplicadaDe: par.id });
  }
  console.log(`  Carteira: ${pares} com par, ${repetidas} repetidas, ${semPar.length} sem par, maior intervalo ${maiorIntervaloMs / 1000} s`);
  assert.deepEqual(semPar, [], 'avisos da Carteira sem o aviso do banco');
});
