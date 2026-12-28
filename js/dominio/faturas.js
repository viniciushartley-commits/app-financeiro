// Regras de cartão e fatura. O "mês da fatura" é sempre o mês do VENCIMENTO.
import { dataNoMes, mesDe, somarMeses, somarMesesNaData } from './datas.js';
import { dividir } from './dinheiro.js';

export const idFatura = (cartaoId, mes) => `${cartaoId}_${mes}`;

// Se o vencimento não vem depois do fechamento no mesmo mês, ele cai no mês seguinte.
const saltoVencimento = (cartao) => (cartao.vencimento > cartao.fechamento ? 0 : 1);

/** Datas da fatura que vence no mês informado. */
export function periodoFatura(cartao, mes) {
  const mesFechamento = somarMeses(mes, -saltoVencimento(cartao));
  return {
    abre: dataNoMes(somarMeses(mesFechamento, -1), cartao.fechamento),
    fecha: dataNoMes(mesFechamento, cartao.fechamento),
    vence: dataNoMes(mes, cartao.vencimento),
  };
}

/** Compra no dia do fechamento ou depois vai para a fatura seguinte. */
export function faturaDaCompra(cartao, data) {
  const mes = mesDe(data);
  const mesFechamento = data < dataNoMes(mes, cartao.fechamento) ? mes : somarMeses(mes, 1);
  return somarMeses(mesFechamento, saltoVencimento(cartao));
}

/** aberta | fechada | atrasada | paga | futura */
export function situacaoFatura(cartao, mes, fatura, hoje) {
  const p = periodoFatura(cartao, mes);
  const total = fatura?.total || 0;
  const pago = fatura?.pago || 0;
  if (hoje < p.abre) return 'futura';
  if (hoje < p.fecha) return 'aberta';
  if (pago >= total) return 'paga';
  return hoje > p.vence ? 'atrasada' : 'fechada';
}

export const restanteFatura = (f) => (f ? (f.total || 0) - (f.pago || 0) : 0);

/** Tudo o que ainda não foi pago no cartão, inclusive parcelas futuras. */
export const limiteUsado = (cartao, faturas) => faturas
  .filter((f) => f.cartaoId === cartao.id)
  .reduce((s, f) => s + restanteFatura(f), 0);

/** Limite livre, ou null quando o cartão foi cadastrado sem limite. */
export const limiteDisponivel = (cartao, faturas) => (cartao.limite ? cartao.limite - limiteUsado(cartao, faturas) : null);

/**
 * Monta as parcelas de uma compra.
 * atual: primeira parcela a lançar (ex.: 4 em uma compra 4 de 10 já em andamento).
 * modo: 'total' divide o valor da compra; 'parcela' repete o valor de cada parcela.
 * faturaInicial: mês da fatura da primeira parcela lançada.
 */
export function montarParcelas({ valor, modo = 'total', parcelas = 1, atual = 1, data, faturaInicial }) {
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 99) throw new RangeError('Parcelas inválidas');
  if (!Number.isInteger(atual) || atual < 1 || atual > parcelas) throw new RangeError('Parcela atual inválida');
  const valores = modo === 'parcela' ? Array(parcelas).fill(valor) : dividir(valor, parcelas);
  const lista = [];
  for (let n = atual; n <= parcelas; n++) {
    lista.push({
      parcela: n,
      parcelas,
      valor: valores[n - 1],
      data: somarMesesNaData(data, n - atual),
      faturaMes: somarMeses(faturaInicial, n - atual),
    });
  }
  return lista;
}
