// Exportar, importar e recalcular. Tudo aqui exige internet, porque precisa ler o banco inteiro.
import {
  db, collection, doc, getDocsFromServer, query, runTransaction, Timestamp, waitForPendingWrites, where, writeBatch,
} from './firebase.js';
import { estado, gravarLocal } from './estado.js';
import { Aviso } from './dados.js';
import { COLECOES_BACKUP, conferirBackup, gerarCsv } from './dominio/backup.js';
import { recalcular } from './dominio/lancamentos.js';

async function exigirSincronizado() {
  if (!navigator.onLine) throw new Aviso('Precisa de internet para isso. Conecte e tente de novo.');
  const demora = new Promise((_, falhar) => { setTimeout(() => falhar(new Aviso('Ainda há alterações sendo enviadas. Espere um pouco e tente de novo.')), 15000); });
  await Promise.race([waitForPendingWrites(db), demora]);
}

const lerTudo = async (nome) => (await getDocsFromServer(collection(db, nome))).docs;

// Datas do Firestore viram { "$data": milissegundos } no arquivo.
function paraArquivo(v) {
  if (v instanceof Timestamp) return { $data: v.toMillis() };
  if (Array.isArray(v)) return v.map(paraArquivo);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, paraArquivo(x)]));
  return v;
}
function doArquivo(v) {
  if (Array.isArray(v)) return v.map(doArquivo);
  if (v && typeof v === 'object') {
    if (Object.keys(v).length === 1 && Number.isSafeInteger(v.$data)) return Timestamp.fromMillis(v.$data);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, doArquivo(x)]));
  }
  return v;
}

function baixar(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function exportarBackup(prefixo = 'financeiro-backup') {
  await exigirSincronizado();
  const colecoes = {};
  for (const nome of COLECOES_BACKUP) colecoes[nome] = Object.fromEntries((await lerTudo(nome)).map((d) => [d.id, paraArquivo(d.data())]));
  const agora = new Date();
  const hora = agora.toTimeString().slice(0, 5).replace(':', 'h');
  baixar(`${prefixo}-${estado.hoje}-${hora}.json`, JSON.stringify({ app: 'financeiro', versao: 1, geradoEm: agora.toISOString(), colecoes }, null, 1), 'application/json');
  gravarLocal('ultimoBackup', estado.hoje);
}

/** periodo: { de, ate } em "AAAA-MM", ou null para tudo. */
export async function exportarCsv(periodo) {
  await exigirSincronizado();
  const base = collection(db, 'lancamentos');
  const snap = await getDocsFromServer(periodo ? query(base, where('mes', '>=', periodo.de), where('mes', '<=', periodo.ate)) : base);
  const nomes = Object.fromEntries(['usuarios', 'contas', 'cartoes', 'categorias'].map((c) => [c, Object.fromEntries(estado[c].map((x) => [x.id, x.nome]))]));
  baixar(`financeiro-lancamentos-${periodo ? (periodo.de === periodo.ate ? periodo.de : `${periodo.de}-a-${periodo.ate}`) : 'tudo'}.csv`, gerarCsv(snap.docs.map((d) => d.data()), nomes), 'text/csv;charset=utf-8');
  return snap.size;
}

/** Lê e confere o arquivo, sem gravar nada. */
export async function lerArquivoBackup(arquivo) {
  let dados;
  try { dados = JSON.parse(await arquivo.text()); } catch { throw new Aviso('Este arquivo não é um backup válido.'); }
  try { return conferirBackup(dados); } catch (e) { throw new Aviso(e.message); }
}

/** Substitui os dados do app pelos do backup. Antes, baixa uma cópia do que existe hoje. */
export async function importarBackup(novo, progresso) {
  await exigirSincronizado();
  progresso('Guardando uma cópia dos dados de agora…');
  await exportarBackup('financeiro-antes-de-importar');
  estado.importando = true;
  try {
    const passos = [];
    // Os fixos ficam por último: só depois deles o outro aparelho pode lançar algo sozinho.
    for (const nome of ['contas', 'cartoes', 'categorias', 'lancamentos', 'faturas', 'fixos', 'config', 'usuarios']) {
      const atuais = await lerTudo(nome);
      const existentes = new Set(atuais.map((d) => d.id));
      for (const [id, d] of Object.entries(novo[nome])) {
        if (nome === 'usuarios' && existentes.has(id)) continue; // mantém os nomes já escolhidos
        passos.push((l) => l.set(doc(db, nome, id), doArquivo(d)));
      }
      if (nome === 'usuarios' || nome === 'config') continue;
      for (const d of atuais) if (!Object.hasOwn(novo[nome], d.id)) passos.push((l) => l.delete(d.ref));
    }
    for (let i = 0; i < passos.length; i += 400) {
      progresso(`Gravando ${Math.min(i + 400, passos.length)} de ${passos.length}…`);
      const lote = writeBatch(db);
      for (const p of passos.slice(i, i + 400)) p(lote);
      try { await lote.commit(); } catch (e) {
        console.error(e);
        throw new Aviso('A importação parou no meio. Confira a internet e importe o mesmo arquivo de novo para terminar.');
      }
    }
  } finally { estado.importando = false; }
}

/**
 * Refaz saldos e faturas a partir de todos os lançamentos. Só grava se nada
 * tiver mudado desde a leitura; se alguém lançar no meio, lê de novo.
 */
export async function recalcularSaldos() {
  await exigirSincronizado();
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const contas = await lerTudo('contas');
    const faturas = await lerTudo('faturas');
    const lancamentos = (await lerTudo('lancamentos')).map((d) => d.data());
    const certo = recalcular(contas.map((d) => ({ ...d.data(), id: d.id })), lancamentos);
    const corrigidos = await runTransaction(db, async (t) => {
      const lidos = await Promise.all([...contas, ...faturas].map((d) => t.get(d.ref)));
      const mudou = lidos.some((d, i) => {
        const antes = [...contas, ...faturas][i].data();
        return !d.exists() || ['saldo', 'saldoInicial', 'total', 'pago'].some((k) => d.data()[k] !== antes[k]);
      });
      if (mudou) return null;
      let n = 0;
      for (const d of contas) if (d.data().saldo !== certo.saldos[d.id]) { t.update(d.ref, { saldo: certo.saldos[d.id] }); n++; }
      const vistas = new Set();
      for (const d of faturas) {
        vistas.add(d.id);
        const { total = 0, pago = 0 } = certo.faturas[d.id] || {};
        if (d.data().total !== total || d.data().pago !== pago) { t.update(d.ref, { total, pago }); n++; }
      }
      for (const [id, f] of Object.entries(certo.faturas)) if (!vistas.has(id)) { t.set(doc(db, 'faturas', id), f); n++; }
      return n;
    });
    if (corrigidos !== null) return corrigidos;
  }
  throw new Aviso('Há lançamentos sendo feitos agora no outro aparelho. Tente de novo em instantes.');
}
