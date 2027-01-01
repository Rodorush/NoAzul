#!/usr/bin/env node
// As capturas da casa, em households/{hid}/captures, pela sessão da Firebase
// CLI (scripts/lib/firestore-cli.mjs), por cima das regras.
//
// O exportar grava as capturas em JSON, para o teste dos parsers com o dado
// real (functions/src/test/real.test.ts). Como ele tem texto de notificação, o
// destino é dados-reais/, que o git ignora.
//
// O reprocessar volta a `nova` as capturas dos status pedidos, e a escrita
// dispara de novo a Cloud Function interpretarCaptura. Serve para a captura
// que um parser novo passa a entender e para a que ganhou o cadastro que
// faltava. A captura lançada fica fora do padrão: voltando a `nova`, ela
// recria o que o casal apagou no app.
//
// O relancar serve para a captura lançada que a Function passou a ler de outro
// jeito. Num lote só, ele apaga o lançamento ou a compra cap-{id} que veio do
// push e volta a captura a `nova`. A categoria posta no app e a marca de
// estorno se perdem, e ele as avisa. A captura do estorno, que aponta para a
// compra que ela marcou, e a que pagou um previsto não se relançam. Nada é
// gravado sem --gravar.
//
// O finais põe o final do cartão na compra de antes de o app o guardar: o do
// aviso, lido pelo parser da Function, ou o único do cartão. A lançada à mão num
// cartão com mais de um final fica sem ele, e se escolhe no app. Ele roda uma vez
// só, porque não distingue a compra antiga da que o casal deixou "Sem final" de
// propósito. Nada é gravado sem --gravar. Ele usa o functions/lib, do
// `npm --prefix functions run build`.
//
// Uso:
//   node scripts/capturas.mjs exportar <hid> [--saida <json>]
//   node scripts/capturas.mjs reprocessar <hid> [--status nova,naoEntendida,semCadastro] [--desde AAAA-MM-DD] [--gravar]
//   node scripts/capturas.mjs relancar <hid> --id <captura>[,<captura>] [--gravar]
//   node scripts/capturas.mjs finais <hid> [--gravar]
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { deCampos, firestore, idDe, projeto } from './lib/firestore-cli.mjs';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SAIDA_PADRAO = path.join(RAIZ, 'dados-reais', 'capturas.json');
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_PADRAO = ['nova', 'naoEntendida', 'semCadastro'];
// O commit da API REST aceita até 500 escritas.
const LOTE = 500;
const USO =
  'uso: capturas.mjs exportar <hid> [--saida <json>] | ' +
  'reprocessar <hid> [--status nova,naoEntendida,semCadastro] [--desde AAAA-MM-DD] [--gravar] | ' +
  'relancar <hid> --id <captura>[,<captura>] [--gravar] | ' +
  'finais <hid> [--gravar]';

function falhar(mensagem) {
  console.error(`capturas: ${mensagem}`);
  process.exit(1);
}

/** O texto de um campo da API REST, ou `undefined`. */
const texto = (campo) => campo?.stringValue ?? campo?.timestampValue;

/** As capturas da casa, em ordem de postedAt, como `{ id, nome, ...campos }`. */
async function capturas(fs, hid) {
  const { body } = await fs.cliente.post(`${fs.docs}/households/${hid}:runQuery`, {
    structuredQuery: {
      from: [{ collectionId: 'captures' }],
      orderBy: [{ field: { fieldPath: 'postedAt' }, direction: 'ASCENDING' }],
    },
  });
  return body
    .filter((r) => r.document)
    .map(({ document: d }) => ({
      id: idDe(d),
      nome: d.name,
      pacote: texto(d.fields?.pacote),
      titulo: texto(d.fields?.titulo),
      texto: texto(d.fields?.texto),
      canal: texto(d.fields?.canal),
      postedAt: texto(d.fields?.postedAt),
      status: texto(d.fields?.status),
      motivo: texto(d.fields?.motivo),
      lancamento: texto(d.fields?.lancamento),
    }));
}

/** Quantas capturas há por status, como "nova 3, lancada 10". */
function porStatus(lista) {
  const contagem = new Map();
  for (const c of lista) contagem.set(c.status, (contagem.get(c.status) ?? 0) + 1);
  return [...contagem].map(([s, n]) => `${s} ${n}`).join(', ') || 'nenhuma';
}

