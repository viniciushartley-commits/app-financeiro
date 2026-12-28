// O que cada lançamento muda nos saldos e nas faturas. É a única fonte dessa
// regra: criar, editar, excluir e "Recalcular saldos" usam as mesmas funções.
import { idFatura } from './faturas.js';
import { somaPartes } from './partes.js';

/*
 Tipos:
  receita        entra na conta
  despesa        sai da conta, ou entra na fatura se tiver cartaoId
  estorno        abate a fatura do cartão e abate a despesa
  transferencia  sai de contaId e entra em contaDestinoId (não é receita nem despesa)
  pagamento      paga a fatura com o dinheiro de contaId (não é despesa: a compra já contou)
  ajuste         corrige o saldo; o valor pode ser negativo (não é receita nem despesa).
                 Com recebidoDe, é o dinheiro que outra pessoa devolveu (ver partes.js)
*/
export function efeitos(l) {
  const e = { contas: {}, faturas: {} };
  const conta = (id, v) => { e.contas[id] = (e.contas[id] || 0) + v; };
  const fatura = (campo, v) => {
    const id = idFatura(l.cartaoId, l.faturaMes);
    e.faturas[id] = { cartaoId: l.cartaoId, mes: l.faturaMes, total: 0, pago: 0 };
    e.faturas[id][campo] = v;
  };
  switch (l.tipo) {
    case 'receita': conta(l.contaId, l.valor); break;
    case 'despesa': if (l.cartaoId) fatura('total', l.valor); else conta(l.contaId, -l.valor); break;
    case 'estorno': fatura('total', -l.valor); break;
    case 'transferencia': conta(l.contaId, -l.valor); conta(l.contaDestinoId, l.valor); break;
    case 'pagamento': conta(l.contaId, -l.valor); fatura('pago', l.valor); break;
    case 'ajuste': conta(l.contaId, l.valor); break;
    default: throw new Error(`Tipo desconhecido: ${l.tipo}`);
  }
  return e;
}

/** Soma dos efeitos de `novos` menos os efeitos de `antigos`, sem itens zerados. */
export function diferenca(antigos, novos) {
  const r = { contas: {}, faturas: {} };
  const aplicar = (lista, sinal) => {
    for (const l of lista) {
      const e = efeitos(l);
      for (const [id, v] of Object.entries(e.contas)) r.contas[id] = (r.contas[id] || 0) + sinal * v;
      for (const [id, f] of Object.entries(e.faturas)) {
        const a = (r.faturas[id] ||= { cartaoId: f.cartaoId, mes: f.mes, total: 0, pago: 0 });
        a.total += sinal * f.total;
        a.pago += sinal * f.pago;
      }
    }
  };
  aplicar(antigos, -1);
  aplicar(novos, 1);
  for (const [id, v] of Object.entries(r.contas)) if (!v) delete r.contas[id];
  for (const [id, f] of Object.entries(r.faturas)) if (!f.total && !f.pago) delete r.faturas[id];
  return r;
}

/** Quanto o lançamento conta como receita e como despesa nos resumos. */
export function contagem(l) {
  if (l.tipo === 'receita') return { receita: l.valor, despesa: 0 };
  // A parte de outras pessoas sai do saldo ou entra na fatura, mas não é gasto nosso.
  if (l.tipo === 'despesa') return { receita: 0, despesa: l.valor - somaPartes(l) };
  if (l.tipo === 'estorno') return { receita: 0, despesa: -l.valor };
  return { receita: 0, despesa: 0 };
}

/** Conta usada pela Casa e pela Loja ao mesmo tempo. */
export const compartilhada = (conta) => conta.espaco === 'ambos';

/** O espaço da conta só decide em quais saldos ela aparece, nunca o espaço de um lançamento. */
export const contaNoEspaco = (conta, espaco) => espaco === 'tudo' || compartilhada(conta) || conta.espaco === espaco;

/**
 * Espaços em que um ajuste ou uma transferência aparece. Não são receita nem
 * despesa, então seguem as contas; com conta compartilhada, aparecem nos dois.
 */
export function espacosDasContas(de, para = de) {
  const outro = (e) => (e === 'casa' ? 'loja' : 'casa');
  if (compartilhada(de)) return { espaco: compartilhada(para) ? 'casa' : outro(para.espaco), espacoDestino: compartilhada(para) ? 'loja' : para.espaco };
  if (compartilhada(para)) return { espaco: de.espaco, espacoDestino: outro(de.espaco) };
  return { espaco: de.espaco, espacoDestino: para.espaco };
}

export const noEspaco = (item, espaco) =>
  espaco === 'tudo' || item.espaco === espaco || item.espacoDestino === espaco;

export function totais(lista, espaco = 'tudo') {
  const t = { receita: 0, despesa: 0 };
  for (const l of lista) {
    if (!noEspaco(l, espaco)) continue;
    const c = contagem(l);
    t.receita += c.receita;
    t.despesa += c.despesa;
  }
  return t;
}

/** Despesas por categoria, da maior para a menor. */
export function porCategoria(lista, espaco = 'tudo') {
  const mapa = new Map();
  for (const l of lista) {
    if (!noEspaco(l, espaco)) continue;
    const { despesa } = contagem(l);
    if (despesa) mapa.set(l.categoriaId || '', (mapa.get(l.categoriaId || '') || 0) + despesa);
  }
  return [...mapa].map(([categoriaId, valor]) => ({ categoriaId, valor }))
    .filter((x) => x.valor > 0)
    .sort((a, b) => b.valor - a.valor);
}

/** Saldos e faturas refeitos do zero a partir de todos os lançamentos. */
export function recalcular(contas, lancamentos) {
  const saldos = Object.fromEntries(contas.map((c) => [c.id, c.saldoInicial || 0]));
  const d = diferenca([], lancamentos);
  for (const [id, v] of Object.entries(d.contas)) if (id in saldos) saldos[id] += v;
  return { saldos, faturas: d.faturas };
}
