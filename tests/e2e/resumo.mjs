// Tela inicial e gráficos com um cenário de vários meses montado direto no emulador.
import assert from 'node:assert/strict';
import { ate, casalPronto, conferirTela, fechou, folha, gravarDoc, ir, lancar, ler, semErrosNoConsole, teste } from './apoio.mjs';
import { hoje, mesDe, somarDias, somarMeses, dataNoMes, diaDe } from '../../js/dominio/datas.js';

let a; let b;
const h = hoje();
const mes = mesDe(h);
const T = (v) => ({ stringValue: v });
const N = (v) => ({ integerValue: String(v) });
const NULO = { nullValue: null };
const lanc = (id, campos) => gravarDoc(`lancamentos/${id}`, {
  tipo: T('despesa'), obs: T(''), espaco: T('casa'), cartaoId: NULO, faturaId: NULO, faturaMes: NULO, criadoPor: T('x'), alteradoPor: NULO,
  categoriaId: T('casa_despesa_1'), criadoEm: { timestampValue: '2026-01-01T12:00:00Z' }, ...campos,
}, []);

teste('monta o cenário e confere a tela inicial', async () => {
  ({ a, b } = await casalPronto());
  const casa = (await ler('contas')).find((c) => c.nome === 'Banco Casa').id;
  for (let i = 1; i <= 5; i++) {
    const m = somarMeses(mes, -i);
    await lanc(`r${i}`, { tipo: T('receita'), categoriaId: T('casa_receita_1'), valor: N(500000), data: T(dataNoMes(m, 5)), mes: T(m), contaId: T(casa) });
    for (let c = 1; c <= 8; c++) await lanc(`d${i}_${c}`, { categoriaId: T(`casa_despesa_${c}`), valor: N(10000 * c + i * 3000), data: T(dataNoMes(m, 10)), mes: T(m), contaId: T(casa) });
  }
  // Fixo atrasado e fatura fechada que vence em breve.
  const ontem = somarDias(h, -1);
  const mesFixo = mesDe(ontem);
  await gravarDoc('fixos/luz', {
    nome: T('Conta de luz'), tipo: T('despesa'), espaco: T('casa'), categoriaId: T('casa_despesa_5'), contaId: T(casa), cartaoId: NULO, dia: N(diaDe(ontem)),
    inicio: T(mesFixo), fim: T(mesFixo), classe: T('essencial'), parcelas: NULO, meses: { mapValue: { fields: {} } },
    valores: { arrayValue: { values: [{ mapValue: { fields: { desde: T(mesFixo), valor: N(18750) } } }] } },
  }, []);
  const vence = somarDias(h, 3);
  await gravarDoc('cartoes/k', {
    nome: T('Cartão Verde'), espaco: T('casa'), limite: N(300000), cor: T('#8fb35c'), arquivada: { booleanValue: false }, ordem: N(1),
    fechamento: N(diaDe(somarDias(h, -4))), vencimento: N(diaDe(vence)),
  }, []);
  await gravarDoc(`faturas/k_${mesDe(vence)}`, { cartaoId: T('k'), mes: T(mesDe(vence)), total: N(64000), pago: N(4000) }, []);
  for (const [cat, v] of [['Mercado', '35210'], ['Restaurante', '12000'], ['Transporte', '8000'], ['Moradia', '90000'], ['Saúde', '4590'], ['Lazer', '7000'], ['Roupas', '15000']]) {
    await lancar(a, { espaco: 'Casa', valor: v, categoria: cat, origem: 'Banco Casa' });
  }
  await ir(a, 'inicio');
  await a.getByText('Conta de luz').waitFor();
  await a.getByText('Fatura Cartão Verde').waitFor();
  await a.getByText('Atrasado', { exact: true }).waitFor();
  await a.getByText('Outras (2)').waitFor();
  const saldoCasa = 100000 - 171800 + 50000;
  const faturaNoMes = mesDe(vence) === mes ? 60000 : 0;
  const texto = (v) => new RegExp(((v < 0 ? '-' : '') + (Math.abs(v) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })).replace(/[.$]/g, '\\$&').replace(/\s/g, '\\s'));
  await a.locator('.previsao summary').getByText(texto(saldoCasa - 18750 - faturaNoMes)).waitFor();
  await a.locator('.previsao summary').click();
  await conferirTela(a, '01-inicio-360');
  await a.screenshot({ path: 'tests/e2e/saida/resumo/01-inicio-360-inteira.png', fullPage: true });
  await ir(b, 'inicio');
  await b.getByText('Conta de luz').waitFor();
  await conferirTela(b, '02-inicio-412');
  await b.getByRole('button', { name: 'Loja', exact: true }).click();
  await ate(async () => (await b.getByText('Conta de luz').count()) === 0, 'Loja não mostra fixo da Casa');
  await b.locator('.destaque').getByText(/R\$\s500,00/).waitFor();
});

