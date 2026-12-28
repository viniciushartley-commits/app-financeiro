// Contas da tela inicial: o que vence logo e quanto deve sobrar no fim do mês.
import { mesDe, somarDias, somarMeses, dataNoMes } from './datas.js';
import { periodoFatura, restanteFatura, situacaoFatura, idFatura } from './faturas.js';
import { emAberto, previstosNaFatura } from './fixos.js';
import { compartilhada, contaNoEspaco } from './lancamentos.js';

const doEspaco = (x, espaco) => espaco === 'tudo' || x.espaco === espaco;

/** Fixos e faturas atrasados ou que vencem até `dias` dias. */
export function aVencer({ fixos, cartoes, faturas, hoje, espaco = 'tudo', dias = 7 }) {
  const limite = somarDias(hoje, dias);
  const lista = [];
  for (const f of fixos) {
    if (!doEspaco(f, espaco)) continue;
    for (const o of emAberto(f, mesDe(limite), hoje)) {
      if (!o.cartao && o.data <= limite) {
        lista.push({ tipo: f.tipo, fixo: f, mes: o.mes, nome: f.nome, data: o.data, valor: o.valor, atrasado: o.data < hoje });
      }
    }
  }
  const cartaoPorId = new Map(cartoes.map((c) => [c.id, c]));
  for (const f of faturas) {
    const c = cartaoPorId.get(f.cartaoId);
    if (!c || !doEspaco(c, espaco)) continue;
    const s = situacaoFatura(c, f.mes, f, hoje);
    const { vence } = periodoFatura(c, f.mes);
    if ((s === 'fechada' || s === 'atrasada') && vence <= limite) {
      lista.push({ tipo: 'fatura', cartao: c, mes: f.mes, nome: `Fatura ${c.nome}`, data: vence, valor: restanteFatura(f), atrasado: vence < hoje });
    }
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome));
}

/**
 * Previsão de sobra no fim do mês: saldo de hoje, mais o que falta receber,
 * menos os fixos em conta que faltam pagar e as faturas que vencem até o fim do
 * mês (com os fixos que ainda vão entrar nelas). Atrasados de antes entram.
 * `compartilhado` é a parte do saldo que também pertence ao outro espaço; em
 * "tudo" cada conta entra uma vez só e essa parte é zero.
 */
export function previsao({ contas, fixos, cartoes, faturas, hoje, espaco = 'tudo' }) {
  const mes = mesDe(hoje);
  const fimDoMes = dataNoMes(mes, 31);
  const r = { saldo: 0, compartilhado: 0, aReceber: 0, fixosAPagar: 0, faturas: 0 };
  for (const c of contas) {
    if (c.arquivada || !contaNoEspaco(c, espaco)) continue;
    r.saldo += c.saldo;
    if (espaco !== 'tudo' && compartilhada(c)) r.compartilhado += c.saldo;
  }
  for (const f of fixos) {
    if (!doEspaco(f, espaco)) continue;
    for (const o of emAberto(f, mes, hoje)) {
      if (o.cartao) continue;
      if (f.tipo === 'receita') r.aReceber += o.valor; else r.fixosAPagar += o.valor;
    }
  }
  const porId = new Map(faturas.map((f) => [idFatura(f.cartaoId, f.mes), f]));
  for (const c of cartoes) {
    if (!doEspaco(c, espaco)) continue;
    const meses = new Set([mes, ...faturas.filter((f) => f.cartaoId === c.id && f.mes < mes).map((f) => f.mes)]);
    for (const m of meses) {
      if (periodoFatura(c, m).vence > fimDoMes) continue;
      const previsto = previstosNaFatura(fixos, c, m, hoje).reduce((s, o) => s + o.valor, 0);
      r.faturas += Math.max(0, restanteFatura(porId.get(idFatura(c.id, m))) + previsto);
    }
  }
  r.sobra = r.saldo + r.aReceber - r.fixosAPagar - r.faturas;
  return r;
}

/** Faturas para mostrar no início: vencidas/fechadas sem pagar e a que está aberta. */
export function faturasAtuais(cartao, faturas, hoje, mesAberta) {
  const meses = faturas
    .filter((f) => f.cartaoId === cartao.id && f.mes < mesAberta && restanteFatura(f) > 0)
    .map((f) => f.mes).sort();
  return [...meses, mesAberta];
}

export const ultimosMeses = (mes, n) => Array.from({ length: n }, (_, i) => somarMeses(mes, i - n + 1));
