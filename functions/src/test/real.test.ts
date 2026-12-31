// As capturas reais, exportadas pelo `scripts/capturas.mjs exportar` para `dados-reais/`, que o git
// ignora. Pulado sem o arquivo. Imprime só contagens, sem texto nem valor.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { CARTEIRA } from '../bancos.js';
import { classificar } from '../classificar.js';
import { JANELA_PIX_MS } from '../transferencia.js';
import { contaOperacao, parDaCarteira, repeticaoDe, repostaDaCarteira, valorDoAviso, type Vizinha } from '../vizinhas.js';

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
  / te devolveu R\$ [\d.,]+$/,
];

/** O texto do saque, que vem com o nome do banco no título. */
const SAQUE = /^Você fez um saque /;

test('as capturas reais se classificam, e todo aviso de dinheiro movido é reconhecido', { skip: SEM_ARQUIVO }, () => {
  const capturas: { id: string; pacote: string; titulo?: string; texto: string; canal?: string }[] = JSON.parse(readFileSync(ARQUIVO, 'utf8'));
  const contagem = new Map<string, number>();
  const perdidas: string[] = [];
  for (const c of capturas) {
    const r = classificar(c);
    const chave = r.status === 'reconhecida' ? `reconhecida ${r.banco} ${r.aviso.tipo}` : r.status === 'ignorada' ? `ignorada ${r.motivo}` : r.status;
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
    const transacional = c.canal !== 'NUBANK_NOTIFICATION_CHANNEL_PROMOTIONS' && (TRANSACIONAIS.some((t) => t.test((c.titulo ?? '').trim())) || SAQUE.test(c.texto.trim()));
    if (transacional && r.status !== 'reconhecida') perdidas.push(`${c.id} (${c.pacote})`);
  }
  for (const [chave, n] of [...contagem].sort()) console.log(`  ${String(n).padStart(3)}  ${chave}`);
  assert.deepEqual(perdidas, [], 'avisos de dinheiro movido sem reconhecimento');
});

/** Até quanto antes ou depois se procura o aviso do banco que a Carteira devia ter achado. */
const PERTO_MS = 60 * 60_000;

test('nas capturas reais, o aviso da Carteira do Google acha o do banco, quando o banco avisou', { skip: SEM_ARQUIVO }, () => {
  const capturas: { id: string; pacote: string; titulo?: string; texto: string; canal?: string; postedAt: string; status: string }[] =
    JSON.parse(readFileSync(ARQUIVO, 'utf8'));
  // Como no reprocessamento: a Carteira volta a nova e é lida em ordem, com todos os avisos do banco já gravados.
  const vizinhas: Vizinha[] = capturas
    .map((c) => ({ ...c, postedAtMs: Date.parse(c.postedAt), status: c.pacote === CARTEIRA ? 'nova' : c.status }))
    .sort((a, b) => a.postedAtMs - b.postedAtMs);
  let pares = 0;
  let repetidas = 0;
  let maiorIntervaloMs = 0;
  const repostas: Vizinha[] = [];
  let maiorRepostaMs = 0;
  const semPar: Vizinha[] = [];
  for (const w of vizinhas.filter((v) => v.pacote === CARTEIRA && classificar(v).status === 'carteira')) {
    if (repeticaoDe(w, vizinhas)) {
      repetidas++;
      continue;
    }
    const par = parDaCarteira(w, vizinhas);
    const reposta = par ? null : repostaDaCarteira(w, vizinhas);
    if (reposta) {
      repostas.push(w);
      maiorRepostaMs = Math.max(maiorRepostaMs, Math.abs(reposta.postedAtMs - w.postedAtMs));
      Object.assign(w, { status: 'duplicada', duplicadaDe: reposta.id });
      continue;
    }
    if (!par) {
      semPar.push(w);
      continue;
    }
    pares++;
    maiorIntervaloMs = Math.max(maiorIntervaloMs, Math.abs(par.postedAtMs - w.postedAtMs));
    Object.assign(w, { status: 'duplicada', duplicadaDe: par.id });
  }
  console.log(`  Carteira: ${pares} com par, ${repetidas} repetidas, ${semPar.length} sem par, maior intervalo ${maiorIntervaloMs / 1000} s`);
  console.log(`  Carteira: ${repostas.length} repostas, a mais distante da anterior a ${Math.round(maiorRepostaMs / 60_000)} min`);
  // Sem par nenhum, a Carteira avisou o que o banco não avisou, e ela fica para o casal ver. O erro é haver perto
  // dela um aviso do banco com o mesmo valor que também ficou sem par. A reposta com um assim é outra compra.
  const comCarteira = new Set(vizinhas.filter((v) => v.pacote === CARTEIRA).map((v) => v.duplicadaDe));
  const perdidas = [...semPar, ...repostas].filter((w) => {
    const r = classificar(w);
    return r.status === 'carteira' && vizinhas.some((b) =>
      contaOperacao(b, vizinhas) && !comCarteira.has(b.id) && valorDoAviso(b) === r.valorCentavos
      && Math.abs(b.postedAtMs - w.postedAtMs) <= PERTO_MS);
  });
  assert.deepEqual(perdidas.map((w) => w.id), [], 'avisos da Carteira que não acharam o do banco');
});

test('nas capturas reais, o intervalo entre os dois bancos que avisam o mesmo Pix', { skip: SEM_ARQUIVO }, () => {
  const capturas: { pacote: string; titulo?: string; texto: string; canal?: string; postedAt: string }[] = JSON.parse(readFileSync(ARQUIVO, 'utf8'));
  const pontas = capturas.flatMap((c) => {
    const r = classificar(c);
    if (r.status !== 'reconhecida' || (r.aviso.tipo !== 'entrada' && r.aviso.tipo !== 'saida')) return [];
    return [{ banco: r.banco, entra: r.aviso.tipo === 'entrada', valor: r.aviso.valorCentavos, ms: Date.parse(c.postedAt) }];
  });
  // Os nomes da casa não estão no arquivo: vale o mesmo valor em outro banco, em até uma hora. O par
  // além da janela pode ser coincidência, então o teste só o mostra.
  const intervalos = pontas.filter((p) => !p.entra).flatMap((saida) => pontas
    .filter((e) => e.entra && e.banco !== saida.banco && e.valor === saida.valor)
    .map((e) => Math.abs(e.ms - saida.ms))
    .filter((ms) => ms <= 60 * 60_000));
  const alem = intervalos.filter((ms) => ms > JANELA_PIX_MS).length;
  console.log(`  Pix nos dois bancos: ${intervalos.length} em até 1 h, ${alem} além da janela, maior intervalo ${Math.max(0, ...intervalos) / 1000} s`);
});
