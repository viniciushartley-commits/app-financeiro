// Login, contas, lançamentos, tempo real, simultaneidade, uso sem internet e bloqueio.
import assert from 'node:assert/strict';
import {
  aparelho, ate, conferirTela, criarConta, digitar, entrar, fechou, folha, internet, INTRUSO, ir, lancar, ler, P1, P2, saldo, semErrosNoConsole, teste,
} from './apoio.mjs';

const g = {};

teste('login recusa senha errada e entra com a certa', async () => {
  g.a = await aparelho('A', { width: 360, height: 800 });
  await conferirTela(g.a, '01-entrar-360');
  await g.a.getByLabel('E-mail').fill(P1);
  await g.a.getByLabel('Senha', { exact: true }).fill('errada');
  await g.a.getByRole('button', { name: 'Entrar' }).click();
  await g.a.getByText('E-mail ou senha incorretos.').waitFor();
  assert.equal(await g.a.getByText(/cadastr(ar|e-se)|criar conta/i).count(), 0);
  await entrar(g.a, P1, 'Ana');
  g.b = await aparelho('B');
  await entrar(g.b, P2, 'Beto');
  await ate(async () => (await ler('categorias')).length === 32, 'categorias iniciais uma única vez');
  await ate(async () => (await ler('usuarios')).map((u) => u.nome).sort().join() === 'Ana,Beto', 'nomes salvos');
  await conferirTela(g.a, '02-inicio-vazio-360');
});

teste('esqueci a senha pede o link de troca', async () => {
  const x = await aparelho('X');
  await x.getByRole('button', { name: 'Esqueci a senha' }).click();
  await x.getByText('Digite seu e-mail acima').waitFor();
  await x.getByLabel('E-mail').fill(INTRUSO);
  await x.getByRole('button', { name: 'Esqueci a senha' }).click();
  await x.getByText('Se este e-mail tiver acesso').waitFor();
  const { oobCodes } = await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-financeiro/oobCodes', { headers: { authorization: 'Bearer owner' } })).json();
  assert.ok(oobCodes.some((c) => c.email === INTRUSO && c.requestType === 'PASSWORD_RESET'));
  await x.context().close();
});

teste('continua conectado ao recarregar', async () => {
  await g.a.reload();
  await g.a.getByText('Comece por uma conta').waitFor();
});

teste('contas nos dois espaços', async () => {
  await criarConta(g.a, { nome: 'Banco Casa', espaco: 'Casa', saldo: '100000' });
  await criarConta(g.a, { nome: 'Caixa Loja', espaco: 'Loja', tipo: 'Dinheiro', saldo: '50000' });
  await criarConta(g.a, { nome: 'Vermelha', espaco: 'Casa', saldo: '1000-' });
  await g.a.getByText('R$ 1.490,00').waitFor();
  await ate(async () => await saldo('Vermelha') === -1000, 'saldo inicial negativo');
  await conferirTela(g.a, '03-contas-360');
});

teste('um lança e o outro vê sem recarregar', async () => {
  await ir(g.b, 'lancamentos');
  await g.b.getByText('Nenhum lançamento neste mês').waitFor();
  await lancar(g.a, { espaco: 'Casa', valor: '2590', categoria: 'Mercado', origem: 'Banco Casa', obs: 'Feira <b>da</b> semana' });
  await g.b.getByText('Feira <b>da</b> semana').waitFor({ timeout: 5000 });
  await ate(async () => await saldo('Banco Casa') === 97410, 'saldo no servidor');
  await lancar(g.b, { tipo: 'Receita', espaco: 'Loja', valor: '30000', categoria: 'Vendas', origem: 'Caixa Loja' });
  await ir(g.a, 'inicio');
  await g.a.getByText('Vendas').waitFor();
  await conferirTela(g.a, '04-inicio-360');
  await conferirTela(g.b, '05-lancamentos-412');
});

teste('transferência da Loja para a Casa não conta como receita nem despesa', async () => {
  const total = (await ler('contas')).reduce((s, c) => s + c.saldo, 0);
  await g.a.locator('.botao-novo').click();
  const f = folha(g.a);
  await f.getByRole('button', { name: 'Transferência', exact: true }).click();
  await digitar(f.getByLabel('Valor', { exact: true }), '20000');
  const op = async (rotulo, nome) => f.getByLabel(rotulo).selectOption(await f.getByLabel(rotulo).locator('option', { hasText: nome }).getAttribute('value'));
  await op('Sai de', 'Caixa Loja');
  await op('Entra em', 'Banco Casa');
  await conferirTela(g.a, '06-transferencia-360');
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(g.a);
  await ate(async () => await saldo('Caixa Loja') === 60000 && await saldo('Banco Casa') === 117410, 'saldos da transferência');
  assert.equal((await ler('contas')).reduce((s, c) => s + c.saldo, 0), total);
  const mes = g.a.locator('.dupla');
  await ate(async () => /R\$\s300,00/.test(await mes.innerText()) && /R\$\s25,90/.test(await mes.innerText()), 'totais sem a transferência');
});

