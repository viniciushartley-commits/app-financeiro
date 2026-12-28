// Fixos: pagar uma vez só, valor do mês, fim, cartão, encerrar e simulador.
import assert from 'node:assert/strict';
import {
  ate, casalPronto, conferirTela, digitar, fechou, folha, ir, ler, saldo, semErrosNoConsole, teste,
} from './apoio.mjs';
import { diaDe, hoje, mesDe, somarMeses } from '../../js/dominio/datas.js';

let a; let b;
const mes = mesDe(hoje());
const fixo = async (nome) => (await ler('fixos')).find((f) => f.nome === nome);
const abrir = async (p, nome) => { await p.getByRole('button', { name: new RegExp(nome) }).first().click(); };

async function criar(p, { nome, valor, categoria, dia, receita, classe, origem, parcelas, inicio, espaco = 'Casa' }) {
  await ir(p, 'fixos');
  await p.getByRole('button', { name: /Novo fixo|Criar fixo/ }).click();
  const f = folha(p);
  if (receita) await f.getByRole('button', { name: 'Receita', exact: true }).click();
  await f.getByRole('button', { name: espaco, exact: true }).click();
  await f.getByLabel('Nome').fill(nome);
  await digitar(f.getByLabel('Valor por mês'), valor);
  await f.getByLabel('Dia', { exact: true }).selectOption(String(dia));
  await f.getByRole('button', { name: categoria }).click();
  if (origem) await f.getByRole('button', { name: origem }).click();
  if (classe) await f.getByRole('button', { name: classe, exact: true }).click();
  if (inicio) await f.getByLabel('Começa em').selectOption(inicio);
  if (parcelas) { await f.getByLabel('Termina').selectOption('parcelas'); await f.getByLabel('Quantas parcelas').fill(String(parcelas)); }
  return f;
}
const salvarFixo = async (p, f) => { await f.getByRole('button', { name: 'Salvar' }).click(); await fechou(p); };

teste('cria gastos e receitas fixos', async () => {
  ({ a, b } = await casalPronto());
  await ir(a, 'fixos');
  await conferirTela(a, '01-sem-fixos-360');
  let f = await criar(a, { nome: 'Aluguel do apartamento', valor: '120000', categoria: 'Moradia', dia: 31, inicio: somarMeses(mes, -1) });
  await conferirTela(a, '02-novo-fixo-360');
  await salvarFixo(a, f);
  f = await criar(a, { nome: 'Streaming', valor: '4000', categoria: 'Assinaturas', dia: 31, classe: 'Cortável', parcelas: 3 });
  await conferirTela(a, '03-fixo-parcelas-360');
  await salvarFixo(a, f);
  f = await criar(a, { nome: 'Salário', valor: '300000', categoria: 'Salário', dia: 31, receita: true });
  await salvarFixo(a, f);
  await ir(b, 'fixos');
  await b.getByRole('button', { name: /Aluguel do apartamento.*Atrasado/s }).waitFor();
  assert.equal((await ate(() => fixo('Streaming'), 'streaming')).fim, somarMeses(mes, 2));
  await conferirTela(a, '04-fixos-360');
  await conferirTela(b, '05-fixos-412');
});

teste('os dois pagam o mesmo fixo ao mesmo tempo: só um vale', async () => {
  const antes = await saldo('Banco Casa');
  for (const p of [a, b]) {
    await p.getByRole('button', { name: /Aluguel do apartamento.*Atrasado/s }).click();
    await folha(p).getByRole('button', { name: 'Pagar', exact: true }).click();
    await p.getByRole('heading', { name: 'Pagar Aluguel' }).waitFor();
  }
  await conferirTela(a, '06-pagar-fixo-360');
  await Promise.all([a, b].map((p) => folha(p).getByRole('button', { name: 'Pagar', exact: true }).click()));
  await ate(async () => (await a.getByText('já foi lançado neste mês').count()) + (await b.getByText('já foi lançado neste mês').count()) === 1, 'um aviso de já pago');
  assert.equal(await saldo('Banco Casa'), antes - 120000);
  assert.equal((await ler('lancamentos')).length, 1);
  for (const p of [a, b]) { await p.keyboard.press('Escape'); await fechou(p); }
  await ate(async () => (await a.getByText('Atrasados de outros meses').count()) === 0, 'atrasado sumir');
});

teste('valor só do mês e daqui em diante', async () => {
  const mudar = async (valor, alcance) => {
    await abrir(a, 'Aluguel do apartamento');
    await folha(a).getByRole('button', { name: 'Mudar valor' }).click();
    const f = folha(a);
    await f.getByLabel('Valor', { exact: true }).tap();
    await a.waitForTimeout(50);
    await a.keyboard.type(valor);
    if (alcance) await f.getByRole('button', { name: /em diante/ }).click();
    await conferirTela(a, '07-mudar-valor-360');
    await f.getByRole('button', { name: 'Salvar' }).click();
    await fechou(a);
  };
  const proximo = () => a.getByRole('button', { name: 'Próximo mês' }).click();
  await mudar('125000', false);
  await a.getByRole('button', { name: /Aluguel.*1\.250,00/s }).waitFor();
  await proximo();
  await a.getByRole('button', { name: /Aluguel.*1\.200,00/s }).waitFor();
  await mudar('130000', true);
  await a.getByRole('button', { name: /Aluguel.*1\.300,00/s }).waitFor();
  await proximo();
  await a.getByRole('button', { name: /Aluguel.*1\.300,00/s }).waitFor();
  await a.getByRole('button', { name: /Streaming.*3 de 3/s }).waitFor();
  await proximo();
  await ate(async () => (await a.getByRole('button', { name: /Streaming/ }).count()) === 0, 'fixo com fim some depois da última parcela');
});

