// Interpreta uma aba mensal da planilha de referência do casal.
//
// Layout de cada aba (nome "MM-AAAA" ou "Resumo mês MM-AAAA"):
//   linha 1: Data | Descrição | A Receber | Recebido | A Pagar | Pago | S.Acumulado
//   linha 2: a âncora (descrição "Saldo..."), saldo conferido do caixa
//   depois:  um lançamento por linha, até a linha de SUM das colunas C a F
// O S.Acumulado (G) soma C − D − E + F linha a linha. Por isso o status sai dos
// valores, não da cor da célula: é previsto quando há A Receber sem Recebido ou
// A Pagar sem Pago. As colunas a partir da H são tabelas laterais, ignoradas.
//
// A âncora já inclui todo realizado da aba, mesmo o de data depois da linha 2:
// o S.Acumulado soma só os previstos. Por isso ela vale como conferida no dia
// do último realizado.

import { lerXlsx } from './xlsx.mjs';

const CABECALHO = { A: 'Data', B: 'Descrição', C: 'A Receber', D: 'Recebido', E: 'A Pagar', F: 'Pago', G: 'S.Acumulado' };
const NOME_ABA = /^(?:Resumo mês )?(\d{2})-(\d{4})$/;
// Serial do Excel (sistema 1900) de 01/01/1970.
const SERIAL_EPOCA = 25569;

/** Mês da aba como "AAAA-MM", ou null se a aba não é mensal. */
export function mesDaAba(nome) {
  const m = NOME_ABA.exec(nome);
  return m ? `${m[2]}-${m[1]}` : null;
}

/** Data serial do Excel como "AAAA-MM-DD". */
export function dataDoSerial(serial) {
  return new Date(Math.round((serial - SERIAL_EPOCA) * 86_400_000)).toISOString().slice(0, 10);
}

const centavos = (valor) => Math.round(valor * 100);

/**
 * Lê uma aba mensal.
 *
 * @param aba `{ nome, celulas }`, como `lerXlsx` devolve.
 * @param opcoes.regras `{ transferencias }`: a descrição de cada linha que é
 *   transferência para conta própria, com `{ destino, tipo, banco, titular }`.
 * @param opcoes.hoje "AAAA-MM-DD". Numa aba de mês anterior ao de hoje, o
 *   previsto que sobrou entra como realizado.
 * @returns `{ aba, mes, ancora, lancamentos, avisos, erros, conferencia,
 *   saldoPlanilha }`. Os valores vêm em centavos, com sinal: receita positiva,
 *   despesa negativa. Os lançamentos vêm ordenados por data. Com erro, a aba
 *   não serve de histórico.
 *   - `ancora`: `{ data, valorCentavos, conferidaEm }`. A `data` é a da linha
 *     2, e `conferidaEm` é a do último realizado da aba, ou a da linha 2 se
 *     ela for depois.
 *   - `saldoPlanilha`: `{ finalCentavos, menor: { data, valorCentavos } }`,
 *     o que o S.Acumulado mostra, lido sem calcular: o da última linha e o
 *     primeiro menor, com a data da linha. É o gabarito do saldo projetado.
 */
