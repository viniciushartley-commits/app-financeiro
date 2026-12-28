// Service worker e aviso de versão nova.
import { h, trocar } from './ui/dom.js';

let registro = null;
let recarregar = false;
let convite = null;

function mostrarAviso(sw) {
  let caixa = document.querySelector('.versao-nova');
  if (!caixa) document.body.append(caixa = h('div', { class: 'versao-nova', role: 'status' }));
  trocar(caixa, h('span', {}, 'Há uma versão nova do app.'), h('button', {
    type: 'button', class: 'botao primario mini',
    onclick: () => { recarregar = true; sw.postMessage('atualizar'); },
  }, 'Atualizar'));
}

export async function iniciarPwa() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e; });
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recarregar) location.reload(); });
  try {
    registro = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  } catch (e) { console.warn('Uso sem internet indisponível:', e.message); return; }
  const vigiar = (sw) => {
    const ver = () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) mostrarAviso(sw); };
    ver();
    sw.addEventListener('statechange', ver);
  };
  if (registro.waiting) vigiar(registro.waiting);
  if (registro.installing) vigiar(registro.installing);
  registro.addEventListener('updatefound', () => vigiar(registro.installing));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) procurarVersao(); });
  setInterval(procurarVersao, 60 * 60 * 1000);
}

let ultima = Date.now();
export async function procurarVersao(forcar = false) {
  if (!registro || (!forcar && Date.now() - ultima < 10 * 60 * 1000)) return false;
  ultima = Date.now();
  try { await registro.update(); } catch { return false; }
  return Boolean(registro.waiting || registro.installing);
}

export async function versaoInstalada() {
  const nome = (await caches.keys()).filter((k) => k.startsWith('financeiro-')).sort().pop();
  return nome ? nome.replace('financeiro-', '') : 'sem cache';
}

export const podeInstalar = () => Boolean(convite);
export async function instalar() { await convite?.prompt(); convite = null; }
