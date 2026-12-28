import { h, trocar, icone } from './ui/dom.js';
import { avisar, escolha } from './ui/componentes.js';
import { auth, onAuthStateChanged } from './firebase.js';
import { estado, achar, emitir, gravarLocal, iniciarOuvintes, observar, pararOuvintes, pronto } from './estado.js';
import { criarCategoriasIniciais, definirErroTardio, lancarFixosDoCartao, traduzirErro } from './dados.js';
import { sair } from './sessao.js';
import { iniciarPwa } from './pwa.js';
import { telaEntrar, telaNome, telaSemAcesso } from './telas/entrar.js';
import { abrirLancamento } from './telas/form-lancamento.js';
import inicio from './telas/inicio.js';
import lancamentos from './telas/lancamentos.js';
import contas from './telas/contas.js';
import cartoes from './telas/cartoes.js';
import fatura from './telas/fatura.js';
import todosCartoes from './telas/todos-cartoes.js';
import pessoas from './telas/pessoas.js';
import fixos from './telas/fixos.js';
import simulador from './telas/simulador.js';
import graficos from './telas/graficos.js';
import categorias from './telas/categorias.js';
import ajustes from './telas/ajustes.js';

const ROTAS = { inicio, lancamentos, contas, cartoes, fatura, 'todos-cartoes': todosCartoes, pessoas, fixos, simulador, graficos, categorias, ajustes };
const BARRA = [['inicio', 'Início', 'casa'], ['lancamentos', 'Lançamentos', 'lista'], null, ['cartoes', 'Cartões', 'cartao'], ['fixos', 'Fixos', 'fixos']];

const raiz = document.getElementById('app');
let modo = null;      // o que está na tela: abrindo, entrar, nome, bloqueado ou app
let atualizarTela = null;
let desmontar = null;
let partes = null;

// ---- Moldura: topo, conteúdo e barra ----
function montarMoldura() {
  const titulo = h('h1', {});
  const rede = h('span', { class: 'rede', hidden: true, role: 'status' });
  const voltar = h('a', { class: 'botao-icone', 'aria-label': 'Voltar', hidden: true }, icone('voltar'));
  const olho = h('button', { type: 'button', class: 'botao-icone', onclick: () => {
    estado.ocultar = !estado.ocultar;
    gravarLocal('ocultar', estado.ocultar);
    pintarOlho();
    emitir();
  } });
  const pintarOlho = () => {
    olho.setAttribute('aria-label', estado.ocultar ? 'Mostrar valores' : 'Ocultar valores');
    trocar(olho, icone(estado.ocultar ? 'olho-fechado' : 'olho'));
  };
  pintarOlho();
  const espacos = escolha([{ valor: 'casa', rotulo: 'Casa' }, { valor: 'loja', rotulo: 'Loja' }, { valor: 'tudo', rotulo: 'Tudo' }], estado.espaco,
    (v) => { estado.espaco = v; gravarLocal('espaco', v); emitir(); }, { rotulo: 'Espaço' });
  const conteudo = h('main', {});
  const links = BARRA.map((b) => (b
    ? h('a', { href: `#/${b[0]}` }, icone(b[2]), b[1])
    : h('button', { type: 'button', class: 'botao-novo', 'aria-label': 'Novo lançamento', onclick: () => abrirLancamento() }, icone('mais'))));
  trocar(raiz,
    h('header', { class: 'topo' }, h('div', { class: 'topo-linha' }, voltar, titulo, rede, olho,
      h('a', { class: 'botao-icone', href: '#/ajustes', 'aria-label': 'Ajustes' }, icone('ajustes'))), espacos),
    conteudo, h('nav', { class: 'barra', 'aria-label': 'Principal' }, links));
  partes = { titulo, rede, voltar, espacos, conteudo, links };
}

