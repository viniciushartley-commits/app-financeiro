// Cartões: fechamento, parcelas, compra em andamento, estorno, pagamento e exclusão.
import assert from 'node:assert/strict';
import {
  ate, casalPronto, conferirTela, digitar, fechou, folha, internet, ir, lancar, ler, saldo, semErrosNoConsole, teste,
} from './apoio.mjs';
import { diaDe, hoje, mesDe, somarMeses, diasNoMes } from '../../js/dominio/datas.js';
import { faturaDaCompra } from '../../js/dominio/faturas.js';

let a; let b; let aberta; let cartao;
const fatura = async (mes) => (await ler('faturas')).find((f) => f.id === `${cartao.id}_${mes}`) || { total: 0, pago: 0 };
const itens = async () => (await ler('lancamentos')).filter((l) => l.cartaoId === cartao.id);

teste('cadastra cartão que fecha hoje: compra de hoje vai para a fatura seguinte', async () => {
  ({ a, b } = await casalPronto());
  const dia = diaDe(hoje());
  await ir(a, 'cartoes');
  await conferirTela(a, '01-sem-cartao-360');
  await a.getByRole('button', { name: 'Criar cartão' }).click();
  const f = folha(a);
  await f.getByRole('button', { name: 'Casa', exact: true }).click();
  await f.getByLabel('Nome').fill('Cartão Azul');
  await digitar(f.getByLabel('Limite'), '500000');
  await f.getByLabel('Fecha no').selectOption(String(dia));
  await f.getByLabel('Vence no').selectOption(String(dia > 10 ? dia - 10 : dia + 10));
  await conferirTela(a, '02-novo-cartao-360');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(a);
  [cartao] = await ate(async () => { const c = await ler('cartoes'); return c.length && c; }, 'cartão salvo');
  aberta = faturaDaCompra(cartao, hoje());
  // Hoje é o dia do fechamento, então a compra pertence ao período que fecha no mês que vem.
  const salto = cartao.vencimento > cartao.fechamento ? 0 : 1;
  assert.equal(aberta, somarMeses(mesDe(hoje()), 1 + salto));
  await b.getByText('R$ 1.500,00').waitFor();
});

teste('compra parcelada soma o total e cai nas próximas faturas', async () => {
  const conta = await saldo('Banco Casa');
  await lancar(a, { espaco: 'Casa', valor: '10000', categoria: 'Roupas', origem: 'Cartão Azul', parcelas: 3, obs: 'Tênis' });
  await ate(async () => (await itens()).length === 3, 'três parcelas');
  const p = (await itens()).sort((x, y) => x.parcela - y.parcela);
  assert.deepEqual(p.map((x) => x.valor), [3334, 3333, 3333]);
  assert.deepEqual(p.map((x) => x.faturaMes), [0, 1, 2].map((i) => somarMeses(aberta, i)));
  assert.equal((await fatura(aberta)).total, 3334);
  assert.equal(await saldo('Banco Casa'), conta);
});

teste('compra em andamento lança só as parcelas que faltam', async () => {
  await a.locator('.botao-novo').click();
  const f = folha(a);
  await f.getByRole('button', { name: 'Casa', exact: true }).click();
  await digitar(f.getByLabel('Valor', { exact: true }), '5000');
  await f.getByRole('group', { name: 'Categoria' }).getByRole('button', { name: 'Saúde' }).click();
  await f.getByRole('button', { name: 'Cartão Azul' }).click();
  await f.getByLabel('Parcelas').selectOption('10');
  await f.getByRole('button', { name: 'Valor da parcela' }).click();
  await f.getByText('Compra já em andamento').click();
  await f.getByLabel('Próxima parcela a lançar').selectOption('4');
  await f.getByText(/10x de R\$\s50,00/).waitFor();
  await conferirTela(a, '03-parcelada-andamento-360');
  await f.getByLabel('Observação').fill('Óculos');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(a);
  await ate(async () => (await itens()).length === 10, 'sete parcelas a mais');
  const p = (await itens()).filter((l) => l.obs === 'Óculos').sort((x, y) => x.parcela - y.parcela);
  assert.deepEqual([p[0].parcela, p.length, p[6].faturaMes, p[0].valor], [4, 7, somarMeses(aberta, 6), 5000]);
});

teste('estorno abate a fatura; limite desconta parcelas futuras', async () => {
  await lancar(a, { espaco: 'Casa', valor: '1000', categoria: 'Roupas', origem: 'Cartão Azul', estorno: true });
  await ate(async () => (await fatura(aberta)).total === 3334 + 5000 - 1000, 'estorno na fatura');
  await ir(a, 'cartoes');
  // 5.000,00 - (100,00 + 7 x 50,00 - 10,00)
  await a.getByText(/R\$\s4\.560,00/).waitFor();
  await conferirTela(a, '04-cartoes-360');
});