teste('lançamentos simultâneos mantêm o saldo correto', async () => {
  const antes = await saldo('Banco Casa');
  // Grava pela mesma função usada pela tela, ao mesmo tempo nos dois aparelhos.
  const rajada = (p, valor) => p.evaluate(async (v) => {
    const { criarLancamentos } = await import('./js/dados.js');
    const { estado } = await import('./js/estado.js');
    const conta = estado.contas.find((c) => c.nome === 'Banco Casa');
    for (let i = 0; i < 15; i++) {
      criarLancamentos([{ tipo: 'despesa', valor: v, data: estado.hoje, espaco: 'casa', categoriaId: 'casa_despesa_2', contaId: conta.id, cartaoId: null, faturaMes: null, obs: 'rajada' }]);
      await new Promise((r) => setTimeout(r, 5));
    }
  }, valor);
  await Promise.all([rajada(g.a, 101), rajada(g.b, 7)]);
  await ate(async () => (await ler('lancamentos')).filter((l) => l.obs === 'rajada').length === 30, '30 lançamentos');
  assert.equal(await saldo('Banco Casa'), antes - 15 * 108);
});

teste('dois editam e excluem o mesmo lançamento sem estragar o saldo', async () => {
  const antes = await saldo('Banco Casa');
  const editar = (p, valor) => p.evaluate(async (v) => {
    const { editarLancamento } = await import('./js/dados.js');
    const { estado } = await import('./js/estado.js');
    const l = [...estado.meses.values()].flat().find((x) => x.obs.startsWith('Feira'));
    await editarLancamento(l, { valor: v });
  }, valor);
  await Promise.all([editar(g.a, 3000), editar(g.b, 4000)]);
  const l = (await ler('lancamentos')).find((x) => x.obs.startsWith('Feira'));
  assert.ok([3000, 4000].includes(l.valor));
  assert.ok(l.alteradoPor);
  assert.equal(await saldo('Banco Casa'), antes + 2590 - l.valor);
  const excluir = (p) => p.evaluate(async () => {
    const { excluirLancamento } = await import('./js/dados.js');
    const { estado } = await import('./js/estado.js');
    await excluirLancamento([...estado.meses.values()].flat().find((x) => x.obs.startsWith('Feira')));
  });
  await Promise.all([excluir(g.a), excluir(g.b)]);
  assert.equal(await saldo('Banco Casa'), antes + 2590);
});

teste('sem internet: lança, avisa, sobrevive a recarregar e sincroniza depois', async () => {
  const antes = await saldo('Banco Casa');
  await ate(() => g.b.evaluate(async () => (await navigator.serviceWorker.ready) && Boolean(navigator.serviceWorker.controller)), 'service worker no controle');
  await internet(g.b, false);
  await g.b.getByText('Sem internet').waitFor();
  await lancar(g.b, { espaco: 'Casa', valor: '1234', categoria: 'Mercado', origem: 'Banco Casa', obs: 'Sem sinal' });
  await ir(g.b, 'lancamentos');
  await g.b.getByText('Sem sinal').waitFor();
  await g.b.getByText('a enviar').waitFor();
  await conferirTela(g.b, '07-sem-internet-412');
  assert.equal(await saldo('Banco Casa'), antes);
  await g.b.reload();
  await g.b.getByText('Sem sinal').waitFor();
  await g.b.getByText('a enviar').waitFor();
  await lancar(g.a, { espaco: 'Casa', valor: '500', categoria: 'Mercado', origem: 'Banco Casa' });
  await internet(g.b, true);
  await ate(async () => await saldo('Banco Casa') === antes - 1734, 'saldo depois de sincronizar', 40000);
  await ir(g.a, 'lancamentos');
  await g.a.getByText('Sem sinal').waitFor();
  await ate(async () => (await g.b.locator('.rede').isVisible()) === false, 'aviso de rede sumir', 40000);
});

teste('os dois excluem o mesmo item sem internet e o saldo volta uma vez só', async () => {
  const antes = await saldo('Banco Casa');
  await Promise.all([internet(g.a, false), internet(g.b, false)]);
  const excluir = (p) => p.evaluate(async () => {
    const { excluirLancamento } = await import('./js/dados.js');
    const { estado } = await import('./js/estado.js');
    await excluirLancamento([...estado.meses.values()].flat().find((x) => x.obs === 'Sem sinal'));
  });
  await excluir(g.a); await excluir(g.b);
  await Promise.all([internet(g.a, true), internet(g.b, true)]);
  await ate(async () => (await ler('lancamentos')).every((l) => l.obs !== 'Sem sinal'), 'exclusão chegar', 40000);
  await ate(async () => !(await g.a.locator('.rede').isVisible()) && !(await g.b.locator('.rede').isVisible()), 'filas vazias', 40000);
  assert.equal(await saldo('Banco Casa'), antes + 1234);
});