async function exportar(fs, hid, saida) {
  const lista = (await capturas(fs, hid)).map(({ nome, ...resto }) => resto);
  writeFileSync(saida, `${JSON.stringify(lista, null, 2)}\n`, { mode: 0o600 });
  console.log(`capturas: ${lista.length} exportada(s) para ${path.relative(process.cwd(), saida)} (${porStatus(lista)})`);
}

/** A escrita que volta a captura a nova. O reprocessarEm muda a que já está nova, para disparar a Function. */
const voltarANova = (captura, agora) => ({
  update: { name: captura.nome, fields: { status: { stringValue: 'nova' }, reprocessarEm: { timestampValue: agora } } },
  updateMask: { fieldPaths: ['status', 'reprocessarEm'] },
  currentDocument: { exists: true },
});

async function reprocessar(fs, hid, status, desde, gravar) {
  const todas = await capturas(fs, hid);
  const escolhidas = todas.filter((c) => status.includes(c.status) && (!desde || c.postedAt >= desde));
  console.log(`capturas: ${todas.length} na casa (${porStatus(todas)})`);
  console.log(`capturas: ${escolhidas.length} a reprocessar (${porStatus(escolhidas)})`);
  if (!gravar) {
    console.log('capturas: nada foi gravado. Para reprocessar, rode de novo com --gravar');
    return;
  }
  const agora = new Date().toISOString();
  const escritas = escolhidas.map((c) => voltarANova(c, agora));
  for (let i = 0; i < escritas.length; i += LOTE) {
    await fs.cliente.post(`${fs.docs}:commit`, { writes: escritas.slice(i, i + LOTE) });
  }
  console.log(`capturas: ${escritas.length} voltaram a nova, e a Function as interpreta de novo`);
}

async function relancar(fs, hid, ids, gravar) {
  const todas = await capturas(fs, hid);
  const escritas = [];
  const agora = new Date().toISOString();
  for (const id of ids) {
    const captura = todas.find((c) => c.id === id);
    if (!captura) falhar(`a captura ${id} não existe`);
    const caminho = captura.lancamento;
    if (captura.status === 'lancada' && caminho?.startsWith('purchases/') && caminho !== `purchases/cap-${id}`) {
      falhar(`a captura ${id} é um estorno: a compra que ela marcou se desmarca no app`);
    }
    if (captura.status === 'lancada' && caminho?.startsWith('transactions/') && caminho !== `transactions/cap-${id}`) {
      falhar(`a captura ${id} pagou um previsto: ele volta a previsto no app`);
    }
    if (captura.status !== 'lancada' || !/^(transactions|purchases)\/cap-/.test(caminho ?? '') || !caminho.endsWith(`/cap-${id}`)) {
      falhar(`a captura ${id} não está lançada (${captura.status})`);
    }
    const { body } = await fs.cliente.post(`${fs.docs}:batchGet`, { documents: [`${fs.docs.slice(1)}/households/${hid}/${caminho}`] });
    const doc = body.find((r) => r.found)?.found;
    // O apagado no app voltaria pelo relançamento, e o manual é do casal.
    if (!doc) falhar(`o lançamento da captura ${id} foi apagado no app`);
    const { origem, natureza, categoria, estornadaEm, foraDaMedia } = deCampos(doc.fields);
    if (origem !== 'captura') falhar(`o lançamento da captura ${id} não veio do push`);
    const perdas = [categoria && 'CATEGORIA', estornadaEm && 'ESTORNO', foraDaMedia && 'A MARCA DA MÉDIA'].filter(Boolean);
    console.log(`capturas: ${id}: ${natureza ?? 'compra'} a apagar e ler de novo${perdas.length ? ` (TEM ${perdas.join(' E ')}, que se perde)` : ''}`);
    // Com o updateTime, o que o casal mudar no meio faz o lote inteiro falhar.
    escritas.push({ delete: doc.name, currentDocument: { updateTime: doc.updateTime } }, voltarANova(captura, agora));
  }
  if (!gravar) {
    console.log('capturas: nada foi gravado. Para relançar, rode de novo com --gravar');
    return;
  }
  await fs.cliente.post(`${fs.docs}:commit`, { writes: escritas });
  console.log(`capturas: ${ids.length} voltaram a nova sem o lançamento, e a Function as interpreta de novo`);
}

