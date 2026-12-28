import test from 'node:test';
import assert from 'node:assert/strict';
import { faturaDaCompra, periodoFatura, situacaoFatura, montarParcelas, limiteDisponivel } from '../../js/dominio/faturas.js';

const vencDepois = { id: 'c1', fechamento: 10, vencimento: 20, limite: 100000 };
const vencMesSeguinte = { id: 'c2', fechamento: 25, vencimento: 5, limite: 100000 };

test('compra no dia do fechamento ou depois vai para a fatura seguinte', () => {
  assert.equal(faturaDaCompra(vencDepois, '2027-03-09'), '2027-03');
  assert.equal(faturaDaCompra(vencDepois, '2027-03-10'), '2027-04');
  assert.equal(faturaDaCompra(vencDepois, '2027-03-11'), '2027-04');
  assert.equal(faturaDaCompra(vencMesSeguinte, '2027-03-24'), '2027-04');
  assert.equal(faturaDaCompra(vencMesSeguinte, '2027-03-25'), '2027-05');
});

test('virada de ano na fatura', () => {
  assert.equal(faturaDaCompra(vencDepois, '2026-12-10'), '2027-01');
  assert.equal(faturaDaCompra(vencMesSeguinte, '2026-12-24'), '2027-01');
  assert.equal(faturaDaCompra(vencMesSeguinte, '2026-12-31'), '2027-02');
  assert.deepEqual(periodoFatura(vencMesSeguinte, '2027-01'), { abre: '2026-11-25', fecha: '2026-12-25', vence: '2027-01-05' });
});

test('fechamento 31 em mês curto fecha no último dia', () => {
  const c = { fechamento: 31, vencimento: 10 };
  assert.equal(faturaDaCompra(c, '2027-02-27'), '2027-03');
  assert.equal(faturaDaCompra(c, '2027-02-28'), '2027-04');
  assert.equal(faturaDaCompra(c, '2028-02-28'), '2028-03');
  assert.equal(faturaDaCompra(c, '2027-04-30'), '2027-06');
  assert.equal(periodoFatura(c, '2027-03').fecha, '2027-02-28');
});

test('toda compra cai no período da fatura escolhida', () => {
  for (const fechamento of [1, 5, 15, 28, 29, 30, 31]) {
    for (const vencimento of [1, 10, 15, 30, 31]) {
      const c = { fechamento, vencimento };
      for (const mes of ['2026-12', '2027-01', '2027-02', '2027-03', '2028-02']) {
        for (let dia = 1; dia <= 28; dia++) {
          const data = `${mes}-${String(dia).padStart(2, '0')}`;
          const p = periodoFatura(c, faturaDaCompra(c, data));
          assert.ok(data >= p.abre && data < p.fecha && p.fecha <= p.vence, `${data} ${JSON.stringify({ c, p })}`);
        }
      }
    }
  }
});

test('situação da fatura', () => {
  const s = (hoje, f) => situacaoFatura(vencDepois, '2027-03', f, hoje);
  assert.equal(s('2027-02-09', { total: 100, pago: 0 }), 'futura');
  assert.equal(s('2027-02-10', { total: 100, pago: 0 }), 'aberta');
  assert.equal(s('2027-03-10', { total: 100, pago: 0 }), 'fechada');
  assert.equal(s('2027-03-20', { total: 100, pago: 40 }), 'fechada');
  assert.equal(s('2027-03-21', { total: 100, pago: 40 }), 'atrasada');
  assert.equal(s('2027-03-21', { total: 100, pago: 100 }), 'paga');
});

test('compra parcelada cai nas próximas faturas e soma o total', () => {
  const p = montarParcelas({ valor: 10000, parcelas: 3, data: '2026-11-30', faturaInicial: '2026-12' });
  assert.deepEqual(p.map((x) => x.faturaMes), ['2026-12', '2027-01', '2027-02']);
  assert.deepEqual(p.map((x) => x.data), ['2026-11-30', '2026-12-30', '2027-01-30']);
  assert.deepEqual(p.map((x) => x.valor), [3334, 3333, 3333]);
});

test('compra em andamento lança só da parcela atual em diante', () => {
  const p = montarParcelas({ valor: 10001, parcelas: 10, atual: 4, data: '2027-01-31', faturaInicial: '2027-02' });
  assert.equal(p.length, 7);
  assert.deepEqual([p[0].parcela, p[6].parcela, p[0].faturaMes, p[6].faturaMes], [4, 10, '2027-02', '2027-08']);
  assert.equal(p[1].data, '2027-02-28');
  assert.equal(p[2].data, '2027-03-31');
  const q = montarParcelas({ valor: 1500, modo: 'parcela', parcelas: 10, atual: 9, data: '2027-01-02', faturaInicial: '2027-02' });
  assert.deepEqual(q.map((x) => x.valor), [1500, 1500]);
  assert.throws(() => montarParcelas({ valor: 1, parcelas: 3, atual: 4, data: '2027-01-02', faturaInicial: '2027-02' }));
});

test('limite disponível desconta parcelas futuras e devolve o que foi pago', () => {
  const f = [
    { cartaoId: 'c1', mes: '2027-01', total: 30000, pago: 30000 },
    { cartaoId: 'c1', mes: '2027-02', total: 20000, pago: 5000 },
    { cartaoId: 'c1', mes: '2027-03', total: 10000 },
    { cartaoId: 'c2', mes: '2027-03', total: 99999 },
  ];
  assert.equal(limiteDisponivel(vencDepois, f), 75000);
});

test('cartão sem limite não tem limite disponível', () => {
  const f = [{ cartaoId: 'c1', mes: '2027-01', total: 5000, pago: 0 }];
  for (const limite of [null, undefined, 0]) assert.equal(limiteDisponivel({ id: 'c1', limite }, f), null);
});