export function interpretarAba(aba, { regras = {}, hoje }) {
  const mes = mesDaAba(aba.nome);
  if (!mes) throw new Error(`a aba ${aba.nome} não é mensal`);
  const transferencias = regras.transferencias ?? {};
  const mesFechado = mes < hoje.slice(0, 7);
  const valor = (ref) => aba.celulas.get(ref)?.valor ?? null;

  const r = {
    aba: aba.nome,
    mes,
    ancora: null,
    lancamentos: [],
    avisos: [],
    erros: [],
    conferencia: null,
    saldoPlanilha: null,
  };
  const erro = (linha, texto) => r.erros.push({ linha, texto });
  const aviso = (linha, texto) => r.avisos.push({ linha, texto });

  for (const [col, esperado] of Object.entries(CABECALHO)) {
    if (String(valor(`${col}1`) ?? '').trim() !== esperado) erro(1, `cabeçalho ${col}1 diferente de "${esperado}"`);
  }
  if (r.erros.length > 0) return r;

  // A linha de soma é a primeira, a partir da 2, com SUM na coluna C.
  const linhas = [...new Set([...aba.celulas.keys()].map((ref) => Number(ref.replace(/^[A-Z]+/, ''))))];
  const soma = linhas
    .filter((n) => n >= 2 && /^SUM\(/i.test(aba.celulas.get(`C${n}`)?.formula ?? ''))
    .sort((a, b) => a - b)[0];
  if (!soma) {
    erro(null, 'sem a linha de SUM na coluna C');
    return r;
  }
  const ultima = soma - 1;

  const somas = { C: 0, D: 0, E: 0, F: 0 };
  let acumulado = 0;
  for (let n = 2; n <= ultima; n++) {
    const [A, B, C, D, E, F] = ['A', 'B', 'C', 'D', 'E', 'F'].map((col) => valor(`${col}${n}`));
    if ([A, B, C, D, E, F].every((v) => v === null || v === '')) continue;
    const descricao = String(B ?? '').trim();

    if (typeof A !== 'number') {
      erro(n, 'linha sem data');
      continue;
    }
    if ([C, D, E, F].some((v) => v !== null && typeof v !== 'number')) {
      erro(n, 'valor que não é número');
      continue;
    }
    const [c, d, e, f] = [C, D, E, F].map((v) => (v === null ? null : centavos(v)));
    somas.C += c ?? 0;
    somas.D += d ?? 0;
    somas.E += e ?? 0;
    somas.F += f ?? 0;

    const data = dataDoSerial(A);
    if (data.slice(0, 7) !== mes) erro(n, `data ${data} fora do mês da aba: corrija na planilha`);

    if (n === 2) {
      if (!descricao.startsWith('Saldo')) erro(n, 'a linha 2 não é a âncora "Saldo"');
      r.ancora = { data, valorCentavos: (c ?? 0) - (d ?? 0) - (e ?? 0) + (f ?? 0) };
      acumulado = r.ancora.valorCentavos;
      continue;
    }

    const receita = c !== null || d !== null;
    const despesa = e !== null || f !== null;
    if (receita && despesa) {
      erro(n, 'receita e despesa na mesma linha');
      continue;
    }
    if (!receita && !despesa) {
      aviso(n, `"${descricao}" sem valor: pulada`);
      continue;
    }
    const [esperado, efetivo] = receita ? [c, d] : [e, f];
    // O S.Acumulado soma C − D − E + F: o realizado sem o valor esperado ao
    // lado move o saldo da planilha, e a conferência do saldo acusa a aba.
    if (esperado === null && efetivo !== null) {
      aviso(
        n,
        receita
          ? `"${descricao}" com Recebido e sem A Receber: o S.Acumulado da planilha desconta o valor nessa linha`
          : `"${descricao}" com Pago e sem A Pagar: o S.Acumulado da planilha soma o valor nessa linha`,
      );
    }
    if (esperado !== null && efetivo !== null && esperado !== efetivo) {
      erro(n, `"${descricao}" com valor efetivado diferente do previsto`);
      continue;
    }
    const previsto = efetivo === null;
    const bruto = esperado ?? efetivo;
    if (previsto) acumulado += receita ? bruto : -bruto;
    if (bruto === 0) {
      aviso(n, `"${descricao}" com valor zero: pulada`);
      continue;
    }

    const lancamento = {
      linha: n,
      data,
      descricao,
      valorCentavos: receita ? bruto : -bruto,
      status: previsto ? 'previsto' : 'realizado',
      statusPlanilha: previsto ? 'previsto' : 'realizado',
      natureza: receita ? 'receita' : 'despesa',
    };
    if (previsto && mesFechado) {
      lancamento.status = 'realizado';
      aviso(n, `"${descricao}" prevista em mês fechado: entra como realizada`);
    }
    if (transferencias[descricao]) {
      lancamento.natureza = 'transferencia';
      lancamento.destino = transferencias[descricao];
    } else if (descricao.startsWith('Cartão ')) {
      lancamento.natureza = 'fatura';
      lancamento.cartao = descricao.slice('Cartão '.length);
    }
    r.lancamentos.push(lancamento);
  }

  if (!r.ancora) erro(2, 'sem a âncora "Saldo"');
  else {
    const realizados = r.lancamentos.filter((l) => l.statusPlanilha === 'realizado').map((l) => l.data);
    r.ancora.conferidaEm = [r.ancora.data, ...realizados].sort().at(-1);
  }

  // Conferência: as somas batem com a linha de SUM, e a âncora mais os
  // previstos da planilha dá o S.Acumulado da última linha.
  const conferencia = { somas: true, saldo: true };
  for (const col of ['C', 'D', 'E', 'F']) {
    const celula = aba.celulas.get(`${col}${soma}`);
    if (celula?.formula?.replace(/\$/g, '').toUpperCase() !== `SUM(${col}2:${col}${ultima})`) {
      erro(soma, `a soma da coluna ${col} não cobre as linhas 2 a ${ultima}`);
      conferencia.somas = false;
    } else if (typeof celula.valor !== 'number' || centavos(celula.valor) !== somas[col]) {
      erro(soma, `a soma da coluna ${col} não bate com as linhas`);
      conferencia.somas = false;
    }
  }
  const g = valor(`G${ultima}`);
  if (typeof g !== 'number' || centavos(g) !== acumulado) {
    erro(ultima, 'o S.Acumulado não bate com a âncora mais os previstos');
    conferencia.saldo = false;
  }
  r.conferencia = conferencia;

  let menor = null;
  for (let n = 2; n <= ultima; n++) {
    const [A, G] = [valor(`A${n}`), valor(`G${n}`)];
    if (typeof A !== 'number' || typeof G !== 'number') continue;
    if (menor === null || centavos(G) < menor.valorCentavos) menor = { data: dataDoSerial(A), valorCentavos: centavos(G) };
  }
  if (typeof g === 'number' && menor) r.saldoPlanilha = { finalCentavos: centavos(g), menor };

  r.lancamentos.sort((a, b) => a.data.localeCompare(b.data) || a.linha - b.linha);
  return r;
}

/** Lê a planilha inteira: as abas mensais interpretadas e os nomes das outras. */
export function lerPlanilha(buf, { regras = {}, hoje }) {
  const abas = [];
  const ignoradas = [];
  for (const aba of lerXlsx(buf)) {
    if (mesDaAba(aba.nome)) abas.push(interpretarAba(aba, { regras, hoje }));
    else ignoradas.push(aba.nome);
  }
  return { abas, ignoradas };
}
