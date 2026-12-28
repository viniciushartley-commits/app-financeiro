// Backup, importação, CSV, recalcular saldos, categorias, sair e versão nova do app.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  ate, casalPronto, conferirTela, criarConta, fechou, folha, gravarDoc, ir, lancar, ler, saldo, semErrosNoConsole, teste, trocarRaiz,
} from './apoio.mjs';

let a; let b; let arquivo;
const limpar = (l) => JSON.stringify(l.sort((x, y) => x.id.localeCompare(y.id)));

teste('exporta backup em JSON e lançamentos em CSV', async () => {
  ({ a, b } = await casalPronto());
  await lancar(a, { espaco: 'Casa', valor: '4590', categoria: 'Mercado', origem: 'Banco Casa', obs: 'Feira; "sábado"' });
  await lancar(b, { tipo: 'Receita', espaco: 'Loja', valor: '80000', categoria: 'Vendas', origem: 'Caixa Loja' });
  await ate(async () => (await ler('lancamentos')).length === 2, 'dois lançamentos');
  await ir(a, 'ajustes');
  await conferirTela(a, '01-ajustes-360');
  let [d] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: 'Exportar backup' }).click()]);
  assert.match(d.suggestedFilename(), /^financeiro-backup-\d{4}-\d{2}-\d{2}-\d{2}h\d{2}\.json$/);
  arquivo = join(mkdtempSync(join(tmpdir(), 'fin-')), 'backup.json');
  await d.saveAs(arquivo);
  const j = JSON.parse(readFileSync(arquivo, 'utf8'));
  assert.equal(Object.keys(j.colecoes.lancamentos).length, 2);
  assert.ok(Object.values(j.colecoes.lancamentos)[0].criadoEm.$data > 0);
  [d] = await Promise.all([a.waitForEvent('download'), a.getByRole('button', { name: 'Baixar CSV' }).click()]);
  const csv = readFileSync(await d.path(), 'utf8');
  assert.match(csv, /;Despesa;"Feira; ""sábado""";Mercado;Casa;Banco Casa;/);
  assert.match(csv, /;45,90;0,00;45,90;Ana;/);
});

teste('recalcular corrige saldo e fatura errados', async () => {
  const conta = (await ler('contas')).find((c) => c.nome === 'Banco Casa');
  await gravarDoc(`contas/${conta.id}`, { saldo: { integerValue: '1' } }, ['saldo']);
  await a.getByRole('button', { name: 'Recalcular saldos' }).click();
  await a.getByText('1 valor corrigido.').waitFor();
  assert.equal(await saldo('Banco Casa'), 100000 - 4590);
  await a.getByRole('button', { name: 'Recalcular saldos' }).click();
  await a.getByText('nenhum saldo precisou de correção').waitFor();
});

teste('recalcular durante lançamentos simultâneos não perde nada', async () => {
  const antes = await saldo('Banco Casa');
  await Promise.all([
    b.evaluate(async () => {
      const { criarLancamentos } = await import('./js/dados.js');
      const { estado } = await import('./js/estado.js');
      const conta = estado.contas.find((c) => c.nome === 'Banco Casa');
      for (let i = 0; i < 12; i++) {
        criarLancamentos([{ tipo: 'despesa', valor: 100, data: estado.hoje, espaco: 'casa', categoriaId: 'casa_despesa_2', contaId: conta.id, cartaoId: null, faturaMes: null, obs: 'junto' }]);
        await new Promise((r) => setTimeout(r, 30));
      }
    }),
    a.evaluate(async () => { const { recalcularSaldos } = await import('./js/backup.js'); await recalcularSaldos().catch(() => {}); }),
  ]);
  await ate(async () => (await ler('lancamentos')).filter((l) => l.obs === 'junto').length === 12, 'doze lançamentos');
  assert.equal(await saldo('Banco Casa'), antes - 1200);
});