/** Os documentos da [colecao] da casa, como vêm da API. */
async function documentos(fs, hid, colecao) {
  const { body } = await fs.cliente.post(`${fs.docs}/households/${hid}:runQuery`, {
    structuredQuery: { from: [{ collectionId: colecao }] },
  });
  return body.filter((r) => r.document).map((r) => r.document);
}

/** O parser dos avisos, o mesmo que a Function usa. */
async function parser() {
  try {
    return (await import('../functions/lib/classificar.js')).classificar;
  } catch (e) {
    if (e.code === 'ERR_MODULE_NOT_FOUND') falhar('falta o functions/lib: rode `npm --prefix functions run build`');
    throw e;
  }
}

async function finais(fs, hid, gravar) {
  const classificar = await parser();
  const [compras, cartoes, avisos] = await Promise.all([documentos(fs, hid, 'purchases'), documentos(fs, hid, 'cards'), capturas(fs, hid)]);
  const porCartao = new Map(
    cartoes.map((c) => {
      const { nome, finais: doCartao } = deCampos(c.fields);
      return [idDe(c), { nome, finais: doCartao?.split(',') ?? [], contagem: new Map() }];
    }),
  );
  const porAviso = new Map(avisos.map((c) => [c.id, c]));
  const escritas = [];
  for (const compra of compras) {
    const { cartao: id, final: gravado, origem, captura } = deCampos(compra.fields);
    const cartao = porCartao.get(id);
    if (gravado || !cartao) continue;
    const aviso = origem === 'captura' ? porAviso.get(captura) : undefined;
    const lido = aviso && classificar(aviso);
    const unico = cartao.finais.length === 1 ? cartao.finais[0] : undefined;
    const final = (lido?.status === 'reconhecida' ? lido.aviso.final : undefined) ?? unico;
    const resultado = !final ? 'sem final' : cartao.finais.includes(final) ? `final ${final}` : `final ${final}, que não está no cadastro`;
    const chave = `${origem === 'captura' ? 'do push' : 'à mão'}, ${resultado}`;
    cartao.contagem.set(chave, (cartao.contagem.get(chave) ?? 0) + 1);
    if (!final || !cartao.finais.includes(final)) continue;
    escritas.push({
      update: { name: compra.name, fields: { final: { stringValue: final } } },
      updateMask: { fieldPaths: ['final'] },
      // O que o casal mudar no meio faz o lote inteiro falhar.
      currentDocument: { updateTime: compra.updateTime },
    });
  }
  console.log(`capturas: ${compras.length} compra(s) na casa, ${escritas.length} a ganhar o final`);
  for (const { nome, contagem } of porCartao.values()) {
    for (const [chave, n] of [...contagem].sort()) console.log(`capturas: ${nome}: ${n} ${chave}`);
  }
  if (!gravar) {
    console.log('capturas: nada foi gravado. Para gravar o final, rode de novo com --gravar');
    return;
  }
  for (let i = 0; i < escritas.length; i += LOTE) {
    await fs.cliente.post(`${fs.docs}:commit`, { writes: escritas.slice(i, i + LOTE) });
  }
  console.log(`capturas: ${escritas.length} compra(s) com o final gravado`);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      saida: { type: 'string' },
      status: { type: 'string' },
      desde: { type: 'string' },
      id: { type: 'string' },
      gravar: { type: 'boolean', default: false },
    },
  });
  const [comando, hid, ...resto] = positionals;
  if (!hid || !ID.test(hid) || resto.length > 0) falhar(USO);
  if (comando === 'exportar') {
    await exportar(await firestore(projeto()), hid, path.resolve(values.saida ?? SAIDA_PADRAO));
  } else if (comando === 'reprocessar') {
    const status = values.status ? values.status.split(',').map((s) => s.trim()).filter(Boolean) : STATUS_PADRAO;
    if (values.desde && !DIA.test(values.desde)) falhar('o --desde vem como AAAA-MM-DD');
    await reprocessar(await firestore(projeto()), hid, status, values.desde, values.gravar);
  } else if (comando === 'relancar') {
    const ids = [...new Set((values.id ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
    // O lote leva duas escritas por captura.
    if (ids.length === 0 || ids.length > LOTE / 2 || ids.some((id) => !ID.test(id))) falhar(USO);
    await relancar(await firestore(projeto()), hid, ids, values.gravar);
  } else if (comando === 'finais') {
    await finais(await firestore(projeto()), hid, values.gravar);
  } else {
    falhar(USO);
  }
}

main().catch((e) => falhar(e.message));
