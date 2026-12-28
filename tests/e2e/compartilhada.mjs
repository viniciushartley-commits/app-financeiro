// Conta usada pela Casa e pela Loja, e cartão sem limite.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ate, casalPronto, conferirTela, criarConta, digitar, fechou, folha, ir, lancar, ler, saldo, semErrosNoConsole, teste,
} from './apoio.mjs';
import { diaDe, hoje, mesDe } from '../../js/dominio/datas.js';

let a; let b;
const lanc = async (obs) => (await ler('lancamentos')).find((l) => l.obs === obs);
const espaco = (p, nome) => p.locator('header, .topo').getByRole('button', { name: nome, exact: true }).first().click();
const previsao = async (p) => (await p.locator('.previsao').textContent()).replace(/\s/g, ' ');

teste('conta que já existe passa a ser da Casa e da Loja, sem mudar o saldo', async () => {
  ({ a, b } = await casalPronto());
  await ir(a, 'contas');
  await a.locator('.item', { hasText: 'Banco Casa' }).click();
  await folha(a).getByRole('button', { name: 'Editar' }).click();
  await folha(a).getByRole('button', { name: 'Casa e Loja', exact: true }).click();
  await conferirTela(a, '01-conta-dos-dois-360');
  await folha(a).getByRole('button', { name: 'Salvar' }).click();
  await ate(async () => (await ler('contas')).find((c) => c.nome === 'Banco Casa').espaco === 'ambos', 'conta compartilhada');
  assert.equal(await saldo('Banco Casa'), 100000);
  await a.keyboard.press('Escape');
  await fechou(a);
});

teste('saldo por espaço avisa que é compartilhado; Tudo conta uma vez só', async () => {
  for (const [nome, total] of [['Casa', /R\$\s1\.000,00/], ['Loja', /R\$\s1\.500,00/]]) {
    await ir(a, 'contas');
    await espaco(a, nome);
    await a.locator('.destaque').getByText(total).waitFor();
    await a.getByText(/Inclui R\$\s1\.000,00 de conta compartilhada/).waitFor();
    await conferirTela(a, `02-contas-${nome}-360`);
  }
  await espaco(a, 'Tudo');
  await a.locator('.destaque').getByText(/R\$\s1\.500,00/).waitFor();
  await ate(async () => await a.getByText('de conta compartilhada').count() === 0, 'aviso sumir em Tudo');
});

teste('lançamento fica no espaço escolhido, com qualquer conta', async () => {
  // Olhando a Casa, lança um gasto da Loja na conta compartilhada.
  await espaco(a, 'Casa');
  await lancar(a, { espaco: 'Loja', valor: '1000', categoria: 'Mercadorias', origem: 'Banco Casa', obs: 'Da loja' });
  await lancar(a, { espaco: 'Casa', valor: '500', categoria: 'Mercado', origem: 'Banco Casa', obs: 'Da casa' });
  // Conta que é só da Loja paga um gasto da Casa.
  await lancar(a, { espaco: 'Casa', valor: '300', categoria: 'Mercado', origem: 'Caixa Loja', obs: 'Casa pelo caixa' });
  await ate(() => lanc('Casa pelo caixa'), 'lançamentos');
  assert.deepEqual([(await lanc('Da loja')).espaco, (await lanc('Da casa')).espaco, (await lanc('Casa pelo caixa')).espaco], ['loja', 'casa', 'casa']);
  await ate(async () => await saldo('Banco Casa') === 98500 && await saldo('Caixa Loja') === 49700, 'saldos');
  await ir(a, 'lancamentos');
  await a.locator('.item', { hasText: 'Casa pelo caixa' }).waitFor();
  assert.equal(await a.locator('.item', { hasText: 'Da loja' }).count(), 0);
  await espaco(a, 'Loja');
  await a.locator('.item', { hasText: 'Da loja' }).waitFor();
  assert.equal(await a.locator('main .item').count(), 1);
});

teste('mudar o espaço de um lançamento mantém a conta e o saldo', async () => {
  await a.locator('.item', { hasText: 'Da loja' }).click();
  await folha(a).getByRole('button', { name: 'Editar' }).click();
  const f = folha(a);
  await f.getByRole('button', { name: 'Casa', exact: true }).click();
  await f.getByRole('group', { name: 'Categoria' }).getByRole('button', { name: 'Mercado' }).click();
  await conferirTela(a, '03-editar-espaco-360');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await ate(async () => (await lanc('Da loja')).espaco === 'casa', 'espaço trocado');
  const l = await lanc('Da loja');
  assert.equal(l.contaId, (await ler('contas')).find((c) => c.nome === 'Banco Casa').id);
  assert.equal(await saldo('Banco Casa'), 98500);
  await a.keyboard.press('Escape');
  await fechou(a);
});