function abrirRota() {
  if (modo !== 'app') return;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  const [caminho, busca = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [nome, ...args] = caminho.split('/').map(decodeURIComponent);
  if (nome === 'novo') { history.replaceState(null, '', '#/inicio'); abrirRota(); abrirLancamento(); return; }
  const tela = ROTAS[nome] || inicio;
  desmontar?.();
  desmontar = null;
  trocar(partes.conteudo);
  partes.titulo.textContent = tela.titulo;
  partes.voltar.hidden = !tela.voltar;
  if (tela.voltar) partes.voltar.href = tela.voltar;
  partes.espacos.hidden = !tela.espaco;
  const ativo = tela.barra || (ROTAS[nome] ? nome : 'inicio');
  BARRA.forEach((b, i) => { if (b) partes.links[i].toggleAttribute('aria-current', b[0] === ativo); });
  scrollTo(0, 0);
  atualizarTela = tela.montar(partes.conteudo, new URLSearchParams(busca), args, {
    aoSair: (fn) => { desmontar = fn; }, titulo: (t) => { partes.titulo.textContent = t; },
  });
  atualizarTela();
}

function pintarRede() {
  const falta = estado.enviando > 0 || estado.pendentes.size > 0;
  const { rede } = partes;
  rede.hidden = estado.online && !falta;
  rede.classList.toggle('fora', !estado.online);
  const texto = !estado.online ? (falta ? 'Sem internet · a enviar' : 'Sem internet') : 'Enviando alterações';
  if (rede.title === texto) return;
  rede.title = texto;
  rede.setAttribute('aria-label', texto);
  trocar(rede, icone(estado.online ? 'nuvem' : 'alerta'), !estado.online && texto);
}

// ---- Decide o que mostrar ----
let semeando = false;
function decidir() {
  let novo;
  if (estado.erro && estado.erro !== 'sem-acesso') {
    const texto = traduzirErro({ code: estado.erro });
    estado.erro = null;
    if (modo === 'app') avisar(texto, 'erro');
    else {
      modo = 'erro';
      trocar(raiz, h('div', { class: 'carregando' }, h('p', {}, texto), h('button', { type: 'button', class: 'botao primario', onclick: () => location.reload() }, 'Tentar de novo')));
    }
  }
  if (modo === 'erro') return;
  if (!estado.usuario) novo = 'entrar';
  else if (estado.erro === 'sem-acesso') novo = 'bloqueado';
  else if (modo === 'app') novo = 'app';
  else if (!pronto()) novo = 'abrindo';
  else if (achar('usuarios', estado.usuario.uid)?.nome) novo = 'app';
  else novo = estado.servidor.has('usuarios') ? 'nome' : 'abrindo';

  if (novo !== modo) {
    modo = novo;
    atualizarTela = null;
    if (novo === 'entrar') telaEntrar(raiz);
    else if (novo === 'bloqueado') { pararMantendoErro(); telaSemAcesso(raiz, sair); }
    else if (novo === 'nome') telaNome(raiz);
    else if (novo === 'abrindo') {
      trocar(raiz, h('div', { class: 'carregando' }, h('i', {}), h('p', {}, 'Buscando seus dados…')));
      setTimeout(() => {
        if (modo === 'abrindo' && !navigator.onLine) trocar(raiz, h('div', { class: 'carregando' }, h('p', {}, 'Sem internet. A primeira abertura neste aparelho precisa de conexão.')));
      }, 4000);
    } else { montarMoldura(); abrirRota(); }
  } else atualizarTela?.();

  if (modo === 'app') {
    pintarRede();
    if (estado.servidor.has('config') && !estado.config.length && !semeando && navigator.onLine) {
      semeando = true;
      criarCategoriasIniciais().catch((e) => avisar(traduzirErro(e), 'erro')).finally(() => { semeando = false; });
    }
    lancarFixosDoCartao();
  }
}
function pararMantendoErro() { pararOuvintes(); estado.erro = 'sem-acesso'; }

// Se chegar uma atualização com o dedo na tela, espera soltar: redesenhar no
// meio do toque faria o botão perder o clique.
let tocando = false;
let adiado = false;
const soltar = () => setTimeout(() => { tocando = false; if (adiado) { adiado = false; redesenhar(); } }, 60);
addEventListener('pointerdown', () => { tocando = true; }, true);
addEventListener('pointerup', soltar, true);
addEventListener('pointercancel', soltar, true);

function redesenhar() {
  if (tocando && modo === 'app') { adiado = true; pintarRede(); return; }
  decidir();
}

definirErroTardio((texto) => avisar(texto, 'erro'));
observar(redesenhar);
addEventListener('hashchange', abrirRota);
onAuthStateChanged(auth, (u) => {
  if (estado.usuario && !u) pararOuvintes();
  const mudou = u?.uid !== estado.usuario?.uid;
  estado.usuario = u;
  if (u && mudou) iniciarOuvintes();
  decidir();
});
iniciarPwa();