teste('importar exige confirmação e substitui tudo nos dois aparelhos', async () => {
  await criarConta(b, { nome: 'Depois do backup', espaco: 'Casa' });
  await ate(async () => (await ler('contas')).length === 3, 'conta nova');
  await ir(a, 'ajustes');
  const escolher = (p) => a.getByLabel('Arquivo de backup').setInputFiles(p);
  const ruim = join(tmpdir(), `ruim-${process.pid}.json`);
  writeFileSync(ruim, '{"app":"outro"}');
  await escolher(ruim);
  await a.getByText('não é um backup deste app').waitFor();
  await escolher(arquivo);
  await a.getByText('Substituir os dados?').waitFor();
  await conferirTela(a, '02-importar-360');
  await folha(a).getByRole('button', { name: 'Substituir tudo' }).click();
  await a.getByText('Digite SUBSTITUIR para confirmar.').waitFor();
  assert.equal((await ler('contas')).length, 3);
  await folha(a).getByLabel('Para confirmar').fill('substituir');
  const [d] = await Promise.all([a.waitForEvent('download'), folha(a).getByRole('button', { name: 'Substituir tudo' }).click()]);
  assert.match(d.suggestedFilename(), /antes-de-importar/);
  await fechou(a);
  await ate(async () => (await ler('contas')).length === 2 && (await ler('lancamentos')).length === 2, 'dados do backup');
  assert.equal(await saldo('Banco Casa'), 95410);
  await ir(b, 'contas');
  await ate(async () => (await b.getByText('Depois do backup').count()) === 0, 'outro aparelho atualizado');
  const j = JSON.parse(readFileSync(arquivo, 'utf8'));
  assert.deepEqual(Object.keys(j.colecoes.lancamentos).sort(), (await ler('lancamentos')).map((l) => l.id).sort());
  assert.ok(limpar(await ler('categorias')).includes('Mercado'));
});

teste('categorias podem ser criadas e arquivadas', async () => {
  await ir(b, 'categorias');
  await conferirTela(b, '03-categorias-412');
  await b.getByRole('button', { name: 'Nova categoria' }).click();
  await folha(b).getByLabel('Nome').fill('Jardim');
  await conferirTela(b, '04-nova-categoria-412');
  await folha(b).getByRole('button', { name: 'Salvar' }).click();
  await fechou(b);
  await b.getByRole('button', { name: /Jardim/ }).click();
  await folha(b).getByRole('button', { name: 'Arquivar' }).click();
  await b.getByText('Ela some dos novos lançamentos').waitFor();
  await folha(b).getByRole('button', { name: 'Arquivar' }).click();
  await fechou(b);
  await ate(async () => (await ler('categorias')).find((c) => c.nome === 'Jardim')?.arquivada === true, 'categoria arquivada');
});

teste('versão nova: avisa, atualiza e não fica presa no cache antigo', async () => {
  const p = a;
  await ate(() => p.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'service worker no controle');
  const nova = mkdtempSync(join(tmpdir(), 'fin-versao-'));
  for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'icons', 'js', 'vendor']) cpSync(f, join(nova, f), { recursive: true });
  const tela = join(nova, 'js/telas/ajustes.js');
  writeFileSync(tela, readFileSync(tela, 'utf8').replace("titulo: 'Ajustes'", "titulo: 'Ajustes novos'"));
  execFileSync(process.execPath, [resolve('tools/versao.mjs')], { cwd: nova });
  trocarRaiz(nova);
  await ir(p, 'ajustes');
  await p.getByRole('button', { name: 'Procurar versão nova' }).click();
  await p.getByText('Há uma versão nova do app.').waitFor();
  await conferirTela(p, '05-versao-nova-360');
  assert.equal(await p.getByRole('heading', { name: 'Ajustes novos' }).count(), 0);
  await p.getByRole('button', { name: 'Atualizar', exact: true }).click();
  await p.getByRole('heading', { name: 'Ajustes novos' }).waitFor();
  const caches = await p.evaluate(() => caches.keys());
  assert.equal(caches.filter((k) => k.startsWith('financeiro-')).length, 1);
  trocarRaiz(process.cwd());
});

teste('sair apaga a cópia local do aparelho', async () => {
  await ir(b, 'ajustes');
  await b.getByRole('button', { name: 'Sair' }).click();
  await folha(b).getByRole('button', { name: 'Sair', exact: true }).click();
  await b.getByLabel('E-mail').waitFor();
  await ate(() => b.evaluate(async () => (await indexedDB.databases()).every((d) => !d.name.startsWith('firestore/'))
    && !Object.keys(localStorage).some((k) => k.startsWith('fin.'))), 'cópia local apagada');
});

teste('console sem erros inesperados', semErrosNoConsole);