teste('editar, ajustar saldo, busca e filtros', async () => {
  await lancar(g.a, { espaco: 'Casa', valor: '4500', categoria: 'Transporte', origem: 'Banco Casa', obs: 'Combustível' });
  await ir(g.a, 'lancamentos');
  await g.a.getByLabel('Buscar').fill('combustivel');
  await ate(async () => await g.a.locator('main .item').count() === 1, 'busca sem acento');
  await g.a.locator('main .item').click();
  await conferirTela(g.a, '08-detalhe-360');
  await folha(g.a).getByRole('button', { name: 'Editar' }).click();
  await ate(async () => (await folha(g.a).getByRole('heading').innerText()) === 'Editar lançamento', 'abrir edição');
  await conferirTela(g.a, '09-editar-360');
  await folha(g.a).getByRole('button', { name: 'Saúde' }).click();
  await folha(g.a).getByRole('button', { name: 'Salvar' }).click();
  await fechou(g.a);
  await g.a.getByLabel('Buscar').fill('');
  await g.a.getByRole('button', { name: 'Filtros' }).click();
  await g.a.getByLabel('Todas as categorias').selectOption({ label: 'Saúde (Casa)' });
  await ate(async () => await g.a.locator('main .item').count() === 1, 'filtro de categoria');
  await conferirTela(g.a, '10-filtros-360');
  await g.a.getByRole('button', { name: 'Buscar nos últimos 12 meses' }).click();
  await g.a.getByText('como estava na hora da busca').waitFor();
  await g.a.getByRole('button', { name: 'Limpar filtros' }).click();
  await ir(g.a, 'contas');
  await g.a.getByRole('button', { name: /Vermelha/ }).click();
  await folha(g.a).getByRole('button', { name: 'Ajustar saldo' }).click();
  await ate(async () => (await folha(g.a).getByRole('heading').innerText()).startsWith('Ajustar'), 'abrir ajuste');
  await folha(g.a).getByRole('textbox', { name: 'Saldo real' }).tap();
  await g.a.waitForTimeout(50);
  await g.a.keyboard.type('2500'); // digitar por cima substitui o valor antigo, inclusive o sinal
  await folha(g.a).getByRole('button', { name: 'Ajustar', exact: true }).click();
  await fechou(g.a);
  assert.equal(await saldo('Vermelha'), 2500);
});

teste('conta com histórico não é apagada; sem uso é', async () => {
  await g.a.getByRole('button', { name: /Vermelha/ }).click();
  await folha(g.a).getByRole('button', { name: 'Excluir' }).click();
  await g.a.getByText('Só é possível se ela nunca tiver sido usada.').waitFor();
  await folha(g.a).getByRole('button', { name: 'Excluir' }).click();
  await g.a.getByText('já existe histórico').waitFor();
  await g.a.keyboard.press('Escape');
  await fechou(g.a);
  await criarConta(g.a, { nome: 'Temporária' , espaco: 'Casa' });
  await g.a.getByRole('button', { name: /Temporária/ }).click();
  await folha(g.a).getByRole('button', { name: 'Excluir' }).click();
  await g.a.getByText('Só é possível se ela nunca tiver sido usada.').waitFor();
  await folha(g.a).getByRole('button', { name: 'Excluir' }).click();
  await fechou(g.a);
  await ate(async () => await saldo('Temporária') === undefined, 'conta sem uso apagada');
});

teste('usuário não autorizado é bloqueado', async () => {
  const x = await aparelho('X');
  await entrar(x, INTRUSO);
  await x.getByText('Este login não tem acesso').waitFor();
  await conferirTela(x, '11-bloqueado-412');
  const erro = await x.evaluate(async () => {
    const { db, collection, getDocsFromServer } = await import('./js/firebase.js');
    return getDocsFromServer(collection(db, 'contas')).then(() => 'leu', (e) => e.code);
  });
  assert.equal(erro, 'permission-denied');
  await x.getByRole('button', { name: 'Sair' }).click();
  await x.getByRole('button', { name: 'Entrar' }).waitFor();
  await x.context().close();
});

teste('o navegador considera o app instalável', async () => {
  const cdp = await g.a.context().newCDPSession(g.a);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  // Janelas de teste são anônimas, e só isso impede a instalação aqui.
  assert.deepEqual(installabilityErrors.map((e) => e.errorId).filter((e) => e !== 'in-incognito'), []);
  const { errors, data } = await cdp.send('Page.getAppManifest');
  assert.deepEqual(errors, []);
  assert.equal(JSON.parse(data).lang, 'pt-BR');
  assert.equal(await g.a.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow, noarchive');
});

teste('trocar de espaço desfaz filtro que não existe nele', async () => {
  await ir(g.a, 'lancamentos?categoria=casa_despesa_1');
  await g.a.getByRole('button', { name: 'Filtros (1)' }).waitFor();
  await g.a.getByRole('button', { name: 'Loja', exact: true }).click();
  await g.a.getByRole('button', { name: 'Filtros', exact: true }).waitFor();
  await g.a.locator('main .item', { hasText: 'Vendas' }).waitFor();
});

teste('console sem erros inesperados', semErrosNoConsole);