teste('gráficos dos últimos seis meses', async () => {
  await ir(a, 'graficos');
  await a.locator('.colunas').waitFor();
  assert.equal(await a.locator('.colunas button').count(), 6);
  await a.locator('.colunas button').nth(2).click();
  await a.getByText(/R\$\s5\.000,00/).first().waitFor();
  await conferirTela(a, '03-graficos-360');
  await a.locator('.barra-cat').first().click();
  await a.getByRole('heading', { name: 'Lançamentos' }).waitFor();
  await ate(async () => await a.locator('main .item').count() === 1, 'lançamentos da categoria no mês escolhido');
  await conferirTela(a, '04-categoria-do-mes-360');
});

teste('todas as telas em 360x800 e 412x915, com nomes longos e valores altos', async () => {
  await gravarDoc('contas/longa', {
    nome: T('Conta conjunta para reserva de emergência'), tipo: T('digital'), espaco: T('casa'), cor: T('#d3ab4f'), arquivada: { booleanValue: false },
    saldo: N(1234567890), saldoInicial: N(1234567890), ordem: N(9),
  }, []);
  await gravarDoc('cartoes/longo', {
    nome: T('Cartão internacional com nome bem comprido'), espaco: T('loja'), limite: N(1234567890), cor: T('#a98be0'), arquivada: { booleanValue: false }, ordem: N(2),
    fechamento: N(31), vencimento: N(8),
  }, []);
  await gravarDoc('fixos/longo', {
    nome: T('Plano de saúde familiar com coparticipação'), tipo: T('despesa'), espaco: T('loja'), categoriaId: T('loja_despesa_12'), contaId: NULO, cartaoId: T('longo'), cartaoDesde: T(mes),
    dia: N(31), inicio: T(mes), fim: NULO, classe: T('cortavel'), parcelas: NULO, meses: { mapValue: { fields: {} } },
    valores: { arrayValue: { values: [{ mapValue: { fields: { desde: T(mes), valor: N(123456789) } } }] } },
  }, []);
  const conta = (await ler('contas')).find((c) => c.nome === 'Caixa Loja').id;
  await lanc('longo', { tipo: T('receita'), espaco: T('loja'), categoriaId: T('loja_receita_1'), valor: N(987654321), data: T(h), mes: T(mes), contaId: T(conta), obs: T('Pagamento-de-cliente-com-referência-enorme-sem-espaços-1234567890') });
  await b.getByRole('button', { name: 'Tudo', exact: true }).click();
  const rotas = ['inicio', 'lancamentos', 'cartoes', `fatura/longo/${somarMeses(mes, 1)}`, 'fixos', 'simulador', 'graficos', 'contas', 'categorias', 'ajustes'];
  await Promise.all([[a, '360'], [b, '412']].map(async ([p, largura]) => {
    await ir(p, 'contas');
    await p.getByText('Conta conjunta').waitFor();
    for (const [i, rota] of rotas.entries()) {
      await ir(p, rota);
      await p.locator('main > *').first().waitFor();
      if (rota === 'graficos') await p.locator('.colunas').waitFor();
      await p.waitForTimeout(150);
      await conferirTela(p, `tela-${String(i).padStart(2, '0')}-${rota.split('/')[0]}-${largura}`);
    }
    for (const [nome, abrir] of [['conta', () => ir(p, 'contas').then(() => p.locator('.item', { hasText: 'Conta conjunta' }).click())],
      ['fixo', () => ir(p, 'fixos').then(() => p.locator('.item', { hasText: 'Plano de saúde' }).click())],
      ['lancamento', () => ir(p, 'lancamentos').then(() => p.locator('.item', { hasText: 'Pagamento-de-cliente' }).click())],
      ['novo', () => p.locator('.botao-novo').click()]]) {
      await abrir();
      await folha(p).waitFor();
      await conferirTela(p, `painel-${nome}-${largura}`);
      await p.keyboard.press('Escape');
      await fechou(p);
    }
  }));
});

