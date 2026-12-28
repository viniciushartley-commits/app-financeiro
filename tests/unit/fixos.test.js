import test from 'node:test';
import assert from 'node:assert/strict';
import * as fx from '../../js/dominio/fixos.js';
import { aVencer, previsao, faturasAtuais } from '../../js/dominio/resumo.js';

const fixo = (x = {}) => ({
  id: 'f1', nome: 'Aluguel', tipo: 'despesa', espaco: 'casa', contaId: 'a', dia: 31,
  inicio: '2026-12', fim: null, valores: [{ desde: '2026-12', valor: 1000 }], meses: {}, ...x,
});

test('dia 31 cai no último dia dos meses curtos', () => {
  assert.equal(fx.dataEm(fixo(), '2027-02'), '2027-02-28');
  assert.equal(fx.dataEm(fixo(), '2028-02'), '2028-02-29');
  assert.equal(fx.dataEm(fixo(), '2027-03'), '2027-03-31');
});

test('fixo com número de parcelas termina no mês certo, passando pelo ano novo', () => {
  const f = fixo({ parcelas: 3, fim: fx.fimPorParcelas('2026-12', 3) });
  assert.equal(f.fim, '2027-02');
  assert.deepEqual(['2026-11', '2026-12', '2027-02', '2027-03'].map((m) => fx.ocorreEm(f, m)), [false, true, true, false]);
  assert.equal(fx.parcelaEm(f, '2027-01'), 2);
  assert.equal(fx.emAberto(f, '2027-12', '2027-01-15').length, 3);
});

test('encerrar mantém o histórico já pago', () => {
  const f = fixo({ fim: '2027-01', meses: { '2026-12': { lancId: 'x' }, '2027-02': { lancId: 'y' } } });
  assert.ok(fx.ocorreEm(f, '2026-12'));
  assert.ok(fx.ocorreEm(f, '2027-02'));
  assert.ok(!fx.ocorreEm(f, '2027-03'));
});

test('valor só do mês e valor daqui em diante', () => {
  const f = fixo({ meses: { '2027-01': { valor: 1500 } } });
  assert.deepEqual(['2026-12', '2027-01', '2027-02'].map((m) => fx.valorEm(f, m)), [1000, 1500, 1000]);
  f.valores = fx.mudarValorDesde(f.valores, '2027-03', 2000);
  assert.deepEqual(['2027-02', '2027-03', '2028-01'].map((m) => fx.valorEm(f, m)), [1000, 2000, 2000]);
  f.valores = fx.mudarValorDesde(f.valores, '2027-02', 1800);
  assert.deepEqual(['2027-01', '2027-02', '2027-05'].map((m) => fx.valorEm(f, m)), [1500, 1800, 1800]);
});

test('situação: pendente, atrasado, pago e dispensado', () => {
  const f = fixo({ dia: 10, meses: { '2026-12': { lancId: 'x' }, '2027-02': { pulado: true } } });
  assert.equal(fx.situacaoFixo(f, '2026-12', '2027-01-10'), 'pago');
  assert.equal(fx.situacaoFixo(f, '2027-01', '2027-01-10'), 'pendente');
  assert.equal(fx.situacaoFixo(f, '2027-01', '2027-01-11'), 'atrasado');
  assert.equal(fx.situacaoFixo(f, '2027-02', '2027-03-11'), 'pulado');
});

test('fixo no cartão entra na fatura na data e antes aparece como previsão', () => {
  const cartao = { id: 'k', fechamento: 10, vencimento: 20 };
  const f = fixo({ contaId: null, cartaoId: 'k', cartaoDesde: '2026-12', dia: 15 });
  assert.equal(fx.aLancarNoCartao([f], '2026-12-14').length, 0);
  assert.equal(fx.aLancarNoCartao([f], '2026-12-15').length, 1);
  assert.equal(fx.aLancarNoCartao([f], '2027-02-15').length, 3);
  const p = fx.previstosNaFatura([f], cartao, '2027-01', '2026-12-14');
  assert.deepEqual(p.map((x) => x.data), ['2026-12-15']);
  f.meses['2026-12'] = { lancId: 'x' };
  assert.equal(fx.previstosNaFatura([f], cartao, '2027-01', '2026-12-16').length, 0);
});

test('fixo que passou para o cartão não lança meses antigos', () => {
  const f = fixo({ contaId: null, cartaoId: 'k', cartaoDesde: '2027-02', dia: 5 });
  assert.deepEqual(fx.aLancarNoCartao([f], '2027-02-10').map((o) => o.mes), ['2027-02']);
  assert.equal(fx.situacaoFixo(f, '2027-01', '2027-02-10'), 'atrasado');
});

