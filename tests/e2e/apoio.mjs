// Apoio dos testes de ponta a ponta: servidor, navegadores e atalhos de tela.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { servir } from '../../tools/servidor.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
// Cada grupo de testes roda em um processo, com porta e banco fictício próprios.
export const PORTA = Number(process.env.PORTA || 5051);
export const PROJETO = `demo-financeiro-${PORTA}`;
export const URL_APP = `http://127.0.0.1:${PORTA}/app-financeiro/`;
export const SAIDA = `tests/e2e/saida/${process.env.GRUPO || 'avulso'}`;
export const SENHA = 'senha-ficticia-123';
export const [P1, P2, INTRUSO] = ['pessoa1@example.com', 'pessoa2@example.com', 'intruso@example.com'];
mkdirSync(SAIDA, { recursive: true });

const REST = `http://127.0.0.1:8080/v1/projects/${PROJETO}/databases/(default)/documents`;
const DONO = { authorization: 'Bearer owner', 'content-type': 'application/json' };

export async function criarUsuarios() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Rode com: npm run test:e2e (só no emulador)');
  for (const email of [P1, P2, INTRUSO]) {
    // Se o usuário fictício já existir no emulador, a resposta é 400 e seguimos com ele.
    await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: SENHA, returnSecureToken: true }),
    });
  }
}
export async function limparBanco() {
  const r = await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJETO}/databases/(default)/documents`, { method: 'DELETE' });
  assert.equal(r.status, 200);
}

const valor = (v) => {
  if ('integerValue' in v) return Number(v.integerValue);
  if ('mapValue' in v) return campos(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(valor);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
};
const campos = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, valor(v)]));

/** Lê uma coleção direto do emulador, sem passar pelo app. */
export async function ler(colecao) {
  const r = await (await fetch(`${REST}/${colecao}?pageSize=1000`, { headers: DONO })).json();
  return (r.documents || []).map((d) => ({ id: d.name.split('/').pop(), ...campos(d.fields || {}) }));
}
/** Grava campos em um documento do emulador, para montar cenários. */
export async function gravarDoc(caminho, fields, mascara) {
  const q = mascara.map((m) => `updateMask.fieldPaths=${encodeURIComponent(m)}`).join('&');
  const r = await fetch(`${REST}/${caminho}?${q}`, { method: 'PATCH', headers: DONO, body: JSON.stringify({ fields }) });
  assert.equal(r.status, 200, await r.text());
}

export async function ate(fn, texto, limite = 15000) {
  const fim = Date.now() + limite;
  let ultimo;
  while (Date.now() < fim) {
    try { ultimo = await fn(); if (ultimo) return ultimo; } catch (e) { ultimo = e; }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Não aconteceu a tempo: ${texto} (último: ${ultimo})`);
}

export const errosConsole = [];
export const pedidosDeFora = [];
let navegador; let servidor;
let raiz = process.cwd();
/** Passa a servir outra pasta, para simular a publicação de uma versão nova. */
export const trocarRaiz = (r) => { raiz = r; };
export async function abrirTudo() {
  servidor = await servir(() => raiz, PORTA);
  navegador = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
}
/** Dois aparelhos já conectados, com uma conta em cada espaço. */
export async function casalPronto() {
  const a = await aparelho('A', { width: 360, height: 800 });
  await entrar(a, P1, 'Ana');
  const b = await aparelho('B');
  await entrar(b, P2, 'Beto');
  await ate(async () => (await ler('categorias')).length === 32, 'categorias iniciais');
  await criarConta(a, { nome: 'Banco Casa', espaco: 'Casa', saldo: '100000' });
  await criarConta(a, { nome: 'Caixa Loja', espaco: 'Loja', saldo: '50000' });
  await b.locator('.destaque').getByText(/R\$\s1\.500,00/).waitFor();
  return { a, b };
}
export async function fecharTudo() { await navegador?.close(); servidor?.close(); }

