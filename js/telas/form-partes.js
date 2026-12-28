// Parte de outras pessoas em uma despesa ou em um fixo.
import { h, trocar } from '../ui/dom.js';
import { campo, campoDinheiro, chave, seletor } from '../ui/componentes.js';
import { estado } from '../estado.js';
import { Aviso } from '../dados.js';
import { dividir, formatar } from '../dominio/dinheiro.js';
import { chaveNome, somaPartes } from '../dominio/partes.js';

/** Nomes já usados, para sugerir e não criar a mesma pessoa duas vezes. */
function nomesConhecidos() {
  const nomes = new Map();
  const por = (n) => { if (n && !nomes.has(chaveNome(n))) nomes.set(chaveNome(n), n); };
  for (const x of [...estado.deOutros, ...estado.fixos]) { por(x.recebidoDe); (x.partes || []).forEach((p) => por(p.nome)); }
  return nomes;
}

/** total(): valor em centavos do que está sendo dividido. */
export function escolhaPartes(atuais, total) {
  const conhecidos = nomesConhecidos();
  const sugestoes = h('datalist', { id: 'nomes-de-outros' }, [...conhecidos.values()].map((n) => h('option', { value: n })));
  let igual = 0; // dividido por igual entre quantas pessoas; 0 = valores digitados
  const linhas = [];
  const caixa = h('div', { class: 'pilha' });
  const resumo = h('small', { 'aria-live': 'polite' });
  const cota = () => { const v = total(); return igual && v ? dividir(v, igual).pop() : 0; };

  function linha(p = {}) {
    const nome = h('input', { maxlength: '40', value: p.nome || '', autocomplete: 'off', list: 'nomes-de-outros', placeholder: 'Nome', 'aria-label': 'Nome da pessoa' });
    const valor = campoDinheiro({ valor: p.valor ?? cota(), rotulo: 'Parte da pessoa', aoMudar: () => { igual = 0; divisao.value = '0'; pintarResumo(); } });
    return { nome, valor };
  }
  function pintarResumo() {
    const v = total();
    const deles = linhas.reduce((s, l) => s + l.valor.centavos, 0);
    resumo.textContent = !v ? '' : deles > v ? 'As partes passam do valor total.' : `Sua parte: ${formatar(v - deles)} de ${formatar(v)}.`;
  }
  function pintar() {
    trocar(caixa,
      campo('Como dividir', divisao, 'Conte você também.'),
      linhas.map((l) => h('div', { class: 'lado-a-lado' }, l.nome, l.valor)),
      h('div', { class: 'lado-a-lado' },
        h('button', { type: 'button', class: 'botao mini', onclick: () => { linhas.push(linha()); pintar(); linhas.at(-1).nome.focus(); } }, 'Mais uma pessoa'),
        linhas.length > 1 && h('button', { type: 'button', class: 'botao mini', onclick: () => { linhas.pop(); pintar(); } }, 'Tirar a última')),
      resumo, sugestoes);
    pintarResumo();
  }
  const divisao = seletor([{ valor: 0, rotulo: 'Digitar o valor de cada um' },
    ...Array.from({ length: 9 }, (_, i) => ({ valor: i + 2, rotulo: `Por igual entre ${i + 2} pessoas` }))], 0, (v) => { igual = Number(v); el.recalcular(); });
  const ligado = chave('Tem parte de outra pessoa', atuais?.length > 0, (v) => {
    caixa.hidden = !v;
    if (v && !linhas.length) { linhas.push(linha()); pintar(); }
  }, 'Fica na fatura, mas vira débito dela e não gasto seu.');
  const el = h('div', { class: 'pilha' }, ligado, caixa);
  linhas.push(...(atuais || []).map(linha));
  caixa.hidden = !linhas.length;
  if (linhas.length) pintar();

  el.recalcular = () => {
    if (igual) for (const l of linhas) l.valor.centavos = cota();
    pintarResumo();
  };
  /** Devolve as partes conferidas, ou uma lista vazia se não houver. */
  el.conferir = () => {
    if (!ligado.entrada.checked) return [];
    const partes = linhas.map((l) => ({ nome: l.nome.value.trim().replace(/\s+/g, ' '), valor: l.valor.centavos }))
      .filter((p) => p.nome || (p.valor && !igual))
      .map((p) => ({ ...p, nome: conhecidos.get(chaveNome(p.nome)) || p.nome }));
    if (!partes.length || partes.some((p) => !p.nome)) throw new Aviso('Diga o nome de quem é a outra parte.');
    if (partes.some((p) => !p.valor)) throw new Aviso('Digite o valor da parte de cada pessoa.');
    if (new Set(partes.map((p) => chaveNome(p.nome))).size < partes.length) throw new Aviso('A mesma pessoa aparece duas vezes.');
    if (igual && partes.length > igual) throw new Aviso(`São mais nomes do que as ${igual} pessoas da divisão.`);
    if (somaPartes({ partes }) > total()) throw new Aviso('As partes das outras pessoas passam do valor total.');
    return partes;
  };
  return el;
}