test('simulador: cortes por mês e por ano, respeitando o fim, sem alterar os dados', () => {
  const fixos = [
    fixo({ id: 's', tipo: 'receita', valores: [{ desde: '2026-12', valor: 10000 }] }),
    fixo({ id: 'v', valores: [{ desde: '2026-12', valor: 500 }] }),
    fixo({ id: 'w', fim: '2027-02', valores: [{ desde: '2026-12', valor: 300 }] }),
  ];
  const antes = JSON.stringify(fixos);
  const r = fx.simular(fixos, '2027-01', new Set(['v', 'w']));
  assert.deepEqual([r.mesAtual, r.mesComCortes, r.economiaMes, r.economiaAno], [9200, 10000, 800, 500 * 12 + 300 * 2]);
  assert.equal(JSON.stringify(fixos), antes);
});

test('a vencer em 7 dias passa do mês e separa atrasados', () => {
  const cartao = { id: 'k', nome: 'K', espaco: 'casa', fechamento: 20, vencimento: 30 };
  const lista = aVencer({
    hoje: '2026-12-28', cartoes: [cartao],
    fixos: [fixo({ id: 'a', nome: 'A', dia: 3 }), fixo({ id: 'b', nome: 'B', dia: 5 }), fixo({ id: 'c', nome: 'C', espaco: 'loja', dia: 29 })],
    faturas: [{ cartaoId: 'k', mes: '2026-12', total: 700, pago: 200 }], espaco: 'casa',
  });
  assert.deepEqual(lista.map((x) => [x.nome, x.data, x.atrasado, x.valor]), [
    ['A', '2026-12-03', true, 1000], ['B', '2026-12-05', true, 1000],
    ['Fatura K', '2026-12-30', false, 500], ['A', '2027-01-03', false, 1000],
  ]);
});

test('previsão do fim do mês não conta fatura e compra em dobro', () => {
  const cartao = { id: 'k', nome: 'K', espaco: 'casa', fechamento: 10, vencimento: 20 };
  const r = previsao({
    hoje: '2027-01-15', cartoes: [cartao], contas: [{ id: 'a', espaco: 'casa', saldo: 5000 }, { id: 'z', espaco: 'casa', saldo: 9, arquivada: true }],
    fixos: [
      fixo({ inicio: '2027-01', dia: 25, valores: [{ desde: '2027-01', valor: 1000 }] }),
      fixo({ id: 'r', tipo: 'receita', inicio: '2027-01', dia: 30, valores: [{ desde: '2027-01', valor: 3000 }] }),
      fixo({ id: 'c', contaId: null, cartaoId: 'k', inicio: '2027-01', dia: 20, valores: [{ desde: '2027-01', valor: 50 }] }),
    ],
    faturas: [{ cartaoId: 'k', mes: '2027-01', total: 800, pago: 300 }, { cartaoId: 'k', mes: '2027-02', total: 9999, pago: 0 }],
  });
  assert.deepEqual(r, { saldo: 5000, compartilhado: 0, aReceber: 3000, fixosAPagar: 1000, faturas: 500, sobra: 6500 });
});

test('previsão com conta compartilhada avisa por espaço e não conta duas vezes em tudo', () => {
  const dados = {
    hoje: '2027-01-15', cartoes: [], faturas: [],
    contas: [{ id: 'a', espaco: 'ambos', saldo: 5000 }, { id: 'b', espaco: 'casa', saldo: 100 }, { id: 'c', espaco: 'loja', saldo: 7 }],
    fixos: [
      fixo({ inicio: '2027-01', dia: 25, valores: [{ desde: '2027-01', valor: 1000 }] }),
      fixo({ id: 'l', espaco: 'loja', inicio: '2027-01', dia: 25, valores: [{ desde: '2027-01', valor: 300 }] }),
    ],
  };
  const ver = (espaco) => { const r = previsao({ ...dados, espaco }); return [r.saldo, r.compartilhado, r.fixosAPagar, r.sobra]; };
  assert.deepEqual(ver('casa'), [5100, 5000, 1000, 4100]);
  assert.deepEqual(ver('loja'), [5007, 5000, 300, 4707]);
  assert.deepEqual(ver('tudo'), [5107, 0, 1300, 3807]);
});

test('faturas do início: vencidas sem pagar e a aberta', () => {
  const f = [{ cartaoId: 'k', mes: '2026-11', total: 5, pago: 5 }, { cartaoId: 'k', mes: '2026-12', total: 5, pago: 0 }];
  assert.deepEqual(faturasAtuais({ id: 'k' }, f, '2027-01-01', '2027-01'), ['2026-12', '2027-01']);
});
