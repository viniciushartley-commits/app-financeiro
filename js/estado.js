// Estado do app em memória, alimentado pelos ouvintes em tempo real do Firestore.
import { db, collection, query, where, onSnapshot } from './firebase.js';
import { hoje, mesDe } from './dominio/datas.js';
import { contaNoEspaco } from './dominio/lancamentos.js';

export const estado = {
  usuario: null,
  hoje: hoje(),
  espaco: lerLocal('espaco', 'tudo'),
  ocultar: lerLocal('ocultar', false), // valores escondidos neste aparelho
  usuarios: [], contas: [], cartoes: [], categorias: [], faturas: [], fixos: [], config: [],
  deOutros: [],            // despesas com parte de outras pessoas e o que elas já devolveram
  meses: new Map(),        // "AAAA-MM" -> lançamentos do mês
  carregado: new Set(),    // coleções que já responderam pelo menos uma vez
  servidor: new Set(),     // coleções já confirmadas pelo servidor
  pendentes: new Set(),    // coleções com gravação local ainda não enviada
  enviando: 0,             // lotes aguardando confirmação do servidor
  importando: false,
  online: navigator.onLine,
  erro: null,
};

export function lerLocal(chave, padrao) {
  try { return JSON.parse(localStorage.getItem(`fin.${chave}`)) ?? padrao; } catch { return padrao; }
}
export function gravarLocal(chave, valor) {
  try { localStorage.setItem(`fin.${chave}`, JSON.stringify(valor)); } catch { /* sem espaço: só perde a preferência */ }
}

const ouvintes = new Set();
let agendado = null;
export function observar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
export function emitir() {
  agendado ??= setTimeout(() => { agendado = null; for (const fn of [...ouvintes]) fn(); }, 20);
}

const COLECOES = ['usuarios', 'contas', 'cartoes', 'categorias', 'faturas', 'fixos', 'config'];
export const paraObjeto = (d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id });

let cancelar = [];
const mesesOuvidos = new Map(); // mês -> cancelar (em ordem de uso)

function aoFalhar(e) {
  console.warn('Leitura recusada:', e.code);
  estado.erro = e.code === 'permission-denied' ? 'sem-acesso' : e.code;
  emitir();
}

function marcar(nome, snap) {
  estado.carregado.add(nome);
  if (!snap.metadata.fromCache) estado.servidor.add(nome);
  if (snap.metadata.hasPendingWrites) estado.pendentes.add(nome); else estado.pendentes.delete(nome);
  emitir();
}

export function iniciarOuvintes() {
  for (const nome of COLECOES) {
    cancelar.push(onSnapshot(collection(db, nome), { includeMetadataChanges: true }, (snap) => {
      estado[nome] = snap.docs.map(paraObjeto);
      marcar(nome, snap);
    }, aoFalhar));
  }
  cancelar.push(onSnapshot(query(collection(db, 'lancamentos'), where('deOutros', '==', true)), (snap) => {
    estado.deOutros = snap.docs.map(paraObjeto);
    emitir();
  }, aoFalhar));
  ouvirMes(mesDe(estado.hoje));
}

/** Escuta um mês de lançamentos. Mantém no máximo três meses ligados ao mesmo tempo. */
export function ouvirMes(mes) {
  if (mesesOuvidos.has(mes)) {
    const c = mesesOuvidos.get(mes);
    mesesOuvidos.delete(mes);
    mesesOuvidos.set(mes, c);
    return;
  }
  const consulta = query(collection(db, 'lancamentos'), where('mes', '==', mes));
  mesesOuvidos.set(mes, onSnapshot(consulta, { includeMetadataChanges: true }, (snap) => {
    estado.meses.set(mes, snap.docs.map(paraObjeto));
    marcar('lancamentos', snap);
  }, aoFalhar));
  const atual = mesDe(estado.hoje);
  for (const [m, parar] of mesesOuvidos) {
    if (mesesOuvidos.size <= 3) break;
    if (m === atual || m === mes) continue;
    parar();
    mesesOuvidos.delete(m);
    estado.meses.delete(m);
  }
}

/** Escuta os itens de uma fatura enquanto a tela dela está aberta. */
export function ouvirFatura(id, fn) {
  return onSnapshot(query(collection(db, 'lancamentos'), where('faturaId', '==', id)),
    (snap) => fn(snap.docs.map(paraObjeto)), aoFalhar);
}

export function pararOuvintes() {
  for (const c of cancelar) c();
  for (const c of mesesOuvidos.values()) c();
  cancelar = [];
  mesesOuvidos.clear();
  estado.meses.clear();
  for (const n of [...COLECOES, 'deOutros']) estado[n] = [];
  for (const s of [estado.carregado, estado.servidor, estado.pendentes]) s.clear();
  estado.erro = null;
}

export const pronto = () => [...COLECOES, 'lancamentos'].every((n) => estado.carregado.has(n));

for (const evento of ['online', 'offline']) {
  addEventListener(evento, () => { estado.online = navigator.onLine; emitir(); });
}
// Virada do dia com o app aberto: atualiza "hoje" e passa a ouvir o mês novo.
function conferirDia() {
  const h = hoje();
  if (h === estado.hoje) return;
  estado.hoje = h;
  if (cancelar.length) ouvirMes(mesDe(h));
  emitir();
}
setInterval(conferirDia, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirDia(); });

// ---- Consultas prontas ----
export const doEspaco = (x, e = estado.espaco) => e === 'tudo' || x.espaco === e;
const porOrdem = (a, b) => (a.ordem ?? 1e15) - (b.ordem ?? 1e15) || a.nome.localeCompare(b.nome, 'pt-BR');
/** Contas que somam no saldo de um espaço (as compartilhadas entram nos dois). */
export const contasAtivas = (e = estado.espaco) => estado.contas.filter((c) => !c.arquivada && contaNoEspaco(c, e)).sort(porOrdem);
/** Contas para escolher: todas as ativas, com as do espaço na frente. */
export const contasParaEscolher = (e) => {
  const primeiro = contasAtivas(e);
  return [...primeiro, ...contasAtivas('tudo').filter((c) => !primeiro.includes(c))];
};
export const cartoesAtivos = (e) => estado.cartoes.filter((c) => !c.arquivada && doEspaco(c, e)).sort(porOrdem);
export const categoriasDe = (e, tipo) => estado.categorias
  .filter((c) => !c.arquivada && doEspaco(c, e) && (!tipo || c.tipo === tipo)).sort(porOrdem);
export const achar = (colecao, id) => estado[colecao].find((x) => x.id === id);
export const nomePessoa = (uid) => achar('usuarios', uid)?.nome || 'Alguém';
export const lancamentosDoMes = (mes) => estado.meses.get(mes) || [];
export const NOME_ESPACO = { casa: 'Casa', loja: 'Loja', ambos: 'Casa e Loja', tudo: 'Tudo' };