teste('fixo da Loja é pago com conta da Casa e continua da Loja', async () => {
  await criarConta(a, { nome: 'Reserva', espaco: 'Casa', saldo: '20000' });
  await ir(a, 'fixos');
  await a.getByRole('button', { name: /Novo fixo|Criar fixo/ }).click();
  let f = folha(a);
  await f.getByRole('button', { name: 'Loja', exact: true }).click();
  await f.getByLabel('Nome').fill('Internet da loja');
  await digitar(f.getByLabel('Valor por mês'), '9000');
  await f.getByLabel('Dia', { exact: true }).selectOption('31');
  await f.getByRole('button', { name: 'Mercadorias' }).click();
  await f.getByRole('button', { name: 'Banco Casa' }).click();
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(a);
  await ate(async () => (await ler('fixos')).length === 1, 'fixo');
  assert.equal((await ler('fixos'))[0].espaco, 'loja');

  // Antes de pagar, a previsão de cada espaço.
  await ir(a, 'inicio');
  const casos = [['Loja', 98500 + 49700 - 9000, true], ['Casa', 98500 + 20000, true], ['Tudo', 98500 + 49700 + 20000 - 9000, false]];
  for (const [nome, sobra, avisa] of casos) {
    await espaco(a, nome);
    const esperado = (sobra / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ');
    await ate(async () => (await previsao(a)).includes(esperado), `previsão ${nome} ${esperado}`);
    assert.equal((await previsao(a)).includes('conta compartilhada'), avisa);
    if (!await a.locator('.previsao[open]').count()) await a.locator('.previsao summary').click();
    await conferirTela(a, `04-previsao-${nome}-360`);
  }

  await ir(a, 'fixos');
  await a.getByRole('button', { name: /Internet da loja/ }).first().click();
  await folha(a).getByRole('button', { name: 'Pagar', exact: true }).click();
  await a.getByRole('heading', { name: 'Pagar Internet' }).waitFor();
  f = folha(a);
  await f.getByRole('button', { name: 'Reserva' }).click();
  await conferirTela(a, '05-pagar-fixo-360');
  await f.getByRole('button', { name: 'Pagar', exact: true }).click();
  await ate(async () => await saldo('Reserva') === 11000, 'pago pela reserva');
  assert.equal((await lanc('Internet da loja')).espaco, 'loja');
  await a.keyboard.press('Escape');
  await fechou(a);
});

teste('ajuste e transferência com conta compartilhada aparecem nos dois espaços', async () => {
  await lancar(a, { tipo: 'Transferência', valor: '100', de: /Banco Casa/, para: /Reserva/ }).catch(async () => {
    // O seletor mostra o saldo junto do nome, então escolhe pelo texto da opção.
    const f = folha(a);
    for (const [campo, nome] of [['Sai de', 'Banco Casa'], ['Entra em', 'Reserva']]) {
      const v = await f.getByLabel(campo).locator('option', { hasText: nome }).getAttribute('value');
      await f.getByLabel(campo).selectOption(v);
    }
    await f.getByRole('button', { name: 'Salvar' }).click();
    await fechou(a);
  });
  await ate(async () => await saldo('Banco Casa') === 98400 && await saldo('Reserva') === 11100, 'transferência');
  await ir(a, 'lancamentos');
  for (const nome of ['Casa', 'Loja']) {
    await espaco(a, nome);
    await a.locator('.item', { hasText: 'Transferência' }).waitFor();
  }
});

teste('cartão sem limite não mostra limite, medidor nem disponível', async () => {
  await ir(a, 'cartoes');
  await espaco(a, 'Tudo');
  await a.getByRole('button', { name: 'Criar cartão' }).click();
  let f = folha(a);
  await f.getByRole('button', { name: 'Loja', exact: true }).click();
  await f.getByLabel('Nome').fill('Sem Limite');
  const dia = diaDe(hoje());
  await f.getByLabel('Fecha no').selectOption(String(dia));
  await f.getByLabel('Vence no').selectOption(String(dia > 10 ? dia - 10 : dia + 10));
  assert.equal(await f.getByLabel('Limite').inputValue(), '');
  await conferirTela(a, '06-novo-cartao-360');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(a);
  await ate(async () => (await ler('cartoes'))[0]?.limite === null, 'limite vazio');
  await lancar(a, { espaco: 'Loja', valor: '2000', categoria: 'Mercadorias', origem: 'Sem Limite', obs: 'No cartão' });
  const l = await ate(() => lanc('No cartão'), 'compra');
  const semLimite = async () => {
    assert.equal(await a.locator('.medidor').count(), 0);
    assert.doesNotMatch(await a.locator('main').textContent(), /NaN|null|disponível|limite R/i);
  };
  await ir(a, 'cartoes');
  await a.getByText('Sem Limite').first().waitFor();
  await semLimite();
  await conferirTela(a, '07-cartoes-360');
  await ir(a, `fatura/${l.cartaoId}/${l.faturaMes}`);
  await a.locator('.item', { hasText: 'No cartão' }).waitFor();
  await semLimite();
  await conferirTela(a, '08-fatura-360');

  // Paga com conta da Casa: o pagamento continua no espaço do cartão.
  await a.getByRole('button', { name: 'Pagar fatura' }).click();
  await folha(a).getByRole('button', { name: 'Reserva' }).click();
  await folha(a).getByRole('button', { name: 'Pagar', exact: true }).click();
  await ate(async () => await saldo('Reserva') === 9100, 'fatura paga');
  assert.equal((await ler('lancamentos')).find((x) => x.tipo === 'pagamento').espaco, 'loja');

  // Põe um limite e depois apaga de novo.
  for (const [texto, esperado] of [['300000', 300000], ['', null]]) {
    await ir(a, 'inicio');
    await ir(a, 'cartoes');
    await a.getByRole('button', { name: /Sem Limite/ }).first().click();
    if (await folha(a).getByRole('button', { name: 'Editar' }).count()) await folha(a).getByRole('button', { name: 'Editar' }).click();
    f = folha(a);
    const campo = f.getByLabel('Limite');
    await campo.click();
    // Tocar no campo seleciona o valor antigo; uma tecla de apagar limpa tudo.
    if (!texto) await ate(() => campo.evaluate((el) => el.value && el.selectionStart === 0 && el.selectionEnd === el.value.length), 'valor selecionado', 3000);
    if (texto) await campo.pressSequentially(texto); else await campo.press('Backspace');
    if (!texto) assert.equal(await campo.inputValue(), '');
    await f.getByRole('button', { name: 'Salvar' }).click();
    await ate(async () => (await ler('cartoes'))[0].limite === esperado, `limite ${esperado}`);
    if (await a.locator('dialog[open]').count()) await a.keyboard.press('Escape');
    await fechou(a);
    await ate(async () => await a.locator('.medidor').count() === (esperado ? 1 : 0), 'medidor');
  }
});

teste('backup leva e traz conta compartilhada e cartão sem limite', async () => {
  await ir(b, 'ajustes');
  const importar = async (arquivo) => {
    await b.getByLabel('Arquivo de backup').setInputFiles(arquivo);
    await b.getByText('Substituir os dados?').waitFor();
    await folha(b).getByLabel('Para confirmar').fill('substituir');
    const [d] = await Promise.all([b.waitForEvent('download'), folha(b).getByRole('button', { name: 'Substituir tudo' }).click()]);
    const copia = join(tmpdir(), `compartilhada-${process.pid}.json`);
    await d.saveAs(copia);
    await fechou(b);
    return copia;
  };
  // Formato antigo: conta de um espaço só, limite preenchido e lançamento com o espaço da conta.
  const antigo = join(tmpdir(), `antigo-${process.pid}.json`);
  const mes = mesDe(hoje());
  writeFileSync(antigo, JSON.stringify({
    app: 'financeiro', versao: 1, colecoes: {
      usuarios: {}, config: {}, faturas: {}, fixos: {},
      categorias: { x: { nome: 'Mercado', icone: '🛒', espaco: 'casa', tipo: 'despesa', arquivada: false, ordem: 1 } },
      contas: { velha: { nome: 'Conta antiga', tipo: 'corrente', cor: '#4fb095', espaco: 'casa', saldoInicial: 1000, saldo: 900, arquivada: false, ordem: 1 } },
      cartoes: { k: { nome: 'Cartão antigo', cor: '#4fb095', espaco: 'casa', limite: 70000, fechamento: 5, vencimento: 10, arquivada: false, ordem: 1 } },
      lancamentos: { l: { tipo: 'despesa', valor: 100, data: `${mes}-01`, mes, espaco: 'casa', categoriaId: 'x', contaId: 'velha', obs: 'Antigo' } },
    },
  }));
  const antes = { contas: await ler('contas'), cartoes: await ler('cartoes'), lancamentos: (await ler('lancamentos')).length };
  const copia = await importar(antigo);
  await ate(async () => await saldo('Conta antiga') === 900, 'backup antigo');
  assert.equal((await ler('cartoes'))[0].limite, 70000);
  await ir(b, 'cartoes');
  await b.locator('.medidor').waitFor();

  // A cópia baixada antes de importar tem a conta compartilhada e o cartão sem limite.
  const j = JSON.parse(readFileSync(copia, 'utf8'));
  assert.equal(Object.values(j.colecoes.cartoes)[0].limite, null);
  delete Object.values(j.colecoes.cartoes)[0].limite;
  writeFileSync(copia, JSON.stringify(j));
  await ir(b, 'ajustes');
  await importar(copia);
  await ate(async () => (await ler('lancamentos')).length === antes.lancamentos, 'dados de volta');
  assert.equal((await ler('cartoes'))[0].limite, null);
  assert.deepEqual((await ler('contas')).map((c) => [c.nome, c.espaco, c.saldo]).sort(), antes.contas.map((c) => [c.nome, c.espaco, c.saldo]).sort());
});

teste('console sem erros inesperados', semErrosNoConsole);
