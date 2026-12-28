// Todas as gravações do app. Saldos mudam sempre com increment, no mesmo lote
// do lançamento, para que gravações simultâneas se somem em vez de se sobrescrever.
import {
  db, auth, doc, collection, writeBatch, runTransaction, increment, serverTimestamp, deleteField, FieldPath,
  query, where, limit, getDocsFromServer, getDocFromServer,
} from './firebase.js';
import { estado, emitir, achar } from './estado.js';
import { mesDe } from './dominio/datas.js';
import { compartilhada, diferenca, espacosDasContas } from './dominio/lancamentos.js';
import { idFatura, restanteFatura } from './dominio/faturas.js';
import { idLancFixo, valorEm, vaiNoCartao, dataEm, aLancarNoCartao } from './dominio/fixos.js';
import { faturaDaCompra } from './dominio/faturas.js';
import { camposPartes, partesDoFixo } from './dominio/partes.js';
import { categoriasIniciais } from './dominio/categorias.js';

/** Erro com mensagem pronta para mostrar na tela. */
export class Aviso extends Error {}

const ref = (colecao, id) => doc(db, colecao, id);
export const novoId = () => doc(collection(db, 'lancamentos')).id;
const uid = () => auth.currentUser.uid;
const criacao = () => ({ criadoPor: uid(), criadoEm: serverTimestamp(), alteradoPor: null, alteradoEm: null });
const alteracao = () => ({ alteradoPor: uid(), alteradoEm: serverTimestamp() });

export function traduzirErro(e) {
  if (e instanceof Aviso) return e.message;
  switch (e?.code) {
    case 'permission-denied': return 'O Firebase recusou: este login não tem permissão.';
    case 'unavailable': case 'deadline-exceeded': return 'Sem conexão com o servidor. Tente de novo quando a internet voltar.';
    case 'not-found': return 'Este item não existe mais. A outra pessoa pode ter excluído.';
    case 'aborted': case 'failed-precondition': return 'Houve outra alteração ao mesmo tempo. Tente de novo.';
    case 'resource-exhausted': return 'O limite diário do plano grátis acabou. Volta ao normal amanhã.';
    default: console.error(e); return 'Não deu certo. Tente de novo.';
  }
}

let aoErroTardio = () => {};
/** Chamado quando uma gravação já mostrada na tela é recusada depois pelo servidor. */
export const definirErroTardio = (fn) => { aoErroTardio = fn; };

// Lotes funcionam sem internet: aparecem na hora e são enviados depois. Por isso
// não esperamos a confirmação do servidor para seguir.
function enviar(lote) {
  estado.enviando++;
  emitir();
  lote.commit()
    .catch((e) => aoErroTardio(`Uma alteração não foi aceita e foi desfeita. ${traduzirErro(e)}`))
    .finally(() => { estado.enviando--; emitir(); });
}

/** Transação: exige internet e confere os dados no servidor antes de gravar. */
export async function comInternet(fn) {
  if (!navigator.onLine) throw new Aviso('Precisa de internet para isso. Conecte e tente de novo.');
  let relogio;
  const demora = new Promise((_, falhar) => {
    relogio = setTimeout(() => falhar(new Aviso('O servidor demorou a responder. Confira se a mudança apareceu antes de tentar de novo.')), 25000);
  });
  try { return await Promise.race([runTransaction(db, fn), demora]); } finally { clearTimeout(relogio); }
}

function aplicar(w, dif) {
  for (const [id, v] of Object.entries(dif.contas)) w.update(ref('contas', id), { saldo: increment(v) });
  for (const [id, f] of Object.entries(dif.faturas)) {
    w.set(ref('faturas', id), {
      cartaoId: f.cartaoId, mes: f.mes, total: increment(f.total), pago: increment(f.pago),
    }, { merge: true });
  }
}

/** Preenche os campos derivados usados nas consultas. */
function completar(l) {
  return { ...l, mes: mesDe(l.data), faturaId: l.cartaoId ? idFatura(l.cartaoId, l.faturaMes) : null };
}

// ---- Lançamentos ----
export async function buscarLancamento(id) {
  if (!navigator.onLine) throw new Aviso('Precisa de internet para abrir este lançamento.');
  const d = await getDocFromServer(ref('lancamentos', id));
  if (!d.exists()) throw new Aviso('Este lançamento não existe mais.');
  return { ...d.data(), id };
}

