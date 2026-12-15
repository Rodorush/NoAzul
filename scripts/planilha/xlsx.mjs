// Leitor mínimo de .xlsx, sem dependências: lê o zip pelo diretório central e
// tira de cada aba o valor e a fórmula das células. Não lê estilos, mesclagens
// nem formatos, então a data sai como o número serial do Excel. Não suporta
// ZIP64, que só aparece em arquivo acima de 4 GiB.
import { inflateRawSync } from 'node:zlib';

const ASSINATURA_FIM = 0x06054b50;
const ASSINATURA_CENTRAL = 0x02014b50;
const ASSINATURA_LOCAL = 0x04034b50;

/** Entradas de um zip, como Map de nome para conteúdo descomprimido. */
export function lerZip(buf) {
  let fim = -1;
  // O registro de fim fica nos últimos 22 bytes, mais um comentário de até 64 KiB.
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === ASSINATURA_FIM) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new Error('não é um arquivo zip');

  const total = buf.readUInt16LE(fim + 10);
  let p = buf.readUInt32LE(fim + 16);
  const entradas = new Map();
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== ASSINATURA_CENTRAL) throw new Error('diretório central do zip inválido');
    const metodo = buf.readUInt16LE(p + 10);
    const tamanho = buf.readUInt32LE(p + 20);
    const tamNome = buf.readUInt16LE(p + 28);
    const tamExtra = buf.readUInt16LE(p + 30);
    const tamComentario = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nome = buf.toString('utf8', p + 46, p + 46 + tamNome);

    if (buf.readUInt32LE(local) !== ASSINATURA_LOCAL) throw new Error(`cabeçalho local inválido em ${nome}`);
    // O cabeçalho local tem nome e extra próprios, que podem diferir dos do central.
    const inicio = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const dados = buf.subarray(inicio, inicio + tamanho);
    if (metodo === 0) entradas.set(nome, dados);
    else if (metodo === 8) entradas.set(nome, inflateRawSync(dados));
    else throw new Error(`compressão ${metodo} não suportada em ${nome}`);

    p += 46 + tamNome + tamExtra + tamComentario;
  }
  return entradas;
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function desescapar(texto) {
  return texto.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e) => {
    if (e.startsWith('#x')) return String.fromCodePoint(parseInt(e.slice(2), 16));
    if (e.startsWith('#')) return String.fromCodePoint(parseInt(e.slice(1), 10));
    return ENTIDADES[e];
  });
}

function atributos(tag) {
  const a = {};
  for (const m of tag.matchAll(/([\w:]+)="([^"]*)"/g)) a[m[1]] = desescapar(m[2]);
  return a;
}

/** Texto de um <si> ou <is>: junta os <t>, sem as anotações fonéticas (<rPh>). */
function textoRico(xml) {
  const semFonetica = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  let texto = '';
  for (const m of semFonetica.matchAll(/<t(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/t>)/g)) texto += desescapar(m[1] ?? '');
  return texto;
}