teste('excluir o pagamento devolve o fixo para pendente', async () => {
  await ir(a, 'inicio'); await ir(a, 'fixos');
  const antes = await saldo('Banco Casa');
  await abrir(a, 'Salário');
  await folha(a).getByRole('button', { name: 'Receber' }).click();
  await a.getByRole('heading', { name: 'Receber Salário' }).waitFor();
  await folha(a).getByRole('button', { name: 'Receber', exact: true }).click();
  await fechou(a);
  await ate(async () => await saldo('Banco Casa') === antes + 300000, 'receita no saldo');
  await a.getByRole('button', { name: /Salário.*Recebido/s }).click();
  await folha(a).getByRole('button', { name: 'Ver lançamento' }).click();
  await folha(a).getByText('Criado por').waitFor();
  await folha(a).getByRole('button', { name: 'Excluir' }).click();
  await a.getByText('volta a ficar pendente').waitFor();
  await folha(a).getByRole('button', { name: 'Excluir' }).click();
  await fechou(a);
  await a.getByRole('button', { name: /Salário.*Pendente/s }).waitFor();
  assert.equal(await saldo('Banco Casa'), antes);
});

teste('fixo no cartão entra sozinho na fatura, uma vez só', async () => {
  await ir(a, 'cartoes');
  await a.getByRole('button', { name: 'Criar cartão' }).click();
  let f = folha(a);
  await f.getByRole('button', { name: 'Casa', exact: true }).click();
  await f.getByLabel('Nome').fill('Cartão Roxo');
  await digitar(f.getByLabel('Limite'), '100000');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(a);
  f = await criar(a, { nome: 'Academia', valor: '9900', categoria: 'Saúde', dia: 1, origem: 'Cartão Roxo', classe: 'Cortável' });
  await salvarFixo(a, f);
  await ate(async () => (await ler('lancamentos')).some((l) => l.fixoId && l.cartaoId), 'lançamento automático');
  await new Promise((r) => setTimeout(r, 500));
  const autos = (await ler('lancamentos')).filter((l) => l.cartaoId);
  assert.equal(autos.length, 1);
  assert.equal(autos[0].automatico, true);
  const faturas = await ler('faturas');
  assert.equal(faturas.reduce((s, x) => s + x.total, 0), 9900);
  await a.getByRole('button', { name: /Academia.*Na fatura/s }).waitFor();
  if (diaDe(hoje()) < 31) {
    f = await criar(a, { nome: 'Seguro', valor: '5000', categoria: 'Transporte', dia: 31, origem: 'Cartão Roxo' });
    await salvarFixo(a, f);
    const cartao = (await ler('cartoes'))[0];
    const { faturaDaCompra } = await import('../../js/dominio/faturas.js');
    await ir(a, `fatura/${cartao.id}/${faturaDaCompra(cartao, `${mes}-28`)}`);
    if (mes.slice(5) !== '02') await a.getByRole('heading', { name: 'Fixos previstos' }).waitFor();
    await conferirTela(a, '08-fatura-previstos-360');
  }
});

teste('simulador não altera os dados', async () => {
  const antes = JSON.stringify(await ler('fixos'));
  await ir(a, 'simulador');
  const bloco = a.locator('.bloco').first();
  await bloco.getByText('hoje').first().waitFor();
  await a.getByText('Streaming').click();
  // Streaming: 40,00 por mês, só 3 parcelas no ano.
  await a.getByText(/Economia de R\$\s40,00 por mês e R\$\s120,00 por ano/).waitFor();
  await a.getByText('Academia').click();
  await a.getByText(/Economia de R\$\s139,00 por mês e R\$\s1\.308,00 por ano/).waitFor();
  await conferirTela(a, '09-simulador-360');
  assert.equal(JSON.stringify(await ler('fixos')), antes);
});

teste('encerrar mantém o histórico e fixo pago não é excluído', async () => {
  await ir(a, 'fixos');
  await abrir(a, 'Aluguel do apartamento');
  await conferirTela(a, '10-detalhe-fixo-360');
  await folha(a).getByRole('button', { name: 'Excluir' }).click();
  await a.getByText('Só é possível se nenhum mês').waitFor();
  await folha(a).getByRole('button', { name: 'Excluir' }).click();
  await a.getByText('já tem lançamentos').waitFor();
  await folha(a).getByRole('button', { name: 'Encerrar' }).click();
  await a.getByLabel('Encerrar a partir de').selectOption(mes);
  await folha(a).getByRole('button', { name: 'Encerrar' }).click();
  await fechou(a);
  await a.getByText('Encerrados (1)').waitFor();
  await a.getByRole('button', { name: 'Mês anterior' }).click();
  await a.getByRole('button', { name: /Aluguel.*Pago/s }).waitFor();
  assert.equal((await fixo('Aluguel do apartamento')).fim, somarMeses(mes, -1));
});

teste('console sem erros inesperados', semErrosNoConsole);