teste('ocultar valores esconde o dinheiro em todas as telas e continua ao reabrir', async () => {
  // Texto e rótulos de leitor de tela, fora dos campos em que se digita.
  const aparece = () => a.evaluate(() => {
    const area = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
    const textos = [area.textContent, ...[...area.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label'))];
    return textos.join('\n').match(/.{0,30}R\$\s-?\d.{0,12}/g) || [];
  });
  await ir(a, 'inicio');
  await a.locator('.destaque').getByText(/\d,\d\d/).waitFor();
  assert.ok((await aparece()).length > 5);
  await a.getByRole('button', { name: 'Ocultar valores' }).click();
  await a.locator('.destaque').getByText('••••').waitFor();
  await conferirTela(a, '05-oculto-360');
  await a.reload();
  await a.locator('.destaque').getByText('••••').waitFor();
  for (const rota of ['inicio', 'lancamentos', 'cartoes', 'todos-cartoes', `fatura/k/${mesDe(somarDias(h, 3))}`, `fatura/longo/${somarMeses(mes, 1)}`, 'pessoas', 'fixos', 'simulador', 'graficos', 'contas']) {
    await ir(a, rota);
    await a.locator('main > *').first().waitFor();
    if (rota === 'graficos') await a.locator('.colunas').waitFor();
    await a.waitForTimeout(150);
    assert.deepEqual(await aparece(), [], `valor à mostra em ${rota}`);
  }
  for (const [rota, item] of [['contas', 'Conta conjunta'], ['fixos', 'Plano de saúde'], ['lancamentos', 'Pagamento-de-cliente']]) {
    await ir(a, rota);
    await a.locator('.item', { hasText: item }).click();
    await folha(a).waitFor();
    assert.deepEqual(await aparece(), [], `valor à mostra no painel de ${item}`);
    await a.keyboard.press('Escape');
    await fechou(a);
  }
  // Ao lançar, o valor digitado aparece, mas o saldo das contas da lista não.
  await a.locator('.botao-novo').click();
  await folha(a).getByRole('button', { name: 'Transferência', exact: true }).click();
  assert.deepEqual(await aparece(), []);
  await folha(a).getByLabel('Valor', { exact: true }).fill('1234');
  assert.match(await folha(a).getByLabel('Valor', { exact: true }).inputValue(), /12,34/);
  await a.keyboard.press('Escape');
  await fechou(a);
  // É por aparelho: o outro continua vendo, e o botão traz os valores de volta.
  await ir(b, 'inicio');
  await b.locator('.destaque').getByText(/\d,\d\d/).waitFor();
  await ir(a, 'inicio');
  await a.getByRole('button', { name: 'Mostrar valores' }).click();
  await a.locator('.destaque').getByText(/\d,\d\d/).waitFor();
});

teste('console sem erros inesperados', semErrosNoConsole);
