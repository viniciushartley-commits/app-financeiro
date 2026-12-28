import { h, trocar, icone } from '../ui/dom.js';
import {
  abrirFolha, avisar, cartaoTela, confirmar, dinheiro, executar, navegadorMes, perguntar, seletor, vazio,
} from '../ui/componentes.js';
import {
  estado, achar, doEspaco, lancamentosDoMes, nomePessoa, NOME_ESPACO, ouvirMes, paraObjeto,
} from '../estado.js';
import { excluirLancamento, excluirParcelas, fixoNoCartao } from '../dados.js';
import { db, collection, getDocs, query, where } from '../firebase.js';
import { dataCompleta, dataFalada, diferencaMeses, instante, mesCurto, mesDe, mesValido, nomeMes, somarMeses } from '../dominio/datas.js';
import { formatar } from '../dominio/dinheiro.js';
import { faturaDaCompra } from '../dominio/faturas.js';
import { noEspaco, totais } from '../dominio/lancamentos.js';
import { somaPartes } from '../dominio/partes.js';
import { abrirLancamento } from './form-lancamento.js';

const NOME_TIPO = {
  receita: 'Receita', despesa: 'Despesa', estorno: 'Estorno', transferencia: 'Transferência',
  pagamento: 'Pagamento de fatura', ajuste: 'Ajuste de saldo',
};
const nomeConta = (id) => achar('contas', id)?.nome || 'Conta removida';
const nomeCartao = (id) => achar('cartoes', id)?.nome || 'Cartão removido';

export function descrever(l) {
  const cat = l.categoriaId ? achar('categorias', l.categoriaId) : null;
  if (l.tipo === 'transferencia') return { titulo: l.obs || 'Transferência', onde: `${nomeConta(l.contaId)} → ${nomeConta(l.contaDestinoId)}`, svg: 'troca' };
  if (l.tipo === 'pagamento') return { titulo: `Fatura ${nomeCartao(l.cartaoId)}`, onde: `Pagamento · ${nomeConta(l.contaId)}`, svg: 'cartao' };
  if (l.tipo === 'ajuste') return { titulo: l.obs || 'Ajuste de saldo', onde: nomeConta(l.contaId), svg: 'conta' };
  const categoria = cat?.nome || 'Sem categoria';
  return {
    titulo: l.obs || categoria, emoji: cat?.icone || '•', svg: cat ? null : 'lista',
    onde: [estado.espaco === 'tudo' && NOME_ESPACO[l.espacoDestino ? 'ambos' : l.espaco], l.tipo === 'estorno' && 'Estorno', l.obs && categoria, l.cartaoId ? nomeCartao(l.cartaoId) : nomeConta(l.contaId),
      l.partes?.length && `${formatar(somaPartes(l))} de ${l.partes.map((p) => p.nome).join(', ')}`].filter(Boolean).join(' · '),
  };
}

function valorNaLista(l) {
  if (l.tipo === 'receita' || l.tipo === 'estorno' || l.recebidoDe) return dinheiro(l.valor, 'entra');
  if (l.tipo === 'despesa') return dinheiro(-l.valor, 'sai');
  return dinheiro(l.valor);
}

export function linhaLancamento(l) {
  const d = descrever(l);
  return h('button', { type: 'button', class: 'item', onclick: () => abrirDetalhe(l) },
    h('span', { class: 'selo', 'aria-hidden': 'true' }, d.emoji && !d.svg ? d.emoji : icone(d.svg)),
    h('span', { class: 'item-texto' }, h('span', {}, d.titulo), h('small', {}, d.onde)),
    h('span', { class: 'item-lado' }, valorNaLista(l),
      h('small', {}, [l.parcelas > 1 && `${l.parcela}/${l.parcelas}`, nomePessoa(l.criadoPor)].filter(Boolean).join(' · '))));
}

