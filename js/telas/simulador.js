import { h, trocar } from '../ui/dom.js';
import { campo, campoDinheiro, cartaoTela, chave, dinheiro, vazio } from '../ui/componentes.js';
import { estado, doEspaco, NOME_ESPACO } from '../estado.js';
import { mesCurto, mesDe } from '../dominio/datas.js';
import { formatar } from '../dominio/dinheiro.js';
import { ocorreEm, simular, valorEm } from '../dominio/fixos.js';

// As escolhas ficam só na memória desta tela: nada é gravado.
export default {
  titulo: 'Simulador de cortes',
  voltar: '#/fixos',
  barra: 'fixos',
  espaco: true,
  montar(el) {
    const cortados = new Set();
    const resultado = h('div', { class: 'pilha' });
    const lista = h('div', { class: 'pilha' });
    const outros = campoDinheiro({ rotulo: 'Outros gastos por mês', aoMudar: () => calcular() });
    const variaveis = cartaoTela(null, null, campo('Outros gastos por mês', outros, 'Opcional: mercado, combustível e o que mais varia. Serve só para esta conta.'));
    trocar(el, resultado, lista, variaveis);

    function calcular() {
      const mes = mesDe(estado.hoje);
      const r = simular(estado.fixos.filter((f) => doEspaco(f)), mes, cortados, outros.centavos);
      const cor = (v) => (v < 0 ? 'negativo' : '');
      trocar(resultado, cartaoTela('Quanto sobraria', null,
        h('div', { class: 'dupla' },
          h('div', {}, h('small', {}, `Por mês (${mesCurto(mes)})`), h('span', { class: 'destaque-menor' }, dinheiro(r.mesComCortes, cor(r.mesComCortes))), h('small', {}, 'hoje ', dinheiro(r.mesAtual))),
          h('div', {}, h('small', {}, 'Por ano (12 meses)'), h('span', { class: 'destaque-menor' }, dinheiro(r.anoComCortes, cor(r.anoComCortes))), h('small', {}, 'hoje ', dinheiro(r.anoAtual)))),
        h('div', { class: 'recado' }, cortados.size
          ? `Economia de ${formatar(r.economiaMes)} por mês e ${formatar(r.economiaAno)} por ano.`
          : 'Desligue um gasto abaixo para ver a diferença. Nada muda nos seus dados.')));
    }

    let assinatura = '';
    return () => {
      const mes = mesDe(estado.hoje);
      const fixos = estado.fixos.filter((f) => doEspaco(f) && f.classe === 'cortavel' && (!f.fim || f.fim >= mes));
      const nova = JSON.stringify(fixos.map((f) => [f.id, f.nome, valorEm(f, mes)]));
      if (nova !== assinatura || !lista.childElementCount) {
        assinatura = nova;
        for (const id of [...cortados]) if (!fixos.some((f) => f.id === id)) cortados.delete(id);
        trocar(lista, fixos.length ? cartaoTela('Cortáveis', null, fixos.map((f) => chave(f.nome, !cortados.has(f.id), (ligado) => {
          if (ligado) cortados.delete(f.id); else cortados.add(f.id);
          calcular();
        }, [`${formatar(valorEm(f, ocorreEm(f, mes) ? mes : f.inicio))} por mês`, estado.espaco === 'tudo' && NOME_ESPACO[f.espaco], f.fim && `até ${mesCurto(f.fim)}`].filter(Boolean).join(' · '))))
          : vazio('Nenhum gasto cortável', 'Marque como "Cortável" os fixos que daria para cancelar, como streaming e assinaturas.', 'Ver fixos', () => { location.hash = '#/fixos'; }));
      }
      calcular();
    };
  },
};
