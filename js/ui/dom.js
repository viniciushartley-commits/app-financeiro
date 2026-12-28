// Criação de elementos. Texto sempre entra como nó de texto, nunca como HTML.
export function h(tag, props = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'cor') el.style.setProperty('--cor', corSegura(v));
    else if (k === 'largura') el.style.width = `${v}%`;
    else if (k === 'altura') el.style.height = `${v}%`;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  return por(el, filhos);
}

function por(el, filhos) {
  for (const f of filhos.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : String(f));
  }
  return el;
}

export function trocar(el, ...filhos) {
  el.textContent = '';
  return por(el, filhos);
}

export const corSegura = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#8a9a97');

const NS = 'http://www.w3.org/2000/svg';
const ICONES = {
  casa: 'M4 11.5 12 5l8 6.5M6.5 10v9h11v-9M10 19v-5h4v5',
  lista: 'M8 6.5h12M8 12h12M8 17.5h12M4 6.5h.01M4 12h.01M4 17.5h.01',
  mais: 'M12 5v14M5 12h14',
  cartao: 'M3.5 7.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM3.5 10h17M7 15h3',
  fixos: 'M5 7.5h14v12H5zM5 11h14M8.5 5v4M15.5 5v4M9 15l2 2 4-3.5',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  fechar: 'M6 6l12 12M18 6 6 18',
  voltar: 'M15 5l-7 7 7 7',
  avancar: 'M9 5l7 7-7 7',
  busca: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
  alerta: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17h.01',
  nuvem: 'M7 18.5a4 4 0 0 1-.6-8A6 6 0 0 1 18 11.6a3.5 3.5 0 0 1-.5 6.9z',
  certo: 'M5 12.5l4.5 4.5L19 7.5',
  troca: 'M5 8.5h13M14.5 5 18 8.5 14.5 12M19 15.5H6M9.5 12 6 15.5 9.5 19',
  conta: 'M4 9.5 12 5l8 4.5M5 19.5h14M7 10v7M12 10v7M17 10v7',
  grafico: 'M4.5 19.5h15M7.5 16v-5M12 16V6M16.5 16v-7.5',
  olho: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  'olho-fechado': 'M4 4l16 16M9.9 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.6M6.3 7.4A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2',
  tesoura: 'M7 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM7 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 8.5 20 17M9 15.5 20 7',
};

export function icone(nome) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icone');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONES[nome]);
  svg.append(p);
  return svg;
}
