import { h, trocar, icone } from './dom.js';
import { formatar, lerDigitos } from '../dominio/dinheiro.js';
import { nomeMes, somarMeses } from '../dominio/datas.js';
import { traduzirErro } from '../dados.js';
import { emitir, estado, gravarLocal } from '../estado.js';

let areaAvisos;
/** Mensagem curta no rodapé. tipo: 'ok' | 'erro' */
export function avisar(texto, tipo = 'ok') {
  areaAvisos ??= document.getElementById('avisos');
  // Um <dialog> aberto cobre a página inteira, então o aviso vai para dentro dele.
  const abertos = document.querySelectorAll('dialog[open]');
  (abertos[abertos.length - 1] || document.body).append(areaAvisos);
  const el = h('div', { class: `aviso ${tipo}`, role: tipo === 'erro' ? 'alert' : 'status' },
    icone(tipo === 'erro' ? 'alerta' : 'certo'), h('span', {}, texto));
  trocar(areaAvisos, el);
  setTimeout(() => el.remove(), tipo === 'erro' ? 7000 : 2800);
}

/** Abre um painel que sobe do rodapé. O botão voltar do Android também fecha (dialog nativo). */
export function abrirFolha(titulo, montar, { aoFechar } = {}) {
  const corpo = h('div', { class: 'folha-corpo' });
  const d = h('dialog', { class: 'folha', 'aria-label': titulo });
  const fechar = () => d.open && d.close();
  d.append(h('header', { class: 'folha-topo' }, h('h2', {}, titulo),
    h('button', { class: 'botao-icone', type: 'button', 'aria-label': 'Fechar', onclick: fechar }, icone('fechar'))), corpo);
  d.addEventListener('close', () => {
    if (areaAvisos && d.contains(areaAvisos)) document.body.append(areaAvisos);
    d.remove();
    aoFechar?.();
  });
  d.addEventListener('mousedown', (e) => { if (e.target === d) fechar(); });
  document.body.append(d);
  trocar(corpo, montar(fechar));
  d.showModal();
  return fechar;
}

/** Pergunta com botões. Resolve com o valor escolhido, ou null se cancelar. */
export function perguntar(titulo, texto, opcoes) {
  return new Promise((resolver) => {
    let resposta = null;
    abrirFolha(titulo, (fechar) => [
      ...[texto].flat().map((t) => h('p', { class: 'texto-suave' }, t)),
      h('div', { class: 'pilha' },
        opcoes.map((o) => h('button', {
          type: 'button', class: `botao ${o.perigo ? 'perigo' : 'primario'}`,
          onclick: () => { resposta = o.valor; fechar(); },
        }, o.rotulo)),
        h('button', { type: 'button', class: 'botao', onclick: fechar }, 'Cancelar')),
    ], { aoFechar: () => resolver(resposta) });
  });
}
export const confirmar = async (titulo, texto, rotulo, perigo = true) =>
  (await perguntar(titulo, texto, [{ rotulo, valor: true, perigo }])) === true;

/** Executa uma ação travando o botão e mostrando o erro de forma clara. */
export async function executar(botao, acao) {
  if (botao?.disabled) return false;
  const texto = botao?.textContent;
  if (botao) { botao.disabled = true; botao.textContent = 'Aguarde…'; }
  try {
    await acao();
    return true;
  } catch (e) {
    avisar(traduzirErro(e), 'erro');
    return false;
  } finally {
    if (botao) { botao.disabled = false; botao.textContent = texto; }
  }
}

let contador = 0;
export function campo(rotulo, controle, dica) {
  controle.id ||= `campo-${++contador}`;
  return h('div', { class: 'campo' }, h('label', { for: controle.id }, rotulo), controle, dica && h('small', {}, dica));
}

/** Campo de dinheiro: digite só os números, os dois últimos são os centavos. */
export function campoDinheiro({ valor = 0, negativo = false, opcional = false, grande = false, rotulo = 'Valor', aoMudar } = {}) {
  let centavos = Math.abs(valor);
  let sinal = valor < 0 ? -1 : 1;
  const el = h('input', { class: grande ? 'dinheiro grande' : 'dinheiro', inputmode: 'numeric', autocomplete: 'off', 'aria-label': rotulo });
  // Opcional: sem valor, o campo fica em branco em vez de mostrar R$ 0,00.
  const escrito = (v) => (opcional && !v ? '' : formatar(v));
  if (opcional) el.placeholder = 'Em branco';
  const mostrar = () => { el.value = escrito(centavos * sinal); el.setSelectionRange(el.value.length, el.value.length); };
  el.addEventListener('input', (e) => {
    if (negativo && e.data === '-') sinal = -sinal;
    centavos = lerDigitos(el.value);
    if (!centavos && e.inputType === 'deleteContentBackward') sinal = 1;
    mostrar();
    aoMudar?.(centavos * sinal);
  });
  // Ao tocar no campo tudo fica selecionado: digitar substitui o valor antigo.
  el.addEventListener('focus', () => {
    const antes = el.value;
    setTimeout(() => { if (document.activeElement === el && el.value === antes && centavos) el.select(); });
  });
  el.addEventListener('beforeinput', () => {
    if (el.value && el.selectionStart === 0 && el.selectionEnd === el.value.length) sinal = 1;
  });
  el.value = escrito(valor);
  Object.defineProperty(el, 'centavos', {
    get: () => centavos * sinal || 0,
    set: (v) => { centavos = Math.abs(v); sinal = v < 0 ? -1 : 1; el.value = escrito(v); },
  });
  if (!negativo) return el;
  // O teclado numérico do celular não tem o sinal de menos, então há um botão.
  const inverter = h('button', {
    type: 'button', class: 'botao', 'aria-label': 'Trocar entre positivo e negativo',
    onclick: () => { sinal = -sinal; mostrar(); aoMudar?.(centavos * sinal); },
  }, '+/−');
  const caixa = h('div', { class: 'linha-campo' }, el, inverter);
  Object.defineProperty(caixa, 'centavos', { get: () => el.centavos, set: (v) => { el.centavos = v; } });
  caixa.entrada = el;
  return caixa;
}

