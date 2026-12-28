import test from 'node:test';
import assert from 'node:assert/strict';
import { chaveNome, dividas, partesDoFixo, partesNasParcelas, somaPartes } from '../../js/dominio/partes.js';
import { efeitos, porCategoria, totais } from '../../js/dominio/lancamentos.js';
import { totalFixos } from '../../js/dominio/fixos.js';
import { dividir } from '../../js/dominio/dinheiro.js';

const compra = { tipo: 'despesa', valor: 10000, cartaoId: 'k', faturaMes: '2027-01', espaco: 'casa', categoriaId: 'lazer', partes: [{ nome: 'Bia', valor: 4000 }] };

test('a fatura fica com o valor cheio e o gasto só com a nossa parte', () => {
  assert.equal(efeitos(compra).faturas['k_2027-01'].total, 10000);
  assert.equal(totais([compra]).despesa, 6000);
  assert.deepEqual(porCategoria([compra]), [{ categoriaId: 'lazer', valor: 6000 }]);
});

test('o dinheiro devolvido entra na conta e não é receita', () => {
  const r = { tipo: 'ajuste', valor: 4000, contaId: 'c', espaco: 'casa', recebidoDe: 'Bia' };
  assert.deepEqual(efeitos(r).contas, { c: 4000 });
  assert.deepEqual(totais([r]), { receita: 0, despesa: 0 });
});

test('nas parcelas, cada um paga exatamente a sua parte e nenhuma parcela estoura', () => {
  for (const total of [10000, 9999, 101, 38990]) for (const n of [2, 3, 7, 12]) for (const partes of [[1 / 2], [1 / 2, 1 / 2], [1 / 5, 1 / 5, 1 / 5], [1 / 3, 2 / 3]]) {
    const valores = dividir(total, n);
    const ps = partes.map((x, i) => ({ nome: `p${i}`, valor: Math.floor(total * x) }));
    const r = partesNasParcelas(ps, valores);
    ps.forEach((p) => assert.equal(r.flat().filter((x) => x.nome === p.nome).reduce((s, x) => s + x.valor, 0), p.valor));
    r.forEach((x, i) => assert.ok(somaPartes({ partes: x }) <= valores[i]));
  }
});

test('fixo dividido em cinco, com três partes de outros, acompanha a mudança de preço', () => {
  const f = { tipo: 'despesa', inicio: '2026-12', valores: [{ desde: '2026-12', valor: 5000 }, { desde: '2027-02', valor: 6000 }], meses: {}, partesBase: 5000, partes: ['A', 'B', 'C'].map((nome) => ({ nome, valor: 1000 })) };
  assert.equal(totalFixos([f], '2027-01').despesa, 2000);
  assert.deepEqual(partesDoFixo(f, 6000).map((p) => p.valor), [1200, 1200, 1200]);
  assert.equal(totalFixos([f], '2027-02').despesa, 2400);
  assert.deepEqual(partesDoFixo({ valores: [] }, 100), []);
});

test('o que a pessoa pagou abate primeiro o mais antigo, e o nome não depende de acento', () => {
  const l = (mes, valor, nome) => ({ tipo: 'despesa', valor: valor * 2, mes, data: `${mes}-05`, partes: [{ nome, valor }] });
  const lista = [l('2027-03', 3000, 'joao'), l('2027-01', 1000, 'João'), l('2027-02', 2000, 'JOÃO '), { tipo: 'ajuste', recebidoDe: 'João', valor: 1500, data: '2027-02-10', mes: '2027-02' }];
  const [p, ...resto] = dividas(lista, (x) => x.mes === '2027-03');
  assert.equal(resto.length, 0);
  assert.deepEqual(p.itens.map((i) => i.falta), [0, 1500, 3000]);
  assert.deepEqual([p.agora, p.depois, p.credito], [1500, 3000, 0]);
  assert.equal(chaveNome('  José  da Silva '), 'jose da silva');
});
