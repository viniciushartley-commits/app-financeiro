// Total de todos os cartões: bloco na aba Cartões, tela por mês e soma no Início.
import assert from 'node:assert/strict';
import { ate, casalPronto, conferirTela, fechou, folha, gravarDoc, ir, lancar, ler, semErrosNoConsole, SAIDA, teste } from './apoio.mjs';
import { dataCompleta, dataNoMes, diaDe, hoje, mesCurto, mesDe, nomeMes, somarDias, somarMeses } from '../../js/dominio/datas.js';
import { faturaDaCompra } from '../../js/dominio/faturas.js';

let a; let b;
const h = hoje();
const vence = somarDias(h, 3);
const mes = mesDe(vence); // mês da próxima fatura a vencer
const T = (v) => ({ stringValue: v });
const N = (v) => ({ integerValue: String(v) });
const L = (v) => ({ booleanValue: v });
const NULO = { nullValue: null };
const dias = { fechamento: diaDe(somarDias(h, -4)), vencimento: diaDe(vence) };
const cartao = (id, nome, espaco, ordem, arquivada = false) => gravarDoc(`cartoes/${id}`, {
  nome: T(nome), espaco: T(espaco), limite: NULO, cor: T('#5b9bd5'), arquivada: L(arquivada), ordem: N(ordem), fechamento: N(dias.fechamento), vencimento: N(dias.vencimento),
}, []);
const fatura = (c, m, total, pago = 0) => gravarDoc(`faturas/${c}_${m}`, { cartaoId: T(c), mes: T(m), total: N(total), pago: N(pago) }, []);
const reais = (v) => (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ');
const texto = async (l) => (await l.textContent()).replace(/\s/g, ' ');
const tem = (l, ...partes) => ate(async () => { const t = await texto(l); return partes.every((p) => t.includes(p)); }, partes.join(' | '));
const espaco = (p, nome) => p.locator('.topo').getByRole('button', { name: nome, exact: true }).click();
// De uma vez só: a tela pode redesenhar entre a busca e a rolagem.
const rolarAte = (p, seletor) => p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), seletor);
const bloco = (p, titulo) => p.locator('main .bloco', { has: p.getByRole('heading', { name: titulo, exact: true }) });

teste('bloco no topo de Cartões soma os ativos do espaço e a atrasada', async () => {
  ({ a, b } = await casalPronto());
  await ir(a, 'cartoes');
  await a.getByText('Nenhum cartão por aqui').waitFor();
  assert.equal(await a.getByText('Total das faturas').count(), 0);
  await cartao('k1', 'Cartão Azul', 'casa', 1);
  await cartao('k2', 'Cartão da Loja', 'loja', 2);
  await cartao('k3', 'Cartão antigo', 'casa', 3, true);
  await fatura('k1', mes, 64000, 4000);
  await fatura('k2', mes, 10000);
  await fatura('k3', mes, 99999);
  await fatura('k1', somarMeses(mes, -1), 5000);
  for (const i of [1, 2, 3]) await fatura('k2', somarMeses(mes, i), 3000);
  const topo = a.locator('main > :first-child');
  await tem(topo, 'Total das faturas', reais(75000), mesCurto(mes), `Inclui ${reais(5000)} de fatura atrasada`);
  await conferirTela(a, '01-cartoes-360');
  await espaco(a, 'Loja');
  await tem(topo, reais(10000));
  assert.ok(!(await texto(topo)).includes('atrasada'));
  await espaco(a, 'Casa');
  await tem(topo, reais(65000), reais(5000));
  await espaco(a, 'Tudo');
});

