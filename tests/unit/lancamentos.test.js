import test from 'node:test';
import assert from 'node:assert/strict';
import { efeitos, diferenca, totais, porCategoria, recalcular } from '../../js/dominio/lancamentos.js';

const base = [
  { tipo: 'receita', valor: 500000, contaId: 'loja', espaco: 'loja', categoriaId: 'vendas' },
  { tipo: 'transferencia', valor: 200000, contaId: 'loja', contaDestinoId: 'casa', espaco: 'loja', espacoDestino: 'casa' },
  { tipo: 'despesa', valor: 5000, contaId: 'casa', espaco: 'casa', categoriaId: 'mercado' },
  { tipo: 'despesa', valor: 30000, cartaoId: 'k', faturaMes: '2027-01', espaco: 'casa', categoriaId: 'roupa' },
  { tipo: 'estorno', valor: 10000, cartaoId: 'k', faturaMes: '2027-01', espaco: 'casa', categoriaId: 'roupa' },
  { tipo: 'pagamento', valor: 20000, contaId: 'casa', cartaoId: 'k', faturaMes: '2027-01', espaco: 'casa' },
  { tipo: 'ajuste', valor: -100, contaId: 'casa', espaco: 'casa' },
];

test('transferência não é receita nem despesa e não muda o total', () => {
  const t = base[1];
  assert.deepEqual(totais([t]), { receita: 0, despesa: 0 });
  const e = efeitos(t);
  assert.deepEqual(e.contas, { loja: -200000, casa: 200000 });
  assert.equal(Object.values(e.contas).reduce((a, b) => a + b, 0), 0);
  assert.deepEqual(totais(base, 'casa').receita, 0);
});

test('pagamento de fatura não conta a despesa de novo', () => {
  const semPagamento = base.filter((l) => l.tipo !== 'pagamento');
  assert.deepEqual(totais(base), totais(semPagamento));
  assert.equal(totais(base, 'casa').despesa, 5000 + 30000 - 10000);
  assert.deepEqual(efeitos(base[5]).contas, { casa: -20000 });
  assert.equal(efeitos(base[5]).faturas['k_2027-01'].pago, 20000);
});

test('compra no cartão não mexe no saldo da conta', () => {
  assert.deepEqual(efeitos(base[3]).contas, {});
});

test('editar aplica só a diferença; excluir desfaz tudo', () => {
  const a = base[2];
  assert.deepEqual(diferenca([a], [{ ...a, valor: 7000 }]).contas, { casa: -2000 });
  assert.deepEqual(diferenca([a], [{ ...a, contaId: 'outra' }]).contas, { casa: 5000, outra: -5000 });
  assert.deepEqual(diferenca([a], [{ ...a, obs: 'x' }]), { contas: {}, faturas: {} });
  const d = diferenca([base[3]], [{ ...base[3], faturaMes: '2027-02' }]).faturas;
  assert.equal(d['k_2027-01'].total, -30000);
  assert.equal(d['k_2027-02'].total, 30000);
  const ida = diferenca([], base);
  const volta = diferenca(base, []);
  for (const id of Object.keys(ida.contas)) assert.equal(ida.contas[id] + volta.contas[id], 0);
});

test('recalcular refaz saldos e faturas', () => {
  const r = recalcular([{ id: 'loja', saldoInicial: 1000 }, { id: 'casa', saldoInicial: 0 }, { id: 'nova' }], base);
  assert.deepEqual(r.saldos, { loja: 301000, casa: 200000 - 5000 - 20000 - 100, nova: 0 });
  assert.deepEqual(r.faturas['k_2027-01'], { cartaoId: 'k', mes: '2027-01', total: 20000, pago: 20000 });
});

test('gastos por categoria abatem estornos', () => {
  assert.deepEqual(porCategoria(base, 'casa'), [{ categoriaId: 'roupa', valor: 20000 }, { categoriaId: 'mercado', valor: 5000 }]);
  assert.deepEqual(porCategoria(base, 'loja'), []);
});

test('transferência e ajuste aparecem nos espaços certos com conta compartilhada', async () => {
  const { espacosDasContas, noEspaco } = await import('../../js/dominio/lancamentos.js');
  const [casa, loja, ambos] = ['casa', 'loja', 'ambos'].map((espaco) => ({ espaco }));
  const onde = (de, para) => ['casa', 'loja'].filter((e) => noEspaco(espacosDasContas(de, para), e)).join();
  assert.equal(onde(casa, casa), 'casa');
  assert.equal(onde(loja, casa), 'casa,loja');
  for (const [de, para] of [[ambos, casa], [casa, ambos], [ambos, loja], [loja, ambos], [ambos, ambos], [ambos]]) assert.equal(onde(de, para), 'casa,loja');
});
