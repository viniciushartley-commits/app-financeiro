import { h, trocar } from '../ui/dom.js';
import { abrirFolha, avisar, campo, cartaoTela, confirmar, escolha, executar } from '../ui/componentes.js';
import { estado, categoriasDe, NOME_ESPACO } from '../estado.js';
import { Aviso, salvar } from '../dados.js';
import { escolhaEspaco } from './contas.js';

const TIPOS = [{ valor: 'despesa', rotulo: 'Despesas' }, { valor: 'receita', rotulo: 'Receitas' }];
let tipoAtual = 'despesa';

function formulario(cat, espacoPadrao) {
  abrirFolha(cat ? 'Editar categoria' : 'Nova categoria', (fechar) => {
    const nome = h('input', { maxlength: '30', value: cat?.nome || '', autocomplete: 'off' });
    const simbolo = h('input', { maxlength: '8', value: cat?.icone || '🏷️', autocomplete: 'off' });
    const espaco = escolhaEspaco(espacoPadrao);
    const tipo = escolha(TIPOS, tipoAtual, null, { rotulo: 'Tipo' });
    const botao = h('button', { class: 'botao primario' }, 'Salvar');
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const ok = await executar(botao, () => {
          if (!nome.value.trim()) throw new Aviso('Dê um nome para a categoria.');
          const campos = { nome: nome.value.trim(), icone: simbolo.value.trim() || '🏷️' };
          salvar('categorias', cat?.id, cat ? campos : { ...campos, espaco: espaco.valor, tipo: tipo.valor, arquivada: false });
        });
        if (ok) { fechar(); avisar('Categoria salva.'); }
      },
    },
    !cat && [espaco, tipo], campo('Nome', nome), campo('Símbolo', simbolo, 'Um emoji do teclado.'), botao,
    cat && h('button', { type: 'button', class: 'botao', onclick: async () => {
      if (!cat.arquivada && !await confirmar('Arquivar categoria?', 'Ela some dos novos lançamentos. Os antigos continuam com ela.', 'Arquivar', false)) return;
      salvar('categorias', cat.id, { arquivada: !cat.arquivada });
      fechar();
      avisar(cat.arquivada ? 'Categoria reativada.' : 'Categoria arquivada.');
    } }, cat.arquivada ? 'Reativar' : 'Arquivar'));
  });
}

const linha = (c) => h('button', { type: 'button', class: 'item', onclick: () => formulario(c) },
  h('span', { class: 'selo', 'aria-hidden': 'true' }, c.icone), h('span', { class: 'item-texto' }, h('span', {}, c.nome)));

export default {
  titulo: 'Categorias',
  voltar: '#/ajustes',
  espaco: true,
  montar(el) {
    const atualizar = () => {
      const espacos = estado.espaco === 'tudo' ? ['casa', 'loja'] : [estado.espaco];
      const arquivadas = estado.categorias.filter((c) => c.arquivada && c.tipo === tipoAtual && espacos.includes(c.espaco));
      trocar(el,
        escolha(TIPOS, tipoAtual, (v) => { tipoAtual = v; atualizar(); }, { rotulo: 'Tipo' }),
        espacos.map((e) => cartaoTela(NOME_ESPACO[e], null, h('div', { class: 'itens' }, categoriasDe(e, tipoAtual).map(linha)))),
        h('button', { type: 'button', class: 'botao primario', onclick: () => formulario(null, espacos[0]) }, 'Nova categoria'),
        arquivadas.length > 0 && cartaoTela('Arquivadas', null, h('div', { class: 'itens' }, arquivadas.map(linha))));
    };
    return atualizar;
  },
};
