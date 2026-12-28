import test from 'node:test';
import assert from 'node:assert/strict';
import { formatar, decimal, dividir, lerDigitos } from '../../js/dominio/dinheiro.js';
import * as d from '../../js/dominio/datas.js';

const limpo = (s) => s.replace(/\u00a0/g, ' ');

test('formata em reais no padrão brasileiro', () => {
  assert.equal(limpo(formatar(123456)), 'R$ 1.234,56');
  assert.equal(limpo(formatar(-5)), '-R$ 0,05');
  assert.equal(limpo(formatar(-0)), 'R$ 0,00');
  assert.equal(decimal(-105), '-1,05');
  assert.equal(decimal(7), '0,07');
  assert.equal(lerDigitos('R$ 1.234,56'), 123456);
  assert.equal(lerDigitos(''), 0);
});

test('divisão em parcelas soma exatamente o total', () => {
  assert.deepEqual(dividir(10000, 3), [3334, 3333, 3333]);
  assert.deepEqual(dividir(2, 3), [1, 1, 0]);
  for (let total = 0; total < 3000; total += 7) {
    for (const n of [1, 2, 3, 6, 7, 10, 12, 24, 99]) {
      const p = dividir(total, n);
      assert.equal(p.length, n);
      assert.equal(p.reduce((a, b) => a + b, 0), total);
      assert.ok(Math.max(...p) - Math.min(...p) <= 1);
    }
  }
  assert.throws(() => dividir(10.5, 2));
  assert.throws(() => dividir(100, 0));
});

test('hoje usa o fuso de São Paulo, não UTC', () => {
  assert.equal(d.hoje(new Date('2027-01-01T02:30:00Z')), '2026-12-31');
  assert.equal(d.hoje(new Date('2027-01-01T03:00:00Z')), '2027-01-01');
});

test('meses curtos e ano bissexto', () => {
  assert.equal(d.diasNoMes('2027-02'), 28);
  assert.equal(d.diasNoMes('2028-02'), 29);
  assert.equal(d.diasNoMes('2100-02'), 28);
  assert.equal(d.dataNoMes('2027-02', 31), '2027-02-28');
  assert.equal(d.dataNoMes('2028-02', 30), '2028-02-29');
  assert.equal(d.dataNoMes('2027-04', 31), '2027-04-30');
  assert.equal(d.somarMesesNaData('2027-01-31', 1), '2027-02-28');
  assert.equal(d.somarMesesNaData('2027-01-31', 2), '2027-03-31');
});

test('virada de ano', () => {
  assert.equal(d.somarMeses('2026-12', 1), '2027-01');
  assert.equal(d.somarMeses('2027-01', -1), '2026-12');
  assert.equal(d.somarMeses('2027-01', -13), '2025-12');
  assert.equal(d.diferencaMeses('2026-11', '2027-02'), 3);
  assert.equal(d.somarDias('2026-12-28', 7), '2027-01-04');
  assert.equal(d.diferencaDias('2026-12-31', '2027-01-01'), 1);
});

test('valida e escreve datas', () => {
  assert.ok(d.dataValida('2028-02-29'));
  assert.ok(!d.dataValida('2027-02-29'));
  assert.ok(!d.dataValida('2027-13-01'));
  assert.ok(!d.dataValida('x'));
  assert.equal(d.nomeMes('2027-03'), 'março de 2027');
  assert.equal(d.mesCurto('2027-01'), 'jan/27');
  assert.equal(d.dataFalada('2026-12-27', '2026-12-28'), 'Ontem');
  assert.equal(d.dataFalada('2026-12-25', '2026-12-28'), 'Sexta, 25/12');
});