export function criarLancamentos(lista) {
  const lote = writeBatch(db);
  const prontos = lista.map(completar);
  for (const { id, ...l } of prontos) lote.set(ref('lancamentos', id || novoId()), { ...l, ...criacao() });
  aplicar(lote, diferenca([], prontos));
  enviar(lote);
}

export async function editarLancamento(antigo, novo) {
  const mudou = {};
  for (const [k, v] of Object.entries(completar({ ...antigo, ...novo }))) {
    const igual = Array.isArray(v) ? JSON.stringify(v) === JSON.stringify(antigo[k]) : v === (antigo[k] ?? (v === null ? null : undefined));
    if (!igual && !['id', 'criadoEm', 'alteradoEm'].includes(k)) mudou[k] = v;
  }
  if (!Object.keys(mudou).length) return;
  const r = ref('lancamentos', antigo.id);
  const gravar = (w, atual) => {
    aplicar(w, diferenca([atual], [completar({ ...atual, ...mudou })]));
    w.update(r, { ...mudou, ...alteracao() });
    if (atual.fixoId && 'valor' in mudou) w.update(ref('fixos', atual.fixoId), new FieldPath('meses', atual.fixoMes, 'valor'), mudou.valor);
  };
  if (!navigator.onLine) {
    const lote = writeBatch(db);
    gravar(lote, antigo);
    return enviar(lote);
  }
  // Com internet, a diferença é calculada sobre o valor que está no servidor.
  return comInternet(async (t) => {
    const d = await t.get(r);
    if (!d.exists()) throw new Aviso('Este lançamento já foi excluído pela outra pessoa.');
    gravar(t, d.data());
  });
}

/** Muda categoria e observação em todas as parcelas de uma compra. */
export function editarTodasParcelas(l, mudancas) {
  return comInternet(async (t) => {
    const docs = await lerParcelas(t, l);
    for (const d of docs) t.update(d.ref, { ...mudancas, ...alteracao() });
  });
}

async function lerParcelas(t, l) {
  const refs = [];
  for (let n = l.parcelaInicial; n <= l.parcelas; n++) refs.push(ref('lancamentos', idParcela(l.grupoId, n)));
  return (await Promise.all(refs.map((r) => t.get(r)))).filter((d) => d.exists());
}
export const idParcela = (grupoId, n) => `${grupoId}_${n}`;

export function fixoNoCartao(l) {
  const f = achar('fixos', l.fixoId);
  return f ? vaiNoCartao(f, l.fixoMes) : Boolean(l.cartaoId);
}

function desfazerFixo(w, l) {
  if (!l.fixoId) return;
  const campo = (nome) => new FieldPath('meses', l.fixoMes, nome);
  // No cartão o fixo entraria sozinho de novo, então o mês fica dispensado.
  if (fixoNoCartao(l)) w.update(ref('fixos', l.fixoId), campo('lancId'), deleteField(), campo('pulado'), true);
  else w.update(ref('fixos', l.fixoId), campo('lancId'), deleteField());
}

export async function excluirLancamento(l) {
  const r = ref('lancamentos', l.id);
  if (!navigator.onLine) {
    const lote = writeBatch(db);
    // O update falha se o documento não existir mais. Assim, se os dois excluírem
    // o mesmo item sem internet, o saldo não é devolvido duas vezes.
    lote.update(r, alteracao());
    lote.delete(r);
    aplicar(lote, diferenca([l], []));
    desfazerFixo(lote, l);
    return enviar(lote);
  }
  return comInternet(async (t) => {
    const d = await t.get(r);
    if (!d.exists()) return;
    aplicar(t, diferenca([d.data()], []));
    desfazerFixo(t, d.data());
    t.delete(r);
  });
}

/** Exclui todas as parcelas ou só as de faturas a partir de `desdeFatura`. */
export function excluirParcelas(l, desdeFatura = null) {
  return comInternet(async (t) => {
    const docs = (await lerParcelas(t, l)).filter((d) => !desdeFatura || d.data().faturaMes >= desdeFatura);
    aplicar(t, diferenca(docs.map((d) => d.data()), []));
    for (const d of docs) t.delete(d.ref);
  });
}

// ---- Cadastros simples (contas, cartões, categorias, fixos) ----
export function salvar(colecao, id, campos) {
  const lote = writeBatch(db);
  if (id) lote.update(ref(colecao, id), { ...campos, ...alteracao() });
  else lote.set(ref(colecao, novoId()), { ordem: Date.now(), ...campos, ...criacao() });
  enviar(lote);
}