export function porDia(lista) {
  const dias = new Map();
  for (const l of ordenar(lista)) dias.set(l.data, [...(dias.get(l.data) || []), l]);
  return [...dias].map(([data, itens]) => [
    h('h3', { class: 'dia' }, data.slice(0, 4) === estado.hoje.slice(0, 4) ? dataFalada(data, estado.hoje) : dataCompleta(data)),
    h('div', { class: 'itens' }, itens.map(linhaLancamento)),
  ]);
}
const milis = (t) => t?.toMillis?.() ?? 0;
const ordenar = (lista) => [...lista].sort((a, b) => b.data.localeCompare(a.data) || milis(b.criadoEm) - milis(a.criadoEm));

const linhaDado = (rotulo, ...valor) => h('div', { class: 'conta-linha' }, h('span', { class: 'texto-suave' }, rotulo), h('span', {}, valor));
const quando = (uid, t) => `${nomePessoa(uid)}${t?.toDate ? `, ${instante(t.toDate())}` : ''}`;

export function abrirDetalhe(l) {
  const d = descrever(l);
  const cartao = l.cartaoId && achar('cartoes', l.cartaoId);
  const editavel = ['receita', 'despesa', 'estorno', 'transferencia'].includes(l.tipo);
  abrirFolha(d.titulo, (fechar) => {
    const excluir = h('button', { type: 'button', class: 'botao perigo', onclick: async () => {
      const acao = await comoExcluir(l, cartao);
      if (acao && await executar(excluir, acao)) { fechar(); avisar('Lançamento excluído.'); }
    } }, 'Excluir');
    return [
      h('div', { class: 'destaque' }, valorNaLista(l)),
      h('div', { class: 'pilha' },
        linhaDado('Tipo', l.recebidoDe ? 'Recebido de outra pessoa' : NOME_TIPO[l.tipo]),
        linhaDado('Data', dataCompleta(l.data)),
        l.categoriaId && linhaDado('Categoria', achar('categorias', l.categoriaId)?.nome || 'Sem categoria'),
        l.tipo === 'transferencia' ? [linhaDado('Saiu de', nomeConta(l.contaId)), linhaDado('Entrou em', nomeConta(l.contaDestinoId))]
          : l.contaId && linhaDado('Conta', nomeConta(l.contaId)),
        l.cartaoId && [linhaDado('Cartão', nomeCartao(l.cartaoId)), linhaDado('Fatura', nomeMes(l.faturaMes))],
        l.parcelas > 1 && linhaDado('Parcela', `${l.parcela} de ${l.parcelas}`),
        l.tipo !== 'transferencia' && linhaDado('Espaço', NOME_ESPACO[l.espacoDestino ? 'ambos' : l.espaco]),
        l.fixoId && linhaDado('Origem', `Fixo de ${nomeMes(l.fixoMes)}`),
        l.obs && linhaDado('Observação', l.obs),
        l.partes?.length > 0 && [l.partes.map((p) => linhaDado(`Parte de ${p.nome}`, formatar(p.valor))), linhaDado('Sua parte', formatar(l.valor - somaPartes(l)))],
        linhaDado(l.automatico ? 'Lançado sozinho, fixo de' : 'Criado por', quando(l.criadoPor, l.criadoEm)),
        l.alteradoPor && linhaDado('Alterado por', quando(l.alteradoPor, l.alteradoEm))),
      h('div', { class: editavel ? 'lado-a-lado' : 'pilha' }, excluir,
        editavel && h('button', { type: 'button', class: 'botao primario', onclick: () => { fechar(); abrirLancamento({ antigo: l }); } }, 'Editar')),
    ];
  });
}

