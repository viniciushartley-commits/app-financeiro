// Débitos de outras pessoas: fixo dividido, compra parcelada dividida, cobrança e recebimento.
import assert from 'node:assert/strict';
import { ate, casalPronto, conferirTela, digitar, fechou, folha, ir, ler, saldo, semErrosNoConsole, teste } from './apoio.mjs';
import { diaDe, hoje, mesDe } from '../../js/dominio/datas.js';

let a; let b;
const lanc = async () => ler('lancamentos');

teste('fixo no cartão dividido em cinco: três partes viram débito de outras pessoas', async () => {
  ({ a, b } = await casalPronto());
  await ir(a, 'cartoes');
  await a.getByRole('button', { name: 'Criar cartão' }).click();
  let f = folha(a);
  await f.getByRole('button', { name: 'Casa', exact: true }).click();
  await f.getByLabel('Nome').fill('Azul');
  const dia = diaDe(hoje());
  await f.getByLabel('Fecha no').selectOption(String(dia > 14 ? dia - 13 : dia + 13));
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(a);
  await ate(async () => (await ler('cartoes')).length === 1, 'cartão salvo');
  await ir(a, 'fixos');
  await a.getByRole('button', { name: 'Criar fixo' }).click();
  f = folha(a);
  await f.getByRole('button', { name: 'Casa', exact: true }).click();
  await f.getByLabel('Nome', { exact: true }).fill('Vídeos');
  await digitar(f.getByLabel('Valor por mês'), '5390');
  await f.getByRole('group', { name: 'Categoria' }).getByRole('button').first().click();
  await f.getByLabel('Dia', { exact: true }).selectOption(String(dia));
  await f.getByRole('button', { name: 'Azul' }).click();
  await f.getByText('Tem parte de outra pessoa').click();
  await f.getByLabel('Como dividir').selectOption('5');
  await f.getByLabel('Nome da pessoa').nth(0).fill('Bia');
  await f.getByRole('button', { name: 'Mais uma pessoa' }).click();
  await f.getByLabel('Nome da pessoa').nth(1).fill('Caio');
  await f.getByRole('button', { name: 'Mais uma pessoa' }).click();
  await f.getByLabel('Nome da pessoa').nth(2).fill('Duda');
  await f.getByText(/Sua parte: R\$\s21,56 de R\$\s53,90/).waitFor();
  await conferirTela(a, '01-fixo-dividido-360');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(a);
  const l = await ate(async () => (await lanc()).find((x) => x.fixoId), 'fixo entrar na fatura');
  assert.equal(l.valor, 5390);
  assert.deepEqual(l.partes.map((p) => [p.nome, p.valor]), [['Bia', 1078], ['Caio', 1078], ['Duda', 1078]]);
  assert.equal((await ler('faturas')).reduce((s, x) => s + x.total, 0), 5390);
});

teste('compra parcelada com parte de outra pessoa e nome sugerido igual', async () => {
  await a.locator('.botao-novo').click();
  const f = folha(a);
  await f.getByRole('button', { name: 'Casa', exact: true }).click();
  await digitar(f.getByLabel('Valor', { exact: true }), '10001');
  await f.getByRole('group', { name: 'Categoria' }).getByRole('button').first().click();
  await f.getByRole('button', { name: 'Azul' }).click();
  await f.getByLabel('Parcelas').selectOption('3');
  await f.getByText('Tem parte de outra pessoa').click();
  await f.getByLabel('Como dividir').selectOption('2');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await f.getByText('Diga o nome de quem é a outra parte.').waitFor();
  await f.getByLabel('Nome da pessoa').fill('bia ');
  await f.getByLabel('Observação').fill('Ingresso');
  await conferirTela(a, '02-compra-dividida-360');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(a);
  await ate(async () => (await lanc()).filter((x) => x.obs === 'Ingresso').length === 3, 'três parcelas');
  const ps = (await lanc()).filter((x) => x.obs === 'Ingresso');
  assert.equal(ps.reduce((s, x) => s + x.partes[0].valor, 0), 5000);
  assert.ok(ps.every((x) => x.partes[0].nome === 'Bia'));
});

teste('a tela mostra quem deve, o que é agora e o que fica para as próximas faturas', async () => {
  await ir(b, 'inicio');
  await b.getByText('Débitos de outras pessoas').click();
  await b.getByRole('heading', { name: 'Bia' }).waitFor();
  await b.getByText('Próximas faturas (2)').waitFor();
  await conferirTela(b, '03-pessoas');
  await ir(a, 'pessoas');
  await a.getByRole('heading', { name: 'Bia' }).waitFor();
  await conferirTela(a, '04-pessoas-360');
  await ir(a, 'cartoes');
  await conferirTela(a, '05-cartoes-360');
  await ir(a, 'inicio');
  await a.getByText('Débitos de outras pessoas').waitFor();
  await conferirTela(a, '06-inicio-360');
});

teste('receber entra na conta, abate a dívida e não vira receita', async () => {
  const antes = await saldo('Banco Casa');
  await ir(a, 'pessoas');
  const bloco = a.locator('section', { has: a.getByRole('heading', { name: 'Caio' }) });
  await bloco.getByRole('button', { name: 'Recebi' }).click();
  const f = folha(a);
  await f.getByRole('button', { name: 'Banco Casa' }).click();
  await conferirTela(a, '07-recebi-360');
  await f.getByRole('button', { name: 'Registrar' }).click();
  await fechou(a);
  await ate(async () => await saldo('Banco Casa') === antes + 1078, 'saldo subir');
  await bloco.getByText('Já recebido (1)').waitFor();
  assert.equal(await bloco.getByRole('button', { name: 'Recebi' }).count(), 0);
  await ir(a, 'lancamentos');
  await a.getByText('Recebido de Caio').waitFor();
  await a.locator('.dupla .entra').getByText(/R\$\s0,00/).waitFor();
  await conferirTela(a, '08-lancamentos-360');
});

teste('editar tira a parte e a dívida some; recalcular não muda saldo', async () => {
  const l = (await lanc()).find((x) => x.fixoId);
  await a.getByText('Vídeos').first().click();
  await folha(a).getByText('Parte de Bia').waitFor();
  await conferirTela(a, '09-detalhe-360');
  await folha(a).getByRole('button', { name: 'Editar' }).click();
  await folha(a).getByText('Tem parte de outra pessoa').click();
  await folha(a).getByRole('button', { name: 'Salvar' }).click();
  await fechou(a);
  await ate(async () => (await lanc()).find((x) => x.id === l.id).partes === null, 'partes saírem');
  await ir(a, 'pessoas');
  await ate(async () => await a.getByRole('heading', { name: 'Duda' }).count() === 0, 'Duda sair');
  await a.getByText('Pagou a mais').waitFor();
  assert.equal((await ler('fixos'))[0].meses[mesDe(hoje())].valor, 5390);
  semErrosNoConsole();
});