export function salvarConta(conta, campos) {
  if (!conta) return salvar('contas', null, { ...campos, saldo: campos.saldoInicial, arquivada: false });
  const dif = campos.saldoInicial - conta.saldoInicial;
  return salvar('contas', conta.id, dif ? { ...campos, saldo: increment(dif) } : campos);
}

/** Grava um ajuste com a diferença entre o saldo real e o saldo do servidor. */
export function ajustarSaldo(conta, saldoReal, obs) {
  return comInternet(async (t) => {
    const d = await t.get(ref('contas', conta.id));
    if (!d.exists()) throw new Aviso('Esta conta não existe mais.');
    const valor = saldoReal - d.data().saldo;
    if (!valor) return;
    const l = completar({ tipo: 'ajuste', valor, data: estado.hoje, contaId: conta.id, espaco: conta.espaco, ...(compartilhada(conta) ? espacosDasContas(conta) : {}), obs });
    t.set(ref('lancamentos', novoId()), { ...l, ...criacao() });
    aplicar(t, diferenca([], [l]));
  });
}

/** Dinheiro que outra pessoa devolveu: entra na conta e não é receita. */
export function registrarRecebimento({ nome, valor, data, conta }) {
  criarLancamentos([{
    tipo: 'ajuste', valor, data, contaId: conta.id, espaco: conta.espaco, ...(compartilhada(conta) ? espacosDasContas(conta) : {}),
    obs: `Recebido de ${nome}`, recebidoDe: nome, deOutros: true,
  }]);
}

async function existe(colecao, campo, id) {
  return !(await getDocsFromServer(query(collection(db, colecao), where(campo, '==', id), limit(1)))).empty;
}

/** Só apaga conta ou cartão que nunca foi usado; senão, orienta a arquivar. */
export async function excluirSemHistorico(colecao, item) {
  if (!navigator.onLine) throw new Aviso('Precisa de internet para conferir o histórico antes de excluir.');
  const campos = colecao === 'contas'
    ? [['lancamentos', 'contaId'], ['lancamentos', 'contaDestinoId'], ['fixos', 'contaId']]
    : [['lancamentos', 'cartaoId'], ['fixos', 'cartaoId']];
  for (const [c, campo] of campos) {
    if (await existe(c, campo, item.id)) {
      throw new Aviso('Não dá para excluir: já existe histórico. Use "Arquivar" para esconder sem perder nada.');
    }
  }
  const lote = writeBatch(db);
  lote.delete(ref(colecao, item.id));
  enviar(lote);
}

// ---- Faturas ----
export function pagarFatura({ lancId, cartao, faturaMes, conta, valor, data, pagoVisto }) {
  return comInternet(async (t) => {
    const rl = ref('lancamentos', lancId);
    const [f, l] = [await t.get(ref('faturas', idFatura(cartao.id, faturaMes))), await t.get(rl)];
    if (l.exists()) return; // o mesmo pagamento já tinha chegado
    const fatura = f.exists() ? f.data() : { total: 0, pago: 0 };
    if ((fatura.pago || 0) !== pagoVisto) {
      throw new Aviso('Esta fatura acabou de receber outro pagamento. Confira o valor que falta antes de pagar.');
    }
    if (valor > restanteFatura(fatura)) throw new Aviso('O valor é maior do que falta pagar nesta fatura.');
    const novo = completar({
      tipo: 'pagamento', valor, data, contaId: conta.id, cartaoId: cartao.id, faturaMes,
      espaco: cartao.espaco, obs: '',
    });
    t.set(rl, { ...novo, ...criacao() });
    aplicar(t, diferenca([], [novo]));
  });
}

// ---- Fixos ----
/** Muda campos de um mês do fixo: { valor }, { pulado }. null apaga o campo. `gerais` vale para o fixo todo. */
export function mudarMesDoFixo(fixo, mes, campos, gerais = {}) {
  const lote = writeBatch(db);
  const args = Object.entries(campos)
    .flatMap(([k, v]) => [new FieldPath('meses', mes, k), v === null ? deleteField() : v])
    .concat(Object.entries(gerais).flat());
  lote.update(ref('fixos', fixo.id), 'alteradoPor', uid(), 'alteradoEm', serverTimestamp(), ...args);
  enviar(lote);
}