/** Pergunta o que excluir e devolve a ação, ou null se a pessoa desistir. */
async function comoExcluir(l, cartao) {
  if (l.parcelas > 1) {
    const primeira = somarMeses(l.faturaMes, l.parcelaInicial - l.parcela);
    const ultima = somarMeses(l.faturaMes, l.parcelas - l.parcela);
    const aberta = cartao ? faturaDaCompra(cartao, estado.hoje) : primeira;
    const desde = [somarMeses(aberta, 1), primeira].sort().pop();
    const futuras = diferencaMeses(desde, ultima) + 1;
    const todas = l.parcelas - l.parcelaInicial + 1;
    const resposta = await perguntar('Excluir compra parcelada', `${descrever(l).titulo}, em ${l.parcelas} parcelas. O que você quer excluir?`, [
      futuras > 0 && futuras < todas && { rotulo: `Só as parcelas futuras (${mesCurto(desde)} em diante)`, valor: 'futuras', perigo: true },
      { rotulo: `Tudo (${todas} ${todas === 1 ? 'parcela' : 'parcelas'})`, valor: 'tudo', perigo: true },
    ].filter(Boolean));
    if (!resposta) return null;
    return () => excluirParcelas(l, resposta === 'futuras' ? desde : null);
  }
  const extra = {
    pagamento: 'O valor volta para a conta e a fatura fica em aberto de novo.',
    transferencia: 'O valor volta para a conta de origem.',
  }[l.tipo] || (l.fixoId ? (fixoNoCartao(l) ? 'O fixo fica dispensado neste mês.' : 'O fixo volta a ficar pendente neste mês.') : 'O saldo ou a fatura é corrigido na hora.');
  return await confirmar('Excluir lançamento?', `${descrever(l).titulo}, ${formatar(Math.abs(l.valor))}. ${extra}`, 'Excluir') ? () => excluirLancamento(l) : null;
}

// A tela sempre abre no mês atual e sem filtros, ou com o que veio no endereço.
const f = {};