export async function aparelho(nome, viewport = { width: 412, height: 915 }, opcoes = {}) {
  const contexto = await navegador.newContext({
    viewport, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true, reducedMotion: 'reduce', ...opcoes,
  });
  const p = await contexto.newPage();
  p.setDefaultTimeout(7000);
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errosConsole.push({ nome, offline: Boolean(contexto.jaFicouSemInternet), texto: m.text(), url: m.location().url }); });
  p.on('pageerror', (e) => errosConsole.push({ nome, texto: `pageerror: ${e.stack || e.message}` }));
  // O SDK só procura esta imagem do Google para testar a conexão quando a internet cai.
  await contexto.route(/www\.google\.com/, (r) => r.abort());
  contexto.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1') && !/^(data|blob):|cleardot\.gif/.test(r.url())) pedidosDeFora.push(r.url()); });
  await p.goto(URL_APP);
  return p;
}
export async function internet(p, ligada) {
  if (!ligada) p.context().jaFicouSemInternet = true;
  await p.context().setOffline(!ligada);
}

export async function entrar(p, email, nome) {
  await p.getByLabel('E-mail').fill(email);
  await p.getByLabel('Senha', { exact: true }).fill(SENHA);
  await p.getByRole('button', { name: 'Entrar' }).click();
  if (nome) {
    await p.getByLabel('Nome ou apelido').fill(nome);
    await p.getByRole('button', { name: 'Continuar' }).click();
    await p.getByRole('button', { name: 'Novo lançamento' }).first().waitFor();
  }
}

export const folha = (p) => p.locator('dialog[open]').last();
export const ir = async (p, rota) => { await p.evaluate((r) => { location.hash = `#/${r}`; }, rota); };
export async function digitar(campo, texto) { await campo.click(); await campo.press('End'); await campo.pressSequentially(texto); }
export async function fechou(p) { await ate(async () => (await p.locator('dialog[open]').count()) === 0, 'painel fechar'); }

export async function criarConta(p, { nome, tipo = 'Conta corrente', espaco, saldo = '' }) {
  await ir(p, 'contas');
  await p.getByRole('button', { name: /Nova conta|Criar conta/ }).click();
  const f = folha(p);
  if (espaco) await f.getByRole('button', { name: espaco, exact: true }).click();
  await f.getByLabel('Nome').fill(nome);
  await f.getByLabel('Tipo').selectOption({ label: tipo });
  if (saldo) await digitar(f.getByLabel('Saldo inicial'), saldo);
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(p);
}

/** Lança pelo botão +, como uma pessoa faria. */
export async function lancar(p, { tipo, espaco, valor: v, categoria, origem, de, para, obs, parcelas, modo, atual, estorno, fatura }) {
  await p.locator('.botao-novo').click();
  const f = folha(p);
  if (tipo) await f.getByRole('button', { name: tipo, exact: true }).click();
  if (espaco) await f.getByRole('button', { name: espaco, exact: true }).click();
  await digitar(f.getByLabel('Valor', { exact: true }), v);
  if (categoria && !await f.getByRole('button', { name: categoria }).count()) await f.getByRole('button', { name: 'Ver todas' }).click();
  if (categoria) await f.getByRole('group', { name: 'Categoria' }).getByRole('button', { name: categoria }).click();
  if (origem) await f.getByRole('button', { name: origem }).click();
  if (de) await f.getByLabel('Sai de').selectOption({ label: de });
  if (para) await f.getByLabel('Entra em').selectOption({ label: para });
  if (estorno) await f.getByText('É um estorno').click();
  if (parcelas) await f.getByLabel('Parcelas').selectOption(String(parcelas));
  if (modo) await f.getByRole('button', { name: modo }).click();
  if (atual) { await f.getByText('Compra já em andamento').click(); await f.getByLabel('Próxima parcela a lançar').selectOption(String(atual)); }
  if (fatura) await f.getByLabel(/^Fatura/).selectOption(fatura);
  if (obs) await f.getByLabel('Observação').fill(obs);
  await f.getByRole('button', { name: 'Salvar' }).click();
  await fechou(p);
}