teste('fixo previsto aparece separado', async () => {
  // Um fixo do mês que vem, ainda não lançado, na fatura em que a data dele cai.
  const m = somarMeses(mesDe(h), 1);
  await gravarDoc('fixos/fx', {
    nome: T('Assinatura'), tipo: T('despesa'), espaco: T('casa'), categoriaId: T('casa_despesa_8'), contaId: NULO, cartaoId: T('k1'), cartaoDesde: T(m),
    dia: N(5), inicio: T(m), fim: T(m), classe: T('cortavel'), parcelas: NULO, meses: { mapValue: { fields: {} } },
    valores: { arrayValue: { values: [{ mapValue: { fields: { desde: T(m), valor: N(3990) } } }] } },
  }, []);
  const cai = faturaDaCompra(dias, dataNoMes(m, 5));
  await ir(a, `todos-cartoes/${cai}`);
  const t = bloco(a, 'Total do mês');
  await tem(t, `Previsto${reais(3990)}`, 'Não está somado acima');
  const total = (await ler('faturas')).filter((f) => f.mes === cai && f.cartaoId !== 'k3').reduce((s, f) => s + f.total, 0);
  assert.equal((await texto(t.locator('.destaque'))), reais(total));
  await conferirTela(a, '02-previsto-360');
});

teste('tela de todos os cartões: total, pago, falta, linhas e atrasadas', async () => {
  await ir(a, 'cartoes');
  await a.getByText('Total das faturas').click(); // o bloco inteiro é tocável
  await a.getByRole('heading', { name: 'Todos os cartões' }).waitFor();
  await tem(bloco(a, 'Total do mês'), `Total do mês${reais(74000)}`, `Já pago${reais(4000)}`, `Falta pagar${reais(70000)}`, `Atrasado de antes${reais(5000)}`, `Total a pagar${reais(75000)}`);
  const linhas = bloco(a, 'Cartões').locator('.item');
  assert.equal(await linhas.count(), 2);
  await tem(linhas.nth(0), 'Cartão Azul', dataCompleta(vence), reais(64000), `Falta ${reais(60000)}`, 'Fechada');
  await tem(linhas.nth(1), 'Cartão da Loja', reais(10000), 'Fechada');
  await tem(bloco(a, 'Atrasadas de meses anteriores'), 'Cartão Azul', reais(5000), 'Atrasada');
  await conferirTela(a, '03-todos-360');
  await a.screenshot({ path: `${SAIDA}/03-todos-inteira.png`, fullPage: true });
  await ir(b, 'todos-cartoes');
  await b.getByText('Próximos 12 meses').waitFor();
  await conferirTela(b, '04-todos-412');
});

teste('navega por mês: setas e lista de 12 meses', async () => {
  const mesNaTela = (m) => tem(a.locator('.nav-mes'), nomeMes(m));
  const lista = bloco(a, 'Próximos 12 meses').locator('.item');
  assert.equal(await lista.count(), 12);
  await tem(lista.nth(0), reais(74000));
  await tem(lista.nth(1), reais(3000));
  await tem(lista.nth(4), reais(0));
  await a.getByLabel('Próximo mês').click();
  await mesNaTela(somarMeses(mes, 1));
  // A atrasada continua à vista e no total a pagar.
  await tem(bloco(a, 'Total do mês'), `Total do mês${reais(3000)}`, `Total a pagar${reais(8000)}`);
  await a.getByLabel('Mês anterior').click();
  await mesNaTela(mes);
  await a.getByLabel('Mês anterior').click();
  await tem(bloco(a, 'Cartões').locator('.item').first(), reais(5000), 'Atrasada');
  assert.equal(await a.getByText('Total a pagar').count(), 0);
  await lista.nth(3).click();
  await mesNaTela(somarMeses(mes, 3));
  assert.equal(await a.evaluate(() => scrollY), 0);
  assert.equal(await lista.nth(3).getAttribute('aria-current'), 'true');
  await a.goBack();
  await mesNaTela(somarMeses(mes, -1));
  await espaco(a, 'Loja');
  await ir(a, 'todos-cartoes');
  await tem(bloco(a, 'Total do mês'), reais(10000));
  assert.equal(await a.getByText('Atrasadas de meses anteriores').count(), 0);
  await espaco(a, 'Tudo');
});

