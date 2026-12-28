// Gráficos simples em HTML, com valores sempre escritos ao lado das barras.
import { h } from './dom.js';
import { dinheiro } from './componentes.js';
import { formatar } from '../dominio/dinheiro.js';
import { mesCurto, nomeMes } from '../dominio/datas.js';

/** Barras horizontais por categoria. itens: [{ nome, icone, valor, href }] */
export function barrasCategoria(itens) {
  const maior = Math.max(...itens.map((i) => i.valor), 1);
  const total = itens.reduce((s, i) => s + i.valor, 0);
  return h('div', { class: 'barras' }, itens.map((i) => h(i.href ? 'a' : 'div', { class: 'barra-cat', href: i.href },
    h('div', { class: 'conta-linha' }, h('span', {}, i.icone && h('span', { 'aria-hidden': 'true' }, `${i.icone} `), i.nome),
      h('span', {}, dinheiro(i.valor), h('small', {}, ` ${Math.round((i.valor / total) * 100)}%`))),
    h('div', { class: 'trilho', 'aria-hidden': 'true' }, h('i', { largura: (i.valor / maior) * 100 })))));
}

/** Colunas de receitas e despesas por mês. dados: [{ mes, receita, despesa }] */
export function colunasMeses(dados, escolhido, aoEscolher) {
  const maior = Math.max(...dados.flatMap((d) => [d.receita, d.despesa]), 1);
  const parte = (v) => (Math.max(0, v) / maior) * 100;
  return [
    h('div', { class: 'legenda' }, h('span', {}, h('i', { class: 'serie-entra' }), 'Receitas'), h('span', {}, h('i', { class: 'serie-sai' }), 'Despesas')),
    h('div', { class: 'colunas', role: 'group', 'aria-label': 'Receitas e despesas por mês' }, dados.map((d) => h('button', {
      type: 'button', 'aria-pressed': String(d.mes === escolhido), onclick: () => aoEscolher(d.mes),
      'aria-label': `${nomeMes(d.mes)}: receitas ${formatar(d.receita)}, despesas ${formatar(d.despesa)}`,
    }, h('i', { class: 'serie-entra', altura: parte(d.receita) }), h('i', { class: 'serie-sai', altura: parte(d.despesa) })))),
    h('div', { class: 'colunas-meses', 'aria-hidden': 'true' }, dados.map((d) => h('span', {}, mesCurto(d.mes)))),
  ];
}