/** Procura texto cortado, conteúdo mais largo que a tela e botões pequenos demais. */
export async function conferirTela(p, nome) {
  const problemas = await p.evaluate(() => {
    const r = [];
    const largura = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > largura) r.push(`rolagem lateral: ${document.documentElement.scrollWidth} > ${largura}`);
    const area = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
    for (const el of area.querySelectorAll('*')) {
      if (el.closest('svg, select, #avisos') || !el.getClientRects().length) continue;
      const c = el.getBoundingClientRect();
      const texto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (texto) {
        // Mede o texto de verdade e compara com a caixa visível mais próxima.
        const faixa = document.createRange();
        faixa.selectNodeContents(el);
        const t = faixa.getBoundingClientRect();
        const caixa = (el.closest('button, .botao, .etiqueta, .bloco, .folha-corpo') || document.body).getBoundingClientRect();
        if (t.right > Math.min(largura, caixa.right) + 1 || t.left < Math.max(0, caixa.left) - 1) r.push(`texto fora da caixa: "${el.textContent.slice(0, 40)}"`);
      }
      if (texto && el.scrollWidth > el.clientWidth + 1 && el.clientWidth && getComputedStyle(el).overflow !== 'visible') r.push(`texto cortado: "${el.textContent.slice(0, 60)}"`);
      if (el.matches('button, a.botao, .barra a') && c.height < 34) r.push(`alvo pequeno (${Math.round(c.height)}px): "${el.textContent.slice(0, 40)}"`);
    }
    // Vizinhos na mesma linha não podem ficar um por cima do outro.
    for (const linha of area.querySelectorAll('.conta-linha, .item, .bloco-topo, .topo-linha, .chave, .nav-mes')) {
      if (!linha.getClientRects().length) continue;
      const caixas = [...linha.children].filter((x) => x.getClientRects().length && getComputedStyle(x).position !== 'absolute').map((x) => {
        const f = document.createRange();
        f.selectNodeContents(x);
        return x.childNodes.length ? f.getBoundingClientRect() : x.getBoundingClientRect();
      });
      for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) {
        const [m, n] = [caixas[i], caixas[j]];
        if (Math.min(m.right, n.right) - Math.max(m.left, n.left) > 1 && Math.min(m.bottom, n.bottom) - Math.max(m.top, n.top) > 1) r.push(`sobreposição: "${linha.textContent.slice(0, 60)}"`);
      }
    }
    const lapis = document.createElement('canvas').getContext('2d');
    for (const el of area.querySelectorAll('select')) {
      if (!el.getClientRects().length) continue;
      const e = getComputedStyle(el);
      lapis.font = e.font;
      const texto = el.selectedOptions[0]?.textContent || '';
      if (lapis.measureText(texto).width > el.clientWidth - parseFloat(e.paddingLeft) - parseFloat(e.paddingRight)) r.push(`seleção cortada: "${texto}"`);
    }
    return r;
  });
  await p.screenshot({ path: `${SAIDA}/${nome}.png` });
  assert.deepEqual(problemas, [], `Problemas de tela em ${nome}`);
}

export const saldo = async (nome) => (await ler('contas')).find((c) => c.nome === nome)?.saldo;

export function semErrosNoConsole() {
  // Falhas de rede são esperadas só quando o teste desliga a internet, e a recusa
  // de leitura só no login intruso; a senha errada gera um 400 proposital. Quando os
  // dois mexem no mesmo item, o SDK registra a disputa da transação e tenta de novo.
  const graves = errosConsole.filter((e) => !/cleardot\.gif/.test(e.url || '')
    && !(e.nome === 'X' && /permission-denied|insufficient permissions/i.test(e.texto))
    && !(/status of 400/.test(e.texto) && /signInWithPassword/.test(e.url))
    && !(/status of 400/.test(e.texto) && /documents:commit/.test(e.url))
    && !/RPC 'Commit'.*"code":"(failed-precondition|aborted)"/.test(e.texto)
    && !(e.offline && /ERR_INTERNET_DISCONNECTED|ERR_NETWORK|Could not reach Cloud Firestore|transport errored/.test(e.texto)));
  assert.deepEqual(graves, []);
  // Nenhum teste pode falar com o projeto real nem com outro site.
  assert.deepEqual(pedidosDeFora, []);
}

const lista = [];
export const teste = (nome, fn) => lista.push({ nome, fn });
export async function rodar() {
  let falhas = 0;
  for (const { nome, fn } of lista) {
    const t = Date.now();
    try { await fn(); console.log(`ok    ${nome} (${Date.now() - t} ms)`); } catch (e) {
      falhas++;
      console.log(`FALHA ${nome}\n      ${String(e.stack || e).split('\n').slice(0, 14).join('\n      ')}`);
      if (navegador) {
        let i = 0;
        for (const c of navegador.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${SAIDA}/falha-${i++}.png` }).catch(() => {});
      }
      if (!process.env.CONTINUAR) break;
    }
  }
  console.log(falhas ? `\n${falhas} falha(s)` : `\nTodos os ${lista.length} testes passaram`);
  return falhas;
}
