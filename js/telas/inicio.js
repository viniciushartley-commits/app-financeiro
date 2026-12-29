import { h, trocar, icone } from '../ui/dom.js';
import { botaoOlho, cartaoTela, dinheiro, exibir, ligacao, vazio } from '../ui/componentes.js';
import { barrasCategoria } from '../ui/graficos.js';
import { estado, achar, cartoesAtivos, contasAtivas, lancamentosDoMes } from '../estado.js';
import { dataCurta, dataFalada, mesDe, nomeMes } from '../dominio/datas.js';
import { idFatura, restanteFatura } from '../dominio/faturas.js';
import { noEspaco, totais } from '../dominio/lancamentos.js';
import { aVencer, faturasAtuais, previsao } from '../dominio/resumo.js';
import { linhaFatura, linhaPrevisto, linkFatura, mesAberto, previstos } from './cartoes.js';
import { formularioConta, linhaConta, notaCompartilhada, saldoTotal } from './contas.js';
import { abrirFixo } from './fixos.js';
import { abrirLancamento } from './form-lancamento.js';
import { itensCategoria } from './graficos.js';
import { linhaLancamento } from './lancamentos.js';
import { blocoPessoas, dividasAtuais } from './pessoas.js';

const maiuscula = (t) => t.replace(/^./, (x) => x.toUpperCase());

function linhaVencimento(v) {
  const conteudo = [
    h('span', { class: 'selo', 'aria-hidden': 'true' }, icone(v.tipo === 'fatura' ? 'cartao' : 'fixos')),
    h('span', { class: 'item-texto' }, h('span', {}, v.nome),
      h('small', {}, `${v.tipo === 'receita' ? 'A receber · ' : ''}${v.atrasado ? `Venceu em ${dataCurta(v.data)}` : dataFalada(v.data, estado.hoje)}`)),
    h('span', { class: 'item-lado' }, dinheiro(v.valor, v.tipo === 'receita' ? 'entra' : ''),
      v.atrasado && h('span', { class: 'etiqueta atrasado' }, v.tipo === 'fatura' ? 'Atrasada' : 'Atrasado')),
  ];
  return v.tipo === 'fatura' ? h('a', { class: 'item', href: linkFatura(v.cartao, v.mes) }, conteudo)
    : h('button', { type: 'button', class: 'item', onclick: () => abrirFixo(v.fixo.id, v.mes) }, conteudo);
}

/** Faturas atuais com a soma das linhas; tocar na soma abre todos os cartões. */
function blocoFaturas(cartoes) {
  const lista = cartoes.flatMap((c) => faturasAtuais(c, estado.faturas, estado.hoje, mesAberto(c)).map((mes) => ({ c, mes })));
  const soma = lista.reduce((s, x) => s + Math.max(0, restanteFatura(achar('faturas', idFatura(x.c.id, x.mes)))), 0);
  const previsto = lista.reduce((s, x) => s + previstos(x.c, x.mes).reduce((t, o) => t + o.valor, 0), 0);
  return cartaoTela('Faturas atuais', ligacao('Ver cartões', '#/cartoes'),
    h('a', { class: 'soma-faturas', href: '#/todos-cartoes' },
      h('span', { class: 'pilha' }, h('small', {}, 'Soma a pagar'), h('span', { class: 'destaque-menor' }, dinheiro(soma)), linhaPrevisto(previsto)),
      icone('avancar')),
    h('div', { class: 'itens' }, lista.map(({ c, mes }) => linhaFatura(c, mes, true))));
}

