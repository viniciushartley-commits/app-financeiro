import { h, trocar } from '../ui/dom.js';
import { avisar, cartaoTela, dinheiro, vazio } from '../ui/componentes.js';
import { barrasCategoria, colunasMeses } from '../ui/graficos.js';
import { estado, achar, NOME_ESPACO, paraObjeto } from '../estado.js';
import { traduzirErro } from '../dados.js';
import { db, collection, getDocs, query, where } from '../firebase.js';
import { mesCurto, mesDe, nomeMes, somarMeses } from '../dominio/datas.js';
import { formatar } from '../dominio/dinheiro.js';
import { porCategoria, totais } from '../dominio/lancamentos.js';
import { ultimosMeses } from '../dominio/resumo.js';

/** Itens para o gráfico de categorias; a partir da sétima, soma em "Outras". */
export function itensCategoria(lista, mes, maximo = Infinity) {
  const itens = porCategoria(lista, estado.espaco).map(({ categoriaId, valor }) => {
    const c = achar('categorias', categoriaId);
    const nome = c ? (estado.espaco === 'tudo' ? `${c.nome} (${NOME_ESPACO[c.espaco]})` : c.nome) : 'Sem categoria';
    return { nome, icone: c?.icone, valor, href: c && `#/lancamentos?mes=${mes}&categoria=${encodeURIComponent(c.id)}` };
  });
  if (itens.length <= maximo) return itens;
  const resto = itens.slice(maximo - 1);
  return [...itens.slice(0, maximo - 1), { nome: `Outras (${resto.length})`, valor: resto.reduce((s, i) => s + i.valor, 0) }];
}

// Meses anteriores são lidos uma vez e guardados por 10 minutos, para gastar poucas leituras.
let guardado = { ate: null, quando: 0, lista: [] };
async function lerAnteriores(mes) {
  if (guardado.ate === mes && Date.now() - guardado.quando < 600000) return guardado.lista;
  const snap = await getDocs(query(collection(db, 'lancamentos'), where('mes', '>=', somarMeses(mes, -5)), where('mes', '<', mes)));
  guardado = { ate: mes, quando: Date.now(), lista: snap.docs.map(paraObjeto) };
  return guardado.lista;
}

export default {
  titulo: 'Gráficos',
  voltar: '#/inicio',
  barra: 'inicio',
  espaco: true,
  montar(el) {
    const atual = mesDe(estado.hoje);
    let escolhido = atual;
    let anteriores = null;
    lerAnteriores(atual).then((l) => { anteriores = l; atualizar(); }, (e) => { anteriores = []; avisar(traduzirErro(e), 'erro'); atualizar(); });

    function atualizar() {
      if (!anteriores) { trocar(el, h('p', { class: 'texto-suave' }, 'Buscando os últimos seis meses…')); return; }
      const doMes = (m) => estado.meses.get(m) || anteriores.filter((l) => l.mes === m);
      const dados = ultimosMeses(atual, 6).map((mes) => ({ mes, ...totais(doMes(mes), estado.espaco) }));
      if (dados.every((d) => !d.receita && !d.despesa)) {
        trocar(el, vazio('Ainda não há o que mostrar', 'Os gráficos aparecem depois dos primeiros lançamentos.'));
        return;
      }
      const d = dados.find((x) => x.mes === escolhido);
      const itens = itensCategoria(doMes(escolhido), escolhido);
      const resultado = d.receita - d.despesa;
      trocar(el,
        cartaoTela('Últimos seis meses', null, colunasMeses(dados, escolhido, (m) => { escolhido = m; atualizar(); }),
          h('small', {}, 'Toque em um mês para ver os detalhes.')),
        cartaoTela(nomeMes(escolhido).replace(/^./, (x) => x.toUpperCase()), null,
          h('div', { class: 'dupla' }, h('div', {}, h('small', {}, 'Receitas'), dinheiro(d.receita, 'entra')), h('div', {}, h('small', {}, 'Despesas'), dinheiro(d.despesa, 'sai'))),
          h('div', { class: 'conta-linha total' }, h('span', {}, 'Diferença'), dinheiro(resultado, resultado < 0 ? 'negativo' : ''))),
        cartaoTela('Gastos por categoria', null, itens.length ? barrasCategoria(itens) : h('p', { class: 'texto-suave' }, 'Nenhum gasto neste mês.')),
        h('details', { class: 'dobra' }, h('summary', {}, 'Ver os seis meses em números'),
          h('div', { class: 'bloco' }, dados.map((x) => h('div', { class: 'conta-linha' }, h('span', {}, mesCurto(x.mes)), h('span', { class: 'valor' }, `${formatar(x.receita)} − ${formatar(x.despesa)}`))))));
    }
    return atualizar;
  },
};