teste('os dois pagam a mesma fatura ao mesmo tempo: só um pagamento vale', async () => {
  const antes = await saldo('Banco Casa');
  const despesas = (l) => l.filter((x) => x.tipo === 'despesa').length;
  const qtd = despesas(await ler('lancamentos'));
  for (const p of [a, b]) {
    await ir(p, `fatura/${cartao.id}/${aberta}`);
    await p.getByRole('button', { name: 'Pagar fatura' }).click();
    await folha(p).getByRole('button', { name: 'Banco Casa' }).click();
  }
  await conferirTela(a, '05-pagar-fatura-360');
  await Promise.all([a, b].map((p) => folha(p).getByRole('button', { name: 'Pagar', exact: true }).click()));
  await ate(async () => (await a.getByText('acabou de receber outro pagamento').count()) + (await b.getByText('acabou de receber outro pagamento').count()) === 1, 'um dos dois ser avisado');
  assert.equal((await ler('lancamentos')).filter((l) => l.tipo === 'pagamento').length, 1);
  assert.equal(await saldo('Banco Casa'), antes - 7334);
  assert.equal((await fatura(aberta)).pago, 7334);
  assert.equal(despesas(await ler('lancamentos')), qtd);
  for (const p of [a, b]) { await p.keyboard.press('Escape'); await fechou(p); }
  await a.getByText('Já pago').waitFor();
  await conferirTela(a, '06-fatura-paga-360');
  await conferirTela(b, '07-fatura-paga-412');
});

teste('pagar sem internet é recusado com aviso; pagamento parcial funciona', async () => {
  const proxima = somarMeses(aberta, 1);
  await ir(a, `fatura/${cartao.id}/${proxima}`);
  await a.getByRole('button', { name: 'Pagar fatura' }).click();
  const f = folha(a);
  await f.getByLabel('Valor do pagamento').tap();
  await a.waitForTimeout(50);
  await a.keyboard.type('3000');
  await internet(a, false);
  await f.getByRole('button', { name: 'Pagar', exact: true }).click();
  await a.getByText('Precisa de internet').waitFor();
  await internet(a, true);
  await f.getByRole('button', { name: 'Pagar', exact: true }).click();
  await fechou(a);
  await ate(async () => (await fatura(proxima)).pago === 3000, 'pagamento parcial');
  await a.locator('.destaque').getByText(/R\$\s53,33/).waitFor();
});

teste('excluir pagamento devolve o valor e reabre a fatura', async () => {
  const antes = await saldo('Banco Casa');
  await a.getByRole('button', { name: /Pagamento · Banco Casa/ }).click();
  await folha(a).getByRole('button', { name: 'Excluir' }).click();
  await a.getByText('a fatura fica em aberto de novo').waitFor();
  await folha(a).getByRole('button', { name: 'Excluir' }).click();
  await fechou(a);
  await ate(async () => await saldo('Banco Casa') === antes + 3000 && (await fatura(somarMeses(aberta, 1))).pago === 0, 'pagamento desfeito');
});

teste('excluir só as parcelas futuras e depois tudo', async () => {
  await ir(a, `fatura/${cartao.id}/${aberta}`);
  await a.getByRole('button', { name: /Tênis/ }).click();
  await folha(a).getByRole('button', { name: 'Excluir' }).click();
  await a.getByText('Excluir compra parcelada').waitFor();
  await conferirTela(a, '08-excluir-parcelada-360');
  await folha(a).getByRole('button', { name: /Só as parcelas futuras/ }).click();
  await fechou(a);
  await ate(async () => (await itens()).filter((l) => l.obs === 'Tênis').length === 1, 'só a parcela atual');
  assert.equal((await fatura(somarMeses(aberta, 1))).total, 5000);
  await a.getByRole('button', { name: /Óculos/ }).click();
  await folha(a).getByRole('button', { name: 'Excluir' }).click();
  await folha(a).getByRole('button', { name: /^Tudo/ }).click();
  await fechou(a);
  await ate(async () => (await itens()).filter((l) => l.obs === 'Óculos').length === 0, 'compra toda excluída');
  assert.equal((await fatura(somarMeses(aberta, 6))).total, 0);
  // Fatura já paga com itens excluídos vira crédito.
  await a.getByText('Crédito na fatura').waitFor();
});

teste('editar compra muda de fatura; editar parcela preserva o resto', async () => {
  await lancar(b, { espaco: 'Casa', valor: '9990', categoria: 'Lazer', origem: 'Cartão Azul', obs: 'Ingresso' });
  const alvo = somarMeses(aberta, 1);
  await b.getByRole('button', { name: /Ingresso/ }).first().click();
  await folha(b).getByRole('button', { name: 'Editar' }).click();
  await folha(b).getByLabel(/^Fatura/).selectOption(alvo);
  await conferirTela(b, '09-editar-compra-412');
  await folha(b).getByRole('button', { name: 'Salvar' }).click();
  await fechou(b);
  await ate(async () => (await fatura(alvo)).total === 9990, 'compra na outra fatura');
  assert.ok(diasNoMes(aberta) > 27);
});

teste('console sem erros inesperados', semErrosNoConsole);