export default {
  titulo: 'Financeiro',
  espaco: true,
  montar(el) {
    let contaAberta = false;
    return () => {
      const { hoje, espaco, fixos, faturas } = estado;
      const contas = contasAtivas();
      if (!contasAtivas('tudo').length) {
        trocar(el, vazio('Comece por uma conta', 'Cadastre onde o dinheiro está hoje: banco, carteira ou dinheiro. Depois é só tocar no + para lançar.', 'Criar primeira conta', () => formularioConta()));
        return;
      }
      const mes = mesDe(hoje);
      const cartoes = cartoesAtivos();
      const doMes = lancamentosDoMes(mes).filter((l) => noEspaco(l, espaco));
      const t = totais(doMes, espaco);
      const total = saldoTotal(contas);
      const vencendo = aVencer({ fixos, cartoes, faturas, hoje, espaco });
      const p = previsao({ contas, fixos, cartoes, faturas, hoje, espaco });
      const devem = dividasAtuais().reduce((s, x) => s + x.agora, 0);
      const categorias = itensCategoria(doMes, mes, 6);
      const ultimos = [...doMes].sort((a, b) => (b.criadoEm?.toMillis?.() ?? 0) - (a.criadoEm?.toMillis?.() ?? 0)).slice(0, 4);
      const linha = (rotulo, v, classe) => h('div', { class: 'conta-linha' }, h('span', { class: 'texto-suave' }, rotulo), dinheiro(v, classe));
      trocar(el,
        cartaoTela(null, null, h('div', { class: 'bloco-topo' }, h('small', {}, 'Saldo total'), ligacao('Ver contas', '#/contas')),
          h('div', { class: 'saldo-olho' }, h('div', { class: 'destaque' }, dinheiro(total, total < 0 ? 'negativo' : '')), botaoOlho()),
          notaCompartilhada(contas),
          contas.length ? h('div', { class: 'itens' }, contas.map((c) => linhaConta(c)))
            : h('p', { class: 'texto-suave' }, 'Nenhuma conta deste espaço. Se você usa a mesma conta para a Casa e a Loja, abra "Ver contas" e marque a conta como "Casa e Loja".')),
        (vencendo.length > 0 || fixos.length > 0) && cartaoTela('A vencer em 7 dias', ligacao('Ver fixos', '#/fixos'), vencendo.length
          ? h('div', { class: 'itens' }, vencendo.map(linhaVencimento)) : h('p', { class: 'texto-suave' }, 'Nada vence nos próximos dias e nada está atrasado.')),
        cartoes.length > 0 && blocoFaturas(cartoes),
        blocoPessoas(),
        cartaoTela(maiuscula(nomeMes(mes)), ligacao('Gráficos', '#/graficos'),
          h('div', { class: 'dupla' },
            h('div', {}, h('small', {}, 'Receitas'), dinheiro(t.receita, 'entra')),
            h('div', {}, h('small', {}, 'Despesas'), dinheiro(t.despesa, 'sai'))),
          h('details', { class: 'dobra previsao', open: contaAberta, ontoggle: (e) => { contaAberta = e.target.open; } },
            h('summary', {}, h('span', {}, 'Sobra prevista no fim do mês'), dinheiro(p.sobra, p.sobra < 0 ? 'negativo' : '')),
            h('div', { class: 'pilha' }, linha('Saldo de hoje', p.saldo),
              p.compartilhado !== 0 && h('small', {}, `${exibir(p.compartilhado)} desse saldo é de conta compartilhada. O que falta pagar e receber da ${espaco === 'casa' ? 'Loja' : 'Casa'} não entra aqui; para a conta completa, veja Tudo.`), linha('Fixos a receber', p.aReceber, 'entra'), linha('Fixos a pagar', -p.fixosAPagar), linha('Faturas que vencem no mês', -p.faturas),
              devem > 0 && h('small', {}, `As faturas entram com o valor cheio. Os ${exibir(devem)} que outras pessoas devem não estão somados aqui.`),
              h('small', {}, 'Inclui o que está atrasado. Não adivinha gastos que você ainda não lançou.')))),
        cartaoTela('Gastos por categoria', null, categorias.length ? barrasCategoria(categorias) : h('p', { class: 'texto-suave' }, 'Os gastos do mês aparecem aqui.')),
        cartaoTela('Últimos lançamentos', ligacao('Ver todos', '#/lancamentos'), ultimos.length
          ? h('div', { class: 'itens' }, ultimos.map(linhaLancamento))
          : vazio('Nada lançado neste mês', 'Toque no + para registrar o primeiro gasto ou receita.', 'Novo lançamento', () => abrirLancamento())));
    };
  },
};