const simples = (t) => (t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export default {
  titulo: 'Lançamentos',
  espaco: true,
  montar(el, params) {
    Object.assign(f, {
      mes: mesValido(params.get('mes')) ? params.get('mes') : mesDe(estado.hoje),
      categoria: params.get('categoria') || '', conta: params.get('conta') || '', busca: '', pessoa: '', ano: null,
    });
    const topo = h('div', {});
    const filtros = h('div', { class: 'pilha' });
    const resultado = h('div', { class: 'pilha' });
    let aberto = Boolean(f.categoria || f.conta || f.pessoa);
    let assinatura = '';
    const busca = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar', value: f.busca, oninput: () => { f.busca = busca.value; pintarLista(); } });

    async function buscarAno(botao) {
      const ate = f.mes;
      await executar(botao, async () => {
        const snap = await getDocs(query(collection(db, 'lancamentos'), where('mes', '>=', somarMeses(ate, -11)), where('mes', '<=', ate)));
        f.ano = { ate, lista: snap.docs.map(paraObjeto) };
      });
      atualizar();
    }

    function pintarFiltros() {
      const cats = estado.categorias.filter((c) => doEspaco(c)).sort((a, b) => a.nome.localeCompare(b.nome));
      // Qualquer conta pode ter lançamentos nos dois espaços; os cartões não.
      const contas = [...estado.contas.map((c) => ({ ...c, chave: `c:${c.id}` })), ...estado.cartoes.filter((c) => doEspaco(c)).map((c) => ({ ...c, chave: `k:${c.id}` }))];
      // Ao trocar de espaço, um filtro que não existe mais na lista é desfeito.
      if (f.categoria && !cats.some((c) => c.id === f.categoria)) f.categoria = '';
      if (f.conta && !contas.some((c) => c.chave === f.conta)) f.conta = '';
      const novo = JSON.stringify([aberto, f.categoria, f.conta, f.pessoa, cats.map((c) => c.nome), contas.map((c) => c.nome), estado.usuarios.map((u) => u.nome)]);
      if (novo === assinatura) return;
      assinatura = novo;
      const ativos = [f.categoria, f.conta, f.pessoa].filter(Boolean).length;
      const nomeCat = (c) => (estado.espaco === 'tudo' ? `${c.nome} (${NOME_ESPACO[c.espaco]})` : c.nome);
      const sel = (campo, rotulo, opcoes) => {
        const s = seletor([{ valor: '', rotulo }, ...opcoes], f[campo], (v) => { f[campo] = v; pintarFiltros(); pintarLista(); });
        s.setAttribute('aria-label', rotulo);
        return s;
      };
      trocar(filtros,
        h('div', { class: 'linha-campo' }, busca, h('button', {
          type: 'button', class: 'botao', 'aria-expanded': String(aberto), onclick: () => { aberto = !aberto; pintarFiltros(); },
        }, ativos ? `Filtros (${ativos})` : 'Filtros')),
        aberto && [
          sel('categoria', 'Todas as categorias', cats.map((c) => ({ valor: c.id, rotulo: nomeCat(c) }))),
          sel('conta', 'Todas as contas e cartões', contas.map((c) => ({ valor: c.chave, rotulo: c.nome }))),
          sel('pessoa', 'As duas pessoas', estado.usuarios.map((u) => ({ valor: u.id, rotulo: u.nome }))),
          h('button', { type: 'button', class: 'botao', onclick: () => { Object.assign(f, { busca: '', categoria: '', conta: '', pessoa: '', ano: null }); busca.value = ''; atualizar(); } }, 'Limpar filtros'),
        ]);
    }

    function filtrar(lista) {
      const termo = simples(f.busca.trim());
      const digitos = f.busca.replace(/\D/g, '');
      return lista.filter((l) => {
        if (!noEspaco(l, estado.espaco)) return false;
        if (f.categoria && l.categoriaId !== f.categoria) return false;
        if (f.conta && ![`c:${l.contaId}`, `c:${l.contaDestinoId}`, `k:${l.cartaoId}`].includes(f.conta)) return false;
        if (f.pessoa && l.criadoPor !== f.pessoa) return false;
        if (!termo) return true;
        const d = descrever(l);
        return simples(`${d.titulo} ${d.onde}`).includes(termo) || (digitos && /^[\d.,\sr$-]+$/.test(termo) && String(Math.abs(l.valor)).startsWith(digitos));
      });
    }

    function pintarLista() {
      const base = f.ano ? f.ano.lista : lancamentosDoMes(f.mes);
      const lista = filtrar(base);
      const t = totais(lista, estado.espaco);
      const filtrando = f.busca || f.categoria || f.conta || f.pessoa;
      if (!f.ano && !estado.meses.has(f.mes)) { trocar(resultado, h('p', { class: 'texto-suave' }, 'Carregando…')); return; }
      const mais = filtrando && !f.ano && h('button', { type: 'button', class: 'botao', onclick: (e) => buscarAno(e.currentTarget) }, 'Buscar nos últimos 12 meses');
      trocar(resultado,
        f.ano && h('div', { class: 'recado' }, h('span', {}, `Mostrando de ${mesCurto(somarMeses(f.ano.ate, -11))} a ${mesCurto(f.ano.ate)}, como estava na hora da busca. `,
          h('button', { type: 'button', class: 'ligacao', onclick: () => { f.ano = null; atualizar(); } }, 'Voltar ao mês'))),
        lista.length > 0 && cartaoTela(null, null, h('div', { class: 'dupla' },
          h('div', {}, h('small', {}, 'Receitas'), dinheiro(t.receita, 'entra')),
          h('div', {}, h('small', {}, 'Despesas'), dinheiro(t.despesa, 'sai')))),
        lista.length ? cartaoTela(null, null, porDia(lista))
          : filtrando ? vazio('Nada encontrado', 'Nenhum lançamento combina com a busca e os filtros.')
            : vazio('Nenhum lançamento neste mês', 'Registre um gasto, uma receita ou uma transferência.', 'Novo lançamento', () => abrirLancamento()),
        mais);
    }

    function atualizar() {
      ouvirMes(f.mes);
      trocar(topo, navegadorMes(f.mes, (m) => { f.mes = m; f.ano = null; atualizar(); }));
      topo.hidden = Boolean(f.ano);
      pintarFiltros();
      pintarLista();
    }
    trocar(el, topo, filtros, resultado);
    return atualizar;
  },
};