function textosCompartilhados(xml) {
  if (!xml) return [];
  return [...xml.matchAll(/<si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => textoRico(m[1] ?? ''));
}

function caminhoDoAlvo(alvo) {
  return alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`;
}

// Referência A1 fora de nome de função: "C2", "$C$2", mas não o "LOG10" de LOG10(.
const REFERENCIA = /(?<![A-Za-z_\d])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(A-Za-z_])/g;

const numeroDaColuna = (letras) => [...letras].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

function letrasDaColuna(n) {
  let letras = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras;
  return letras;
}

function posicao(ref) {
  const [, letras, linha] = /^([A-Z]+)(\d+)$/.exec(ref);
  return { coluna: numeroDaColuna(letras), linha: Number(linha) };
}

/**
 * A fórmula da célula `de` levada para a célula `para`, como o Excel faz ao
 * copiar: as referências relativas andam o mesmo tanto que a célula, e as com
 * `$` ficam. A que sai antes da coluna A ou acima da linha 1 vira `#REF!`. O
 * texto entre aspas e o nome de aba entre apóstrofos não mudam. Não desloca
 * intervalo de coluna ou de linha inteira (`C:C`, `2:2`), que a linha de soma
 * da planilha não usa.
 */
export function deslocarFormula(formula, de, para) {
  const a = posicao(de);
  const b = posicao(para);
  const desloca = (_, fixaColuna, letras, fixaLinha, linha) => {
    const coluna = fixaColuna ? numeroDaColuna(letras) : numeroDaColuna(letras) + b.coluna - a.coluna;
    const novaLinha = fixaLinha ? Number(linha) : Number(linha) + b.linha - a.linha;
    if (coluna < 1 || novaLinha < 1) return '#REF!';
    return `${fixaColuna}${letrasDaColuna(coluna)}${fixaLinha}${novaLinha}`;
  };
  return formula
    .split(/("[^"]*"|'[^']*')/)
    .map((trecho, i) => (i % 2 === 1 ? trecho : trecho.replace(REFERENCIA, desloca)))
    .join('');
}

/**
 * Células de uma aba, como Map de referência ("A1") para { valor, formula }.
 * O valor é número, texto, booleano ou null (célula sem valor). A fórmula é o
 * texto dela, ou null. A fórmula compartilhada, que o Excel grava só na
 * célula-mestre quando a fórmula é arrastada, volta montada em cada célula do
 * grupo, como em `deslocarFormula`.
 */
function celulasDaAba(xml, compartilhados) {
  const celulas = new Map();
  const mestres = new Map();
  const dependentes = [];
  for (const m of xml.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const attr = atributos(m[1]);
    const corpo = m[2] ?? '';
    const v = corpo.match(/<v>([\s\S]*?)<\/v>/);
    const f = corpo.match(/<f(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/f>)/);
    const formula = f?.[2] ? desescapar(f[2]) : null;
    const attrF = f ? atributos(f[1] ?? '') : {};
    // Sem o `r`, não há de onde deslocar: a célula fica com a fórmula que tem.
    if (attrF.t === 'shared' && attrF.si !== undefined && attr.r) {
      if (formula) mestres.set(attrF.si, { ref: attr.r, formula });
      else dependentes.push([attr.r, attrF.si]);
    }
    let valor = null;
    if (attr.t === 'inlineStr') valor = textoRico(corpo.match(/<is>([\s\S]*?)<\/is>/)?.[1] ?? '');
    else if (v) {
      const bruto = desescapar(v[1]);
      if (attr.t === 's') valor = compartilhados[Number(bruto)];
      else if (attr.t === 'str' || attr.t === 'e') valor = bruto;
      else if (attr.t === 'b') valor = bruto === '1';
      else valor = Number(bruto);
    }
    celulas.set(attr.r, { valor, formula });
  }
  for (const [ref, si] of dependentes) {
    const mestre = mestres.get(si);
    if (mestre) celulas.get(ref).formula = deslocarFormula(mestre.formula, mestre.ref, ref);
  }
  return celulas;
}

/** Abas de um .xlsx, na ordem da pasta de trabalho, como [{ nome, celulas }]. */
export function lerXlsx(buf) {
  const zip = lerZip(buf);
  const texto = (nome) => zip.get(nome)?.toString('utf8');
  const workbook = texto('xl/workbook.xml');
  if (!workbook) throw new Error('sem xl/workbook.xml: não é uma pasta de trabalho do Excel');

  const alvos = new Map();
  for (const m of (texto('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\s([^>]*?)\/?>/g)) {
    const a = atributos(m[1]);
    alvos.set(a.Id, a.Target);
  }
  const compartilhados = textosCompartilhados(texto('xl/sharedStrings.xml'));

  return [...workbook.matchAll(/<sheet\s([^>]*?)\/?>/g)].map((m) => {
    const a = atributos(m[1]);
    const alvo = alvos.get(a['r:id']);
    const xml = alvo && texto(caminhoDoAlvo(alvo));
    if (!xml) throw new Error(`aba ${a.name} sem conteúdo no arquivo`);
    return { nome: a.name, celulas: celulasDaAba(xml, compartilhados) };
  });
}
