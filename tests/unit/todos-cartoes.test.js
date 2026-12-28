import test from 'node:test';
import assert from 'node:assert/strict';
import { faturasDoMes, mesDaProximaFatura } from '../../js/dominio/resumo.js';
import { montarParcelas } from '../../js/dominio/faturas.js';
import { diferenca } from '../../js/dominio/lancamentos.js';

const a = { id: 'a', nome: 'A', espaco: 'casa', fechamento: 5, vencimento: 15 };
const b = { id: 'b', nome: 'B', espaco: 'loja', fechamento: 25, vencimento: 3 };
const f = (cartaoId, mes, total, pago = 0) => ({ cartaoId, mes, total, pago });
const fixo = (x) => ({ id: 'f', nome: 'F', tipo: 'despesa', contaId: null, cartaoId: 'a', cartaoDesde: '2027-01', inicio: '2027-01', fim: null, valores: [{ desde: '2027-01', valor: 40 }], meses: {}, dia: 20, ...x });
const base = { cartoes: [a, b], faturas: [], fixos: [], hoje: '2027-01-08' };

test('soma os cartões do mês, com pagamento parcial e situação de cada um', () => {
  const r = faturasDoMes({ ...base, mes: '2027-01', faturas: [f('a', '2027-01', 1000, 300), f('b', '2027-01', 500, 500), f('a', '2027-02', 77), f('outro', '2027-01', 999)] });
  assert.deepEqual([r.total, r.pago, r.falta, r.aPagar], [1500, 800, 700, 700]);
  assert.deepEqual(r.linhas.map((l) => [l.cartao.id, l.vence, l.situacao, l.total, l.falta]), [['b', '2027-01-03', 'paga', 500, 0], ['a', '2027-01-15', 'fechada', 1000, 700]]);
});

test('atrasada de mês anterior continua no total a pagar, sem mudar o total do mês', () => {
  const faturas = [f('b', '2027-01', 500, 100), f('a', '2026-12', 200, 200), f('a', '2027-02', 90)];
  for (const mes of ['2027-02', '2027-05']) {
    const r = faturasDoMes({ ...base, faturas, mes });
    assert.deepEqual([r.atrasado, r.atrasadas.length, r.aPagar - r.falta, r.total], [400, 1, 400, mes === '2027-02' ? 90 : 0]);
  }
  // No próprio mês ela é uma das linhas e não entra duas vezes.
  const r = faturasDoMes({ ...base, faturas, mes: '2027-01' });
  assert.deepEqual([r.atrasado, r.falta, r.aPagar, r.linhas[0].situacao], [0, 400, 400, 'atrasada']);
});

test('crédito de um cartão não abate a fatura do outro', () => {
  const r = faturasDoMes({ ...base, mes: '2027-02', faturas: [f('a', '2027-02', -50), f('b', '2027-02', 300)] });
  assert.deepEqual([r.total, r.falta, r.credito, r.aPagar], [250, 300, 50, 300]);
  assert.equal(r.total - r.pago + r.credito, r.falta);
});

test('fixo previsto fica separado e some do previsto quando é lançado', () => {
  // Dia 20 de janeiro é depois do fechamento (5), então vence em fevereiro.
  const antes = faturasDoMes({ ...base, mes: '2027-02', faturas: [f('a', '2027-02', 100)], fixos: [fixo()] });
  assert.deepEqual([antes.previsto, antes.total, antes.aPagar], [40, 100, 100]);
  const depois = faturasDoMes({ ...base, mes: '2027-02', faturas: [f('a', '2027-02', 140)], fixos: [fixo({ meses: { '2027-01': { lancId: 'x', valor: 40 } } })] });
  assert.deepEqual([depois.previsto, depois.total], [0, 140]);
});

test('parcelas e estorno chegam aos meses certos pelos totais que já existem', () => {
  const itens = montarParcelas({ valor: 1000, parcelas: 3, data: '2027-01-08', faturaInicial: '2027-02' })
    .map((p) => ({ tipo: 'despesa', valor: p.valor, cartaoId: 'a', faturaMes: p.faturaMes, faturaId: `a_${p.faturaMes}` }));
  itens.push({ tipo: 'estorno', valor: 34, cartaoId: 'a', faturaMes: '2027-02', faturaId: 'a_2027-02' });
  const totais = diferenca([], itens).faturas;
  const faturas = Object.values(totais).map((x) => f('a', x.mes, x.total, x.pago || 0));
  assert.deepEqual(['2027-02', '2027-03', '2027-04', '2027-05'].map((mes) => faturasDoMes({ ...base, faturas, mes }).total), [300, 333, 333, 0]);
});

test('mês da próxima fatura: pula as pagas e vencidas e passa pela virada do ano', () => {
  const mes = (x) => mesDaProximaFatura({ ...base, ...x });
  assert.equal(mes({ faturas: [f('a', '2027-01', 10), f('b', '2027-02', 10)] }), '2027-01');
  assert.equal(mes({ faturas: [f('a', '2027-01', 10, 10), f('b', '2027-02', 10)] }), '2027-02');
  // A de B venceu dia 3; a próxima é a de fevereiro, mesmo com a de janeiro em atraso.
  assert.equal(mes({ faturas: [f('b', '2027-01', 10), f('b', '2027-02', 10)] }), '2027-02');
  assert.equal(mes({ hoje: '2026-12-28', faturas: [f('b', '2027-01', 10)] }), '2027-01');
  assert.equal(mes({ hoje: '2027-01-15', faturas: [f('a', '2027-01', 10)] }), '2027-01');
  assert.equal(mes({ faturas: [f('a', '2028-03', 10)] }), '2028-03');
  assert.equal(mes({ fixos: [fixo()] }), '2027-02');
  assert.equal(mes({}), '2027-01');
  assert.equal(mes({ cartoes: [] }), '2027-01');
});
