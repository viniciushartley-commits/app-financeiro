// Gastos e receitas fixos. O histórico de cada mês fica em fixo.meses["AAAA-MM"]:
//   { valor }    valor só daquele mês
//   { lancId }   já pago/recebido/lançado (id do lançamento)
//   { pulado }   dispensado naquele mês
// fixo.valores = [{ desde, valor }] guarda as mudanças "daqui em diante".
import { dataNoMes, diferencaMeses, mesDe, somarMeses } from './datas.js';
import { faturaDaCompra } from './faturas.js';
import { partesDoFixo, somaPartes } from './partes.js';

export const idLancFixo = (fixoId, mes) => `fx_${fixoId}_${mes}`;

/** Último mês de um fixo que começa em `inicio` e tem n parcelas. */
export const fimPorParcelas = (inicio, n) => somarMeses(inicio, n - 1);

export function ocorreEm(f, mes) {
  if (f.meses?.[mes]?.lancId) return true;
  return mes >= f.inicio && (!f.fim || mes <= f.fim);
}

export function valorEm(f, mes) {
  const proprio = f.meses?.[mes]?.valor;
  if (Number.isInteger(proprio)) return proprio;
  let valor = f.valores[0].valor;
  for (const v of f.valores) if (v.desde <= mes) valor = v.valor;
  return valor;
}

/** Nova lista de valores com a mudança valendo de `mes` em diante. */
export function mudarValorDesde(valores, mes, valor) {
  return [...valores.filter((v) => v.desde < mes), { desde: mes, valor }];
}

export const dataEm = (f, mes) => dataNoMes(mes, f.dia);

/** No cartão, só vale a partir do mês em que o fixo passou para o cartão. */
export const vaiNoCartao = (f, mes) => Boolean(f.cartaoId) && mes >= (f.cartaoDesde || f.inicio);

/** pago | pulado | atrasado | pendente */
export function situacaoFixo(f, mes, hoje) {
  const m = f.meses?.[mes];
  if (m?.lancId) return 'pago';
  if (m?.pulado) return 'pulado';
  return dataEm(f, mes) < hoje && !vaiNoCartao(f, mes) ? 'atrasado' : 'pendente';
}

/** Número da parcela no mês, quando o fixo tem quantidade definida. */
export function parcelaEm(f, mes) {
  return f.parcelas ? diferencaMeses(f.inicio, mes) + 1 : null;
}

/** Ocorrências em aberto do início até o mês `ate` (inclui atrasadas de meses anteriores). */
export function emAberto(f, ate, hoje) {
  const lista = [];
  for (let m = f.inicio; m <= ate && (!f.fim || m <= f.fim); m = somarMeses(m, 1)) {
    const s = situacaoFixo(f, m, hoje);
    if (s === 'pendente' || s === 'atrasado') {
      lista.push({ fixo: f, mes: m, data: dataEm(f, m), valor: valorEm(f, m), situacao: s, cartao: vaiNoCartao(f, m) });
    }
  }
  return lista;
}

/** Fixos no cartão cuja data já chegou e que precisam entrar na fatura. */
export function aLancarNoCartao(fixos, hoje) {
  return fixos.filter((f) => f.cartaoId && !f.excluido)
    .flatMap((f) => emAberto(f, mesDe(hoje), hoje).filter((o) => o.cartao && o.data <= hoje));
}

/** Fixos ainda não lançados que vão cair na fatura (previsão). */
export function previstosNaFatura(fixos, cartao, faturaMes, hoje) {
  const lista = [];
  for (const f of fixos) {
    if (f.cartaoId !== cartao.id) continue;
    for (let i = -2; i <= 0; i++) {
      const m = somarMeses(faturaMes, i);
      if (!ocorreEm(f, m) || !vaiNoCartao(f, m)) continue;
      if (situacaoFixo(f, m, hoje) !== 'pendente') continue;
      const data = dataEm(f, m);
      if (faturaDaCompra(cartao, data) === faturaMes) lista.push({ fixo: f, mes: m, data, valor: valorEm(f, m) });
    }
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data));
}

/** Quanto do fixo é nosso, sem a parte de outras pessoas. */
export const nossoValorEm = (f, mes) => {
  const valor = valorEm(f, mes);
  return valor - somaPartes({ partes: partesDoFixo(f, valor) });
};

/** Soma dos fixos de um mês, ignorando os cortados, os dispensados e a parte dos outros. */
export function totalFixos(fixos, mes, cortados = new Set()) {
  const t = { receita: 0, despesa: 0 };
  for (const f of fixos) {
    if (cortados.has(f.id) || !ocorreEm(f, mes) || f.meses?.[mes]?.pulado) continue;
    t[f.tipo] += nossoValorEm(f, mes);
  }
  return t;
}

/** Sobra do mês e dos próximos 12 meses com os cortes escolhidos. Não grava nada. */
export function simular(fixos, mes, cortados, outrosGastos = 0) {
  const sobra = (m, c) => {
    const t = totalFixos(fixos, m, c);
    return t.receita - t.despesa - outrosGastos;
  };
  const nenhum = new Set();
  const ano = (c) => Array.from({ length: 12 }, (_, i) => sobra(somarMeses(mes, i), c)).reduce((a, b) => a + b, 0);
  const r = {
    mesAtual: sobra(mes, nenhum), mesComCortes: sobra(mes, cortados),
    anoAtual: ano(nenhum), anoComCortes: ano(cortados),
  };
  r.economiaMes = r.mesComCortes - r.mesAtual;
  r.economiaAno = r.anoComCortes - r.anoAtual;
  return r;
}
