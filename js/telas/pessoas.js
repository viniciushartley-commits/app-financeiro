// O que outras pessoas devem: a parte delas em compras do cartão, em fixos e em gastos da conta.
import { h, trocar, icone } from '../ui/dom.js';
import {
  abrirFolha, avisar, campoDinheiro, cartaoTela, comOlho, dinheiro, executar, exibir, vazio,
} from '../ui/componentes.js';
import { estado, achar, gravarLocal, lerLocal } from '../estado.js';
import { Aviso, registrarRecebimento } from '../dados.js';
import { dataCurta, mesCurto } from '../dominio/datas.js';
import { formatar } from '../dominio/dinheiro.js';
import { dividas } from '../dominio/partes.js';
import { mesAberto } from './cartoes.js';
import { escolhaData, escolhaOrigem } from './form-lancamento.js';
import { abrirDetalhe, linhaLancamento } from './lancamentos.js';

export function dividasAtuais() {
  return dividas(estado.deOutros, (l) => {
    const c = l.cartaoId && achar('cartoes', l.cartaoId);
    return Boolean(c) && l.faturaMes > mesAberto(c);
  });
}

function receber(p) {
  abrirFolha(`Recebi de ${p.nome}`, (fechar) => {
    const valor = campoDinheiro({ valor: p.agora || p.depois, grande: true });
    const conta = escolhaOrigem('tudo', 'Entrou em', lerLocal('receber.conta', null));
    const data = escolhaData(estado.hoje);
    const botao = h('button', { class: 'botao primario' }, 'Registrar');
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const ok = await executar(botao, () => {
          if (!valor.centavos) throw new Aviso('Digite o valor.');
          if (valor.centavos > p.agora + p.depois) throw new Aviso(`${p.nome} deve só ${formatar(p.agora + p.depois)}.`);
          if (!conta.valor) throw new Aviso('Crie uma conta antes.');
          registrarRecebimento({ nome: p.nome, valor: valor.centavos, data: data.conferir(), conta: achar('contas', conta.valor.slice(2)) });
          gravarLocal('receber.conta', conta.valor);
        });
        if (ok) { fechar(); avisar('Recebimento registrado.'); }
      },
    },
    h('p', { class: 'texto-suave' }, 'O dinheiro entra na conta, mas não conta como receita. Abate primeiro o mais antigo.'),
    valor, conta, data, h('div', { class: 'fixo-embaixo' }, botao));
  });
}

const linhaDivida = (i) => h('button', { type: 'button', class: 'item', onclick: () => abrirDetalhe(i.l) },
  h('span', { class: 'item-texto' },
    h('span', {}, i.l.obs || achar('categorias', i.l.categoriaId)?.nome || 'Despesa'),
    h('small', {}, [dataCurta(i.l.data), i.l.parcelas > 1 && `${i.l.parcela}/${i.l.parcelas}`,
      i.l.cartaoId ? `${achar('cartoes', i.l.cartaoId)?.nome || 'Cartão'}, ${mesCurto(i.l.faturaMes)}` : achar('contas', i.l.contaId)?.nome].filter(Boolean).join(' · '))),
  h('span', { class: 'item-lado' }, dinheiro(i.falta || i.valor),
    !i.falta ? h('span', { class: 'etiqueta pago' }, 'Recebido') : i.falta < i.valor && h('small', {}, `de ${exibir(i.valor)}`)));

const dobra = (titulo, linhas) => linhas.length > 0 && h('details', { class: 'dobra' },
  h('summary', {}, titulo), h('div', { class: 'itens' }, linhas));

function blocoPessoa(p) {
  const abertas = p.itens.filter((i) => i.falta && !i.futura);
  const futuras = p.itens.filter((i) => i.falta && i.futura);
  const quitadas = p.itens.filter((i) => !i.falta).reverse();
  return cartaoTela(p.nome, null,
    h('div', { class: 'dupla' },
      h('div', {}, h('small', {}, 'Deve agora'), dinheiro(p.agora)),
      p.depois > 0 && h('div', {}, h('small', {}, 'Próximas faturas'), dinheiro(p.depois)),
      p.credito > 0 && h('div', {}, h('small', {}, 'Pagou a mais'), dinheiro(p.credito, 'entra'))),
    abertas.length > 0 && h('div', { class: 'itens' }, abertas.map(linhaDivida)),
    p.agora + p.depois > 0 && h('button', { type: 'button', class: 'botao primario', onclick: () => receber(p) }, 'Recebi'),
    dobra(`Próximas faturas (${futuras.length})`, futuras.map(linhaDivida)),
    dobra(`Já recebido (${quitadas.length})`, quitadas.map(linhaDivida)),
    dobra(`Pagamentos (${p.recebimentos.length})`, [...p.recebimentos].sort((a, b) => b.data.localeCompare(a.data)).map(linhaLancamento)));
}

/** Atalho com o total, usado no início e em Cartões. */
export function blocoPessoas(sempre = false) {
  const lista = dividasAtuais();
  if (!lista.length && !sempre) return null;
  const agora = lista.reduce((s, p) => s + p.agora, 0);
  const devendo = lista.filter((p) => p.agora > 0);
  return h('a', { class: 'bloco tocavel', href: '#/pessoas' },
    h('div', { class: 'bloco-topo' }, h('h2', {}, 'Débitos de outras pessoas'), icone('avancar')),
    h('div', { class: 'destaque-menor' }, dinheiro(agora)),
    h('small', {}, devendo.length ? devendo.map((p) => p.nome).join(', ') : 'Ninguém está devendo agora.'));
}

export default {
  titulo: 'Débitos de outras pessoas',
  voltar: '#/cartoes',
  barra: 'cartoes',
  montar(el) {
    return () => {
      const lista = dividasAtuais();
      const fixos = estado.fixos.filter((f) => f.partes?.length && (!f.fim || f.fim >= estado.hoje.slice(0, 7)));
      if (!lista.length) {
        trocar(el, vazio('Ninguém deve nada', fixos.length
          ? `A parte dos outros em ${fixos.map((f) => f.nome).join(', ')} aparece aqui quando a cobrança entrar.`
          : 'Ao lançar uma despesa ou um fixo, ligue "Tem parte de outra pessoa" e diga de quem é. A dívida aparece aqui.'));
        return;
      }
      const soma = (campo) => lista.reduce((s, p) => s + p[campo], 0);
      trocar(el,
        cartaoTela('Total a receber agora', null, comOlho(h('div', { class: 'destaque' }, dinheiro(soma('agora')))),
          soma('depois') > 0 && h('div', { class: 'conta-linha' }, h('span', { class: 'texto-suave' }, 'Nas próximas faturas'), dinheiro(soma('depois'))),
          h('small', {}, 'Está na sua fatura, mas não conta como gasto seu.')),
        lista.map(blocoPessoa));
    };
  },
};