/** Botões de escolha única. opcoes: [{ valor, rotulo, icone?, cor? }] */
export function escolha(opcoes, atual, aoEscolher, { classe = 'segmentos', rotulo } = {}) {
  const el = h('div', { class: classe, role: 'group', 'aria-label': rotulo });
  const pintar = () => {
    for (const b of el.children) b.setAttribute('aria-pressed', String(b.dataset.valor === String(el.valor)));
  };
  el.valor = atual;
  el.append(...opcoes.map((o) => h('button', {
    type: 'button', 'data-valor': String(o.valor), cor: o.cor,
    onclick: () => { el.valor = o.valor; pintar(); aoEscolher?.(o.valor); },
  }, o.icone && h('span', { class: 'emoji', 'aria-hidden': 'true' }, o.icone), o.cor && h('i', { class: 'ponto', cor: o.cor }), h('span', {}, o.rotulo))));
  pintar();
  return el;
}

export function seletor(opcoes, atual, aoMudar) {
  const el = h('select', { onchange: () => aoMudar?.(el.value) }, opcoes.map((o) => (o.grupo
    ? h('optgroup', { label: o.grupo }, o.opcoes.map((x) => h('option', { value: x.valor }, x.rotulo)))
    : h('option', { value: o.valor }, o.rotulo))));
  if (atual !== undefined && atual !== null) el.value = atual;
  return el;
}

export function chave(rotulo, ligado, aoMudar, dica) {
  const entrada = h('input', { type: 'checkbox', role: 'switch', checked: Boolean(ligado), onchange: () => aoMudar?.(entrada.checked) });
  const el = h('label', { class: 'chave' }, h('span', { class: 'chave-texto' }, h('span', {}, rotulo), dica && h('small', {}, dica)), entrada, h('i', { 'aria-hidden': 'true' }));
  el.entrada = entrada;
  return el;
}

export function navegadorMes(mes, aoMudar) {
  return h('div', { class: 'nav-mes' },
    h('button', { type: 'button', class: 'botao-icone', 'aria-label': 'Mês anterior', onclick: () => aoMudar(somarMeses(mes, -1)) }, icone('voltar')),
    h('strong', {}, nomeMes(mes)),
    h('button', { type: 'button', class: 'botao-icone', 'aria-label': 'Próximo mês', onclick: () => aoMudar(somarMeses(mes, 1)) }, icone('avancar')));
}

export function vazio(titulo, texto, rotuloBotao, acao) {
  return h('div', { class: 'vazio' }, h('strong', {}, titulo), h('p', {}, texto),
    rotuloBotao && h('button', { type: 'button', class: 'botao primario', onclick: acao }, rotuloBotao));
}

/** Texto de um valor em tela de consulta: respeita o botão de ocultar valores. */
export const exibir = (v) => (estado.ocultar ? 'R$\u00a0••••' : formatar(v));
// Com os valores ocultos, o vermelho de saldo negativo também some.
export const dinheiro = (v, classe = '') => h('span', { class: `valor ${estado.ocultar && classe === 'negativo' ? '' : classe}` }, exibir(v));

/** Olho que oculta ou mostra os valores em todas as telas deste aparelho. O do topo some quando a tela tem o seu. */
export function botaoOlho() {
  const el = h('button', { type: 'button', class: 'botao-icone olho', onclick: () => {
    estado.ocultar = !estado.ocultar;
    gravarLocal('ocultar', estado.ocultar);
    el.pintar();
    emitir();
  } });
  el.pintar = () => {
    el.setAttribute('aria-label', estado.ocultar ? 'Mostrar valores' : 'Ocultar valores');
    trocar(el, icone(estado.ocultar ? 'olho-fechado' : 'olho'));
  };
  el.pintar();
  return el;
}

/** Valor principal da tela com o olho ao lado. */
export const comOlho = (...valor) => h('div', { class: 'com-olho' }, valor, botaoOlho());

export function cartaoTela(titulo, acao, ...filhos) {
  return h('section', { class: 'bloco' },
    titulo && h('div', { class: 'bloco-topo' }, h('h2', {}, titulo), acao), filhos);
}
export const ligacao = (texto, destino) => h('a', { class: 'ligacao', href: destino }, texto);

export const CORES = ['#4fb095', '#5b9bd5', '#a98be0', '#d98cb3', '#dd8a6c', '#d3ab4f', '#8fb35c', '#8a9a97'];
export const escolhaCor = (atual) => {
  const NOMES = ['Verde', 'Azul', 'Roxo', 'Rosa', 'Laranja', 'Amarelo', 'Oliva', 'Cinza'];
  const el = h('div', { class: 'cores', role: 'group', 'aria-label': 'Cor' });
  el.valor = CORES.includes(atual) ? atual : CORES[0];
  const pintar = () => { for (const b of el.children) b.setAttribute('aria-pressed', String(b.dataset.valor === el.valor)); };
  el.append(...CORES.map((c, i) => h('button', { type: 'button', cor: c, 'data-valor': c, 'aria-label': NOMES[i], onclick: () => { el.valor = c; pintar(); } })));
  pintar();
  return el;
};
