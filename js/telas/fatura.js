import { h, trocar, icone } from '../ui/dom.js';
import {
  abrirFolha, avisar, campo, campoDinheiro, cartaoTela, comOlho, dinheiro, executar, vazio,
} from '../ui/componentes.js';
import { estado, achar, gravarLocal, lerLocal, ouvirFatura } from '../estado.js';
import { Aviso, novoId, pagarFatura } from '../dados.js';
import { dataCompleta, dataCurta, mesValido, nomeMes, somarMeses } from '../dominio/datas.js';
import { formatar } from '../dominio/dinheiro.js';
import { idFatura, periodoFatura, restanteFatura } from '../dominio/faturas.js';
import { somaPartes } from '../dominio/partes.js';
import { abrirLancamento, escolhaData, escolhaOrigem } from './form-lancamento.js';
import { linhaLancamento, porDia } from './lancamentos.js';
import {
  acharFatura, etiquetaFatura, linkFatura, medidorLimite, mesAberto, opcoesCartao, previstos,
} from './cartoes.js';

export function abrirPagamento(c, mes) {
  const f = acharFatura(c.id, mes);
  const falta = restanteFatura(f);
  const lancId = novoId(); // o mesmo id em novas tentativas impede pagar duas vezes
  const pagoVisto = f?.pago || 0;
  abrirFolha(`Pagar fatura ${c.nome}`, (fechar) => {
    const valor = campoDinheiro({ valor: falta, grande: true, rotulo: 'Valor do pagamento' });
    const conta = escolhaOrigem(c.espaco, 'Pagar com a conta', lerLocal(`pagar.${c.id}`, null));
    const data = escolhaData(estado.hoje, 'Data do pagamento');
    const botao = h('button', { class: 'botao primario' }, 'Pagar');
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const ok = await executar(botao, async () => {
          if (!valor.centavos) throw new Aviso('Digite o valor do pagamento.');
          if (valor.centavos > falta) throw new Aviso(`Falta pagar só ${formatar(falta)} nesta fatura.`);
          if (!conta.valor) throw new Aviso('Crie uma conta antes de pagar.');
          const escolhida = achar('contas', conta.valor.slice(2));
          await pagarFatura({ lancId, cartao: c, faturaMes: mes, conta: escolhida, valor: valor.centavos, data: data.conferir(), pagoVisto });
          gravarLocal(`pagar.${c.id}`, conta.valor);
        });
        if (ok) { fechar(); avisar('Pagamento registrado.'); }
      },
    },
    h('p', { class: 'texto-suave' }, `Falta pagar ${formatar(falta)} da fatura de ${nomeMes(mes)}. Você pode pagar só uma parte. O pagamento sai da conta e não conta como despesa de novo.`),
    valor, conta, data, h('div', { class: 'fixo-embaixo' }, botao));
  });
}

export default {
  titulo: 'Fatura',
  voltar: '#/cartoes',
  barra: 'cartoes',
  montar(el, params, [cartaoId, mesPedido], tela) {
    const cartao = achar('cartoes', cartaoId);
    if (!cartao) {
      return () => trocar(el, vazio('Cartão não encontrado', 'Ele pode ter sido excluído.', 'Ver cartões', () => { location.hash = '#/cartoes'; }));
    }
    const mes = mesValido(mesPedido) ? mesPedido : mesAberto(cartao);
    let itens = null;
    const parar = ouvirFatura(idFatura(cartaoId, mes), (lista) => { itens = lista; atualizar(); });
    tela.aoSair(parar);

    function atualizar() {
      const c = achar('cartoes', cartaoId) || cartao;
      tela.titulo(c.nome);
      const f = acharFatura(c.id, mes);
      const p = periodoFatura(c, mes);
      const falta = restanteFatura(f);
      const previsao = previstos(c, mes);
      const somaPrevista = previsao.reduce((s, o) => s + o.valor, 0);
      const compras = (itens || []).filter((l) => l.tipo !== 'pagamento');
      const deOutros = compras.reduce((s, l) => s + somaPartes(l), 0);
      const pagamentos = (itens || []).filter((l) => l.tipo === 'pagamento');
      const seta = (n, rotulo, ic) => h('a', { class: 'botao-icone', 'aria-label': rotulo, href: linkFatura(c, somarMeses(mes, n)) }, icone(ic));
      trocar(el,
        h('div', { class: 'nav-mes' }, seta(-1, 'Fatura anterior', 'voltar'), h('strong', {}, nomeMes(mes)), seta(1, 'Próxima fatura', 'avancar')),
        cartaoTela(falta < 0 ? 'Crédito na fatura' : f?.pago ? 'Falta pagar' : 'Total da fatura', etiquetaFatura(c, mes),
          comOlho(h('div', { class: 'destaque' }, dinheiro(Math.abs(falta), falta < 0 ? 'entra' : ''))),
          h('small', {}, `Compras de ${dataCurta(p.abre)} até a véspera de ${dataCurta(p.fecha)}. Vence em ${dataCompleta(p.vence)}.`),
          f?.pago > 0 && [
            h('div', { class: 'conta-linha' }, h('span', { class: 'texto-suave' }, 'Total das compras'), dinheiro(f.total)),
            h('div', { class: 'conta-linha' }, h('span', { class: 'texto-suave' }, 'Já pago'), dinheiro(f.pago, 'entra'))],
          somaPrevista > 0 && h('div', { class: 'conta-linha' }, h('span', { class: 'texto-suave' }, 'Com os fixos previstos'), dinheiro(falta + somaPrevista)),
          deOutros > 0 && h('div', { class: 'conta-linha' }, h('a', { class: 'ligacao', style: 'padding-left:0', href: '#/pessoas' }, 'De outras pessoas'), dinheiro(deOutros)),
          falta > 0 && h('button', { type: 'button', class: 'botao primario', onclick: () => abrirPagamento(c, mes) }, 'Pagar fatura'),
          medidorLimite(c)),
        pagamentos.length > 0 && cartaoTela('Pagamentos', null, h('div', { class: 'itens' }, pagamentos.map(linhaLancamento))),
        previsao.length > 0 && cartaoTela('Fixos previstos', null,
          h('small', {}, 'Entram sozinhos na fatura quando a data chegar.'),
          previsao.map((o) => h('div', { class: 'conta-linha' }, h('span', {}, `${o.fixo.nome}, ${dataCurta(o.data)}`), dinheiro(o.valor)))),
        itens === null ? h('p', { class: 'texto-suave' }, 'Carregando…')
          : compras.length ? cartaoTela('Compras', null, porDia(compras))
            : vazio('Nenhuma compra nesta fatura', 'As compras feitas neste cartão aparecem aqui.', 'Lançar compra', () => abrirLancamento({ espaco: c.espaco, origem: `k:${c.id}` })),
        h('button', { type: 'button', class: 'botao', onclick: () => opcoesCartao(c) }, 'Opções do cartão'));
    }
    return atualizar;
  },
};