teste('Início: a soma é a das linhas do bloco e abre a mesma tela', async () => {
  await ir(a, 'inicio');
  const f = bloco(a, 'Faturas atuais');
  await f.locator('.soma-faturas').waitFor();
  const cent = (t) => (t.includes('-') ? -1 : 1) * Number(t.replace(/\D/g, ''));
  const soma = (await f.locator('.item .valor').allTextContents()).reduce((s, t) => s + cent(t), 0);
  assert.equal(cent(await f.locator('.soma-faturas .destaque-menor').textContent()), soma);
  assert.ok(soma >= 75000);
  await rolarAte(a, '.soma-faturas');
  await conferirTela(a, '05-inicio-360');
  await f.locator('.soma-faturas').click();
  await a.getByRole('heading', { name: 'Todos os cartões' }).waitFor();
});

teste('tocar no cartão abre a fatura; pagar atualiza o total nos dois aparelhos', async () => {
  await ir(b, 'todos-cartoes');
  await bloco(a, 'Atrasadas de meses anteriores').locator('.item').click();
  await a.getByRole('heading', { name: 'Cartão Azul' }).waitFor();
  await a.getByRole('button', { name: 'Pagar fatura' }).click();
  await folha(a).getByRole('button', { name: 'Banco Casa' }).click();
  await folha(a).getByRole('button', { name: 'Pagar', exact: true }).click();
  await fechou(a);
  await ate(async () => await b.getByText('Atrasadas de meses anteriores').count() === 0, 'atrasada sumir depois de paga');
  await tem(bloco(b, 'Total do mês'), reais(74000), reais(70000));
  // Compra nova, feita pelo app, entra no total sem recarregar.
  await lancar(a, { espaco: 'Loja', valor: '9000', categoria: 'Mercadorias', origem: 'Cartão da Loja', parcelas: 3 });
  const cai = faturaDaCompra(dias, h);
  await ir(b, `todos-cartoes/${cai}`);
  const antes = [1, 2, 3].map((i) => somarMeses(mes, i)).includes(cai) ? 3000 : 0;
  await tem(bloco(b, 'Total do mês').locator('.destaque'), reais(antes + 3000));
});

teste('a tela não cria nenhuma leitura nova no Firestore', async () => {
  let consultas = 0;
  a.on('request', (r) => { if (/addTarget|runQuery|batchGet/i.test(`${r.url()} ${decodeURIComponent(r.postData() || '')}`)) consultas++; });
  await ir(a, 'inicio');
  await a.waitForTimeout(500);
  consultas = 0;
  for (const rota of ['cartoes', 'todos-cartoes', `todos-cartoes/${somarMeses(mes, 5)}`, `todos-cartoes/${somarMeses(mes, -2)}`, 'inicio']) {
    await ir(a, rota);
    await a.waitForTimeout(250);
  }
  assert.equal(consultas, 0);
  // Prova de que a contagem funciona: a fatura aberta escuta os próprios itens.
  await ir(a, `fatura/k1/${mes}`);
  await ate(() => consultas > 0, 'consulta da fatura ser contada');
});

teste('nomes longos e valores altos cabem em 360x800', async () => {
  await cartao('k4', 'Cartão internacional com nome bem comprido', 'loja', 4);
  await fatura('k4', mes, 1234567890, 34567890);
  await fatura('k4', somarMeses(mes, -1), 987654321);
  for (const rota of ['cartoes', 'todos-cartoes', 'inicio']) {
    await ir(a, rota);
    await a.getByText('Cartão internacional').first().waitFor();
    // Espera o maior valor de cada tela chegar. No Início a soma inclui também a fatura aberta.
    await tem(a.locator(rota === 'inicio' ? '.soma-faturas' : 'main > .bloco').first(), rota === 'inicio' ? 'R$ 21.877.' : reais(1200000000 + 987654321 + 70000));
    if (rota === 'inicio') { await a.locator('.previsao summary').click(); await rolarAte(a, '.previsao[open]'); }
    await conferirTela(a, `06-${rota}-longo-360`);
    if (rota === 'todos-cartoes') await a.screenshot({ path: `${SAIDA}/06-inteira.png`, fullPage: true });
  }
});

teste('console sem erros inesperados', semErrosNoConsole);
