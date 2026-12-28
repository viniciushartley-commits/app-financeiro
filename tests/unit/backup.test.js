import test from 'node:test';
import assert from 'node:assert/strict';
import { conferirBackup, gerarCsv } from '../../js/dominio/backup.js';

const base = () => ({
  app: 'financeiro', versao: 1, colecoes: {
    usuarios: {}, categorias: {}, config: {}, faturas: {},
    contas: { a: { nome: 'A', tipo: 'corrente', cor: '#4fb095', espaco: 'casa', saldoInicial: 100, saldo: 999, arquivada: false } },
    cartoes: { k: { nome: 'K', cor: '#4fb095', espaco: 'casa', limite: 1000, fechamento: 5, vencimento: 10, arquivada: false } },
    fixos: { f: { nome: 'F', espaco: 'casa', tipo: 'despesa', dia: 5, inicio: '2027-01', fim: null, categoriaId: 'x', contaId: 'a', valores: [{ desde: '2027-01', valor: 1 }], meses: {} } },
    lancamentos: {
      l1: { tipo: 'receita', valor: 50, data: '2027-01-31', mes: '2027-01', espaco: 'casa', contaId: 'a' },
      l2: { tipo: 'despesa', valor: 70, data: '2027-01-31', mes: '2027-01', espaco: 'casa', cartaoId: 'k', faturaMes: '2027-02', faturaId: 'k_2027-02' },
    },
  },
});
const com = (fn) => { const b = base(); fn(b.colecoes); return () => conferirBackup(b); };

test('backup válido passa e os saldos são refeitos', () => {
  const c = conferirBackup(base());
  assert.equal(c.contas.a.saldo, 150);
  assert.deepEqual(c.faturas['k_2027-02'], { cartaoId: 'k', mes: '2027-02', total: 70, pago: 0 });
});

test('backup com problema é recusado antes de gravar', () => {
  assert.throws(() => conferirBackup({}), /não é um backup/);
  assert.throws(() => conferirBackup(null), /não é um backup/);
  assert.throws(com((c) => { delete c.fixos; }), /falta a parte/);
  assert.throws(com((c) => { c.lancamentos.l1.valor = 1.5; }), /valor/);
  assert.throws(com((c) => { c.lancamentos.l1.valor = -5; }), /valor inválido/);
  assert.throws(com((c) => { c.lancamentos.l1.data = '2027-02-30'; }), /data/);
  assert.throws(com((c) => { c.lancamentos.l1.contaId = 'z'; }), /conta que não está/);
  assert.throws(com((c) => { c.lancamentos.l1.contaId = 'constructor'; }), /conta que não está/);
  assert.throws(com((c) => { c.lancamentos.l2.faturaId = 'outra'; }), /fatura errada/);
  assert.throws(com((c) => { c.fixos.f.valores = []; }), /valores/);
  assert.throws(com((c) => { c.contas['a/b'] = c.contas.a; }), /item inválido/);
});

test('CSV no formato brasileiro, sem fórmulas e sem quebrar colunas', () => {
  const nomes = { contas: { a: 'Banco; "A"' }, cartoes: {}, categorias: {}, usuarios: { u: 'Ana' } };
  const csv = gerarCsv([{ tipo: 'despesa', valor: 123456, data: '2027-01-05', espaco: 'loja', contaId: 'a', obs: '=SOMA(A1)', criadoPor: 'u' }], nomes);
  const linha = csv.split('\r\n')[1];
  assert.ok(csv.startsWith('\uFEFFData;Tipo'));
  assert.equal(linha, `05/01/2027;Despesa;'=SOMA(A1);;Loja;"Banco; ""A""";;;;;1234,56;0,00;1234,56;Ana;;`);
});

test('backup aceita limite vazio e conta compartilhada; backup antigo continua igual', () => {
  assert.equal(conferirBackup(base()).cartoes.k.limite, 1000);
  for (const vazio of [null, undefined, '', 0]) {
    const b = base();
    b.colecoes.cartoes.k.limite = vazio;
    // Passa pelo JSON porque é assim que o arquivo chega: "undefined" vira campo ausente.
    assert.equal(conferirBackup(JSON.parse(JSON.stringify(b))).cartoes.k.limite, null);
  }
  assert.throws(com((c) => { c.cartoes.k.limite = -1; }), /limite/);
  assert.throws(com((c) => { c.cartoes.k.limite = 'mil'; }), /limite/);
  const b = base();
  b.colecoes.contas.a.espaco = 'ambos';
  assert.equal(conferirBackup(b).contas.a.espaco, 'ambos');
  // Só a conta pode ser dos dois espaços.
  assert.throws(com((c) => { c.lancamentos.l1.espaco = 'ambos'; }), /espaco/);
  assert.throws(com((c) => { c.fixos.f.espaco = 'ambos'; }), /espaco/);
});
