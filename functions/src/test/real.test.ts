// As capturas reais, exportadas pelo `scripts/capturas.mjs exportar` para `dados-reais/`, que o git
// ignora. Pulado sem o arquivo. Imprime só contagens, sem texto nem valor.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { classificar } from '../classificar.js';

const ARQUIVO = path.resolve(process.cwd(), '..', 'dados-reais', 'capturas.json');

/** Títulos dos avisos de dinheiro movido vistos nas capturas reais: todos têm de ser reconhecidos. */
const TRANSACIONAIS = [
  /^Compra no crédito aprovada$/,
  /^Compra no débito aprovada$/,
  /^Compra no crédito$/,
  /^Transferência recebida$/,
  /^Pix (recebido|enviado)$/,
  /^Você pagou R\$/,
  /^Você ganhou R\$ .* de cashback$/,
];

test('as capturas reais se classificam, e todo aviso de dinheiro movido é reconhecido', { skip: !existsSync(ARQUIVO) && 'sem dados-reais/capturas.json' }, () => {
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