/** Paga (ou recebe) um fixo. O id fixo do lançamento e a transação impedem pagamento em dobro. */
export function pagarFixo(fixo, mes, { valor, data, conta }) {
  return lancarFixo(fixo.id, mes, (f) => ({ valor, data, contaId: conta.id, espaco: f.espaco }));
}

function lancarFixo(fixoId, mes, montar, automatico = false) {
  const rf = ref('fixos', fixoId);
  const id = idLancFixo(fixoId, mes);
  return comInternet(async (t) => {
    const d = await t.get(rf);
    if (!d.exists()) throw new Aviso('Este fixo não existe mais.');
    const f = d.data();
    if (f.meses?.[mes]?.lancId) {
      if (automatico) return;
      throw new Aviso('Este fixo já foi lançado neste mês, talvez pela outra pessoa.');
    }
    const dados = montar(f);
    if (!dados) return;
    const l = completar({
      tipo: f.tipo, categoriaId: f.categoriaId, obs: f.nome, fixoId, fixoMes: mes, automatico, ...dados,
      ...(f.tipo === 'despesa' && f.partes?.length ? camposPartes(partesDoFixo(f, dados.valor)) : {}),
    });
    t.set(ref('lancamentos', id), { ...l, ...criacao(), ...(automatico ? { criadoPor: f.criadoPor } : {}) });
    aplicar(t, diferenca([], [l]));
    t.update(rf, new FieldPath('meses', mes, 'lancId'), id,
      new FieldPath('meses', mes, 'valor'), l.valor, new FieldPath('meses', mes, 'pulado'), deleteField());
  });
}

let lancando = false;
const falhou = new Map(); // id -> quando pode tentar de novo
/** Coloca nas faturas os fixos de cartão cuja data já chegou. Pode rodar nos dois aparelhos. */
export async function lancarFixosDoCartao() {
  if (lancando || estado.importando || !navigator.onLine || !estado.servidor.has('fixos') || !estado.servidor.has('cartoes')) return;
  // A transação lê do servidor, então o cadastro feito agora precisa ter chegado lá.
  if (estado.enviando || estado.pendentes.has('fixos') || estado.pendentes.has('cartoes')) return;
  const lista = aLancarNoCartao(estado.fixos, estado.hoje).filter((o) => !(falhou.get(idLancFixo(o.fixo.id, o.mes)) > Date.now()));
  if (!lista.length) return;
  lancando = true;
  for (const o of lista) {
    try {
      await lancarFixo(o.fixo.id, o.mes, (f) => {
        const cartao = achar('cartoes', f.cartaoId);
        if (!cartao || !vaiNoCartao(f, o.mes) || f.meses?.[o.mes]?.pulado || (f.fim && o.mes > f.fim)) return null;
        const data = dataEm(f, o.mes);
        return {
          valor: valorEm(f, o.mes), data, cartaoId: cartao.id, faturaMes: faturaDaCompra(cartao, data), espaco: f.espaco,
        };
      }, true);
    } catch (e) {
      falhou.set(idLancFixo(o.fixo.id, o.mes), Date.now() + 60000);
      setTimeout(emitir, 61000);
      console.warn('Fixo não lançado agora:', e.code || e.message);
    }
  }
  lancando = false;
  emitir();
}

export async function excluirFixo(fixo) {
  await comInternet(async (t) => {
    const d = await t.get(ref('fixos', fixo.id));
    if (!d.exists()) return;
    if (Object.values(d.data().meses || {}).some((m) => m.lancId)) {
      throw new Aviso('Este fixo já tem lançamentos. Use "Encerrar" para parar sem apagar o histórico.');
    }
    t.delete(d.ref);
  });
}

// ---- Primeiro acesso ----
export function salvarNome(nome) {
  const lote = writeBatch(db);
  lote.set(ref('usuarios', uid()), { nome, ...alteracao() }, { merge: true });
  enviar(lote);
}

/** Cria as categorias iniciais uma única vez, mesmo com os dois entrando juntos. */
export function criarCategoriasIniciais() {
  return comInternet(async (t) => {
    const r = ref('config', 'app');
    if ((await t.get(r)).exists()) return;
    categoriasIniciais().forEach(({ id, ...c }, i) => t.set(ref('categorias', id), { ...c, ordem: i, arquivada: false, ...criacao() }));
    t.set(r, { versao: 1, criadoEm: serverTimestamp() });
  });
}
