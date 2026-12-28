import { h, trocar } from '../ui/dom.js';
import { cartaoTela, dinheiro, ligacao, vazio } from '../ui/componentes.js';
import { estado, contasAtivas, lancamentosDoMes } from '../estado.js';
import { mesDe, nomeMes } from '../dominio/datas.js';
import { noEspaco, totais } from '../dominio/lancamentos.js';
import { formularioConta, linhaConta, saldoTotal } from './contas.js';
import { abrirLancamento } from './form-lancamento.js';
import { linhaLancamento } from './lancamentos.js';

export default {
  titulo: 'Financeiro',
  espaco: true,
  montar(el) {
    return () => {
      const contas = contasAtivas();
      if (!contas.length) {
        trocar(el, vazio('Comece por uma conta', 'Cadastre onde o dinheiro está hoje: banco, carteira ou dinheiro. Depois é só tocar no + para lançar.', 'Criar primeira conta', () => formularioConta()));
        return;
      }
      const mes = mesDe(estado.hoje);
      const doMes = lancamentosDoMes(mes).filter((l) => noEspaco(l, estado.espaco));
      const t = totais(doMes, estado.espaco);
      const total = saldoTotal(contas);
      const ultimos = [...doMes].sort((a, b) => (b.criadoEm?.toMillis?.() ?? 0) - (a.criadoEm?.toMillis?.() ?? 0)).slice(0, 5);
      trocar(el,
        cartaoTela(null, null, h('div', { class: 'bloco-topo' }, h('small', {}, 'Saldo total'), ligacao('Ver contas', '#/contas')), h('div', {}, h('div', { class: 'destaque' }, dinheiro(total, total < 0 ? 'negativo' : ''))),
          h('div', { class: 'itens' }, contas.map((c) => linhaConta(c)))),
        cartaoTela(nomeMes(mes).replace(/^./, (x) => x.toUpperCase()), null, h('div', { class: 'dupla' },
          h('div', {}, h('small', {}, 'Receitas'), dinheiro(t.receita, 'entra')),
          h('div', {}, h('small', {}, 'Despesas'), dinheiro(t.despesa, 'sai')))),
        cartaoTela('Últimos lançamentos', ligacao('Ver todos', '#/lancamentos'), ultimos.length
          ? h('div', { class: 'itens' }, ultimos.map(linhaLancamento))
          : vazio('Nada lançado neste mês', 'Toque no + para registrar o primeiro gasto ou receita.', 'Novo lançamento', () => abrirLancamento())));
    };
  },
};
