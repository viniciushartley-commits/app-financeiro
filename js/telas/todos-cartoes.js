// Soma das faturas de todos os cartões por mês de vencimento. Usa só os totais que
// o app já escuta (coleção "faturas"), sem nenhuma leitura a mais.
import { h, trocar, icone } from '../ui/dom.js';
import { cartaoTela, dinheiro, vazio } from '../ui/componentes.js';
import { dataCompleta, mesValido, nomeMes, somarMeses } from '../dominio/datas.js';
import { formatar } from '../dominio/dinheiro.js';
import { faturasDoMes, mesDaProximaFatura } from '../dominio/resumo.js';
import { dadosFaturas, etiquetaFatura, formularioCartao, linhaPrevisto, linkFatura } from './cartoes.js';

const maiuscula = (t) => t.replace(/^./, (x) => x.toUpperCase());
const link = (mes) => `#/todos-cartoes/${mes}`;
const linha = (rotulo, valor, classe = '', extra = '') =>
  h('div', { class: `conta-linha ${extra}` }, h('span', { class: extra ? '' : 'texto-suave' }, rotulo), dinheiro(valor, classe));

/** Fatura de um cartão. Nas atrasadas, o valor é o que falta. */
function linhaCartao(l, atrasada = false) {
  const detalhe = atrasada ? `Venceu em ${dataCompleta(l.vence)}` : `Vence em ${dataCompleta(l.vence)}`;
  return h('a', { class: 'item', href: linkFatura(l.cartao, l.mes) },
    h('i', { class: 'ponto', cor: l.cartao.cor }),
    h('span', { class: 'item-texto' }, h('span', {}, l.cartao.nome), h('small', {}, detalhe),
      !atrasada && l.pago > 0 && l.falta > 0 && h('small', {}, `Falta ${formatar(l.falta)}`),
      !atrasada && l.previsto > 0 && h('small', {}, `Previsto ${formatar(l.previsto)}`)),
    h('span', { class: 'item-lado' }, dinheiro(atrasada ? l.falta : l.total), etiquetaFatura(l.cartao, l.mes)));
}

export default {
  titulo: 'Todos os cartões',
  voltar: '#/cartoes',
  barra: 'cartoes',
  espaco: true,
  montar(el, params, [mesPedido]) {
    return () => {
      const dados = dadosFaturas();
      if (!dados.cartoes.length) {
        trocar(el, vazio('Nenhum cartão por aqui', 'Cadastre um cartão para ver o total das faturas.', 'Criar cartão', () => formularioCartao()));
        return;
      }
      const proximo = mesDaProximaFatura(dados);
      const mes = mesValido(mesPedido) ? mesPedido : proximo;
      const r = faturasDoMes({ ...dados, mes });
      const meses = Array.from({ length: 12 }, (_, i) => faturasDoMes({ ...dados, mes: somarMeses(proximo, i) }));
      const seta = (n, rotulo, ic) => h('a', { class: 'botao-icone', 'aria-label': rotulo, href: link(somarMeses(mes, n)) }, icone(ic));
      trocar(el,
        h('div', { class: 'nav-mes' }, seta(-1, 'Mês anterior', 'voltar'), h('strong', {}, nomeMes(mes)), seta(1, 'Próximo mês', 'avancar')),
        cartaoTela('Total do mês', null,
          h('div', { class: 'destaque' }, dinheiro(r.total)),
          linha('Já pago', r.pago, r.pago > 0 ? 'entra' : ''),
          linha('Falta pagar', r.falta),
          r.credito > 0 && linha('Crédito no cartão', r.credito, 'entra'),
          r.atrasado > 0 && [linha('Atrasado de antes', r.atrasado, 'negativo'), linha('Total a pagar', r.aPagar, '', 'total')],
          linhaPrevisto(r.previsto),
          r.previsto > 0 && h('small', {}, 'Previsto são os fixos que ainda vão entrar nas faturas. Não está somado acima.')),
        r.atrasadas.length > 0 && h('section', { class: 'bloco atrasadas' },
          h('div', { class: 'bloco-topo' }, h('h2', {}, 'Atrasadas de meses anteriores')),
          h('div', { class: 'itens' }, r.atrasadas.map((l) => linhaCartao(l, true)))),
        cartaoTela('Cartões', null, h('div', { class: 'itens' }, r.linhas.map((l) => linhaCartao(l)))),
        cartaoTela('Próximos 12 meses', null, h('div', { class: 'itens' }, meses.map((m) =>
          h('a', { class: 'item', href: link(m.mes), 'aria-current': m.mes === mes && 'true', onclick: () => scrollTo(0, 0) },
            h('span', { class: 'item-texto' }, h('span', {}, maiuscula(nomeMes(m.mes))),
              m.previsto > 0 && h('small', {}, `Previsto ${formatar(m.previsto)}`)),
            h('span', { class: 'item-lado' }, dinheiro(m.total)))))));
    };
  },
};
