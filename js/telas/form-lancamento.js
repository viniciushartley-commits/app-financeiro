// Formulário de receita, despesa (conta ou cartão), estorno e transferência.
import { h, trocar } from '../ui/dom.js';
import {
  abrirFolha, avisar, campo, campoDinheiro, chave, escolha, executar, exibir, ligacao, seletor,
} from '../ui/componentes.js';
import {
  estado, achar, cartoesAtivos, categoriasDe, contasAtivas, contasParaEscolher, gravarLocal, lerLocal, NOME_ESPACO,
} from '../estado.js';
import { Aviso, criarLancamentos, editarLancamento, editarTodasParcelas, idParcela, novoId } from '../dados.js';
import { dataCompleta, dataValida, mesCurto, somarDias, somarMeses } from '../dominio/datas.js';
import { dividir, formatar } from '../dominio/dinheiro.js';
import { faturaDaCompra, montarParcelas } from '../dominio/faturas.js';
import { contaNoEspaco, espacosDasContas } from '../dominio/lancamentos.js';
import { camposPartes, partesNasParcelas } from '../dominio/partes.js';
import { escolhaPartes } from './form-partes.js';

const intervalo = (n) => Array.from({ length: n }, (_, i) => i + 1);

/** Categorias mais usadas nos meses carregados aparecem primeiro. */
function porUso(categorias) {
  const uso = new Map();
  for (const lista of estado.meses.values()) for (const l of lista) uso.set(l.categoriaId, (uso.get(l.categoriaId) || 0) + 1);
  return categorias.map((c, i) => [c, i]).sort(([a, i], [b, j]) => (uso.get(b.id) || 0) - (uso.get(a.id) || 0) || i - j).map(([c]) => c);
}

/** Escolha de categoria: mostra as primeiras e abre o resto quando pedido. */
export function escolhaCategoria(espaco, tipo, atual, aoEscolher) {
  const el = h('div', { class: 'campo' });
  el.valor = atual;
  let todas = false;
  const pintar = () => {
    let lista = porUso(categoriasDe(espaco, tipo));
    const usada = achar('categorias', el.valor);
    if (usada && !lista.includes(usada) && usada.espaco === espaco && usada.tipo === tipo) lista = [usada, ...lista];
    const cabem = todas ? lista : lista.filter((c, i) => i < 8 || c.id === el.valor);
    trocar(el, h('span', { class: 'rotulo' }, 'Categoria'),
      lista.length ? escolha(cabem.map((c) => ({ valor: c.id, rotulo: c.nome, icone: c.icone })), el.valor,
        (v) => { el.valor = v; aoEscolher?.(v); }, { classe: 'fichas', rotulo: 'Categoria' })
        : h('p', { class: 'texto-suave' }, 'Nenhuma categoria aqui. ', ligacao('Criar categorias', '#/categorias')),
      cabem.length < lista.length && h('button', { type: 'button', class: 'ligacao', onclick: () => { todas = true; pintar(); } }, 'Ver todas'));
  };
  pintar();
  return el;
}

/** Fichas com todas as contas ativas (c:id) e os cartões do espaço (k:id). */
export function escolhaOrigem(espaco, rotulo, atual, { cartoes = false, soCartoes = false, manter } = {}, aoEscolher) {
  const opcoes = [];
  if (!soCartoes) for (const c of contasParaEscolher(espaco)) {
    opcoes.push({ valor: `c:${c.id}`, rotulo: contaNoEspaco(c, espaco) ? c.nome : `${c.nome} (${NOME_ESPACO[c.espaco]})`, cor: c.cor });
  }
  if (cartoes || soCartoes) for (const c of cartoesAtivos(espaco)) opcoes.push({ valor: `k:${c.id}`, rotulo: c.nome, icone: '💳' });
  // Ao editar, mantém visível a conta ou o cartão já arquivado.
  if (manter && !opcoes.some((o) => o.valor === manter)) {
    const item = achar(manter[0] === 'k' ? 'cartoes' : 'contas', manter.slice(2));
    if (item) opcoes.unshift({ valor: manter, rotulo: item.nome, cor: item.cor });
  }
  const valor = opcoes.some((o) => o.valor === atual) ? atual : opcoes[0]?.valor ?? null;
  const grupo = escolha(opcoes, valor, aoEscolher, { classe: 'fichas', rotulo });
  const el = h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, rotulo), opcoes.length ? grupo
    : h('p', { class: 'texto-suave' }, 'Nenhuma conta aqui. ', ligacao('Criar conta', '#/contas')));
  Object.defineProperty(el, 'valor', { get: () => grupo.valor });
  return el;
}

export function escolhaData(atual, rotulo = 'Data') {
  const { hoje } = estado;
  const ontem = somarDias(hoje, -1);
  const entrada = h('input', { type: 'date', max: hoje, value: atual, 'aria-label': rotulo });
  const caixa = h('div', { hidden: atual === hoje || atual === ontem }, entrada);
  const el = h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, rotulo),
    escolha([{ valor: hoje, rotulo: 'Hoje' }, { valor: ontem, rotulo: 'Ontem' }, { valor: 'outra', rotulo: 'Outra data' }],
      [hoje, ontem].includes(atual) ? atual : 'outra', (v) => {
        caixa.hidden = v !== 'outra';
        if (v !== 'outra') entrada.value = v;
        el.aoMudar?.(entrada.value);
      }, { rotulo }), caixa);
  entrada.addEventListener('change', () => el.aoMudar?.(entrada.value));
  Object.defineProperty(el, 'valor', { get: () => entrada.value });
  el.conferir = () => {
    if (!dataValida(entrada.value)) throw new Aviso('Escolha uma data válida.');
    if (entrada.value > hoje) throw new Aviso('A data não pode ser no futuro. Para algo que ainda vai vencer, use a aba Fixos.');
    return entrada.value;
  };
  return el;
}

export function abrirLancamento({ antigo = null, tipo = 'despesa', espaco, origem } = {}) {
  const ehParcela = antigo?.parcelas > 1;
  const s = {
    tipo: antigo ? (antigo.tipo === 'estorno' ? 'despesa' : antigo.tipo) : tipo,
    espaco: antigo?.espaco || espaco || (estado.espaco === 'tudo' ? lerLocal('ultimoEspaco', 'casa') : estado.espaco),
    categoriaId: antigo?.categoriaId || null,
    origem: antigo ? (antigo.cartaoId ? `k:${antigo.cartaoId}` : `c:${antigo.contaId}`) : origem || null,
    destino: antigo?.contaDestinoId ? `c:${antigo.contaDestinoId}` : null,
    estorno: antigo?.tipo === 'estorno', parcelas: 1, modo: 'total', andamento: false, atual: 1,
    fatura: antigo?.faturaMes || null,
  };

  abrirFolha(antigo ? 'Editar lançamento' : 'Novo lançamento', (fechar) => {
    const valor = campoDinheiro({ valor: antigo?.valor || 0, grande: true, aoMudar: () => { pintarResumo(); partes.recalcular(); } });
    const partes = escolhaPartes(antigo?.partes, () => valor.centavos);
    valor.autofocus = !antigo;
    const data = escolhaData(antigo?.data || estado.hoje);
    const obs = h('input', { maxlength: '120', value: antigo?.obs || '', placeholder: 'Opcional', autocomplete: 'off' });
    const meio = h('div', { class: 'pilha' });
    const extras = h('div', { class: 'pilha' });
    const resumo = h('small', { 'aria-live': 'polite' });
    const todas = chave('Mudar categoria e observação em todas as parcelas', false);
    let categoria; let conta; let destino;

    const cartao = () => (conta?.valor?.startsWith('k:') ? achar('cartoes', conta.valor.slice(2)) : null);

    function pintarMeio() {
      if (s.tipo === 'transferencia') {
        const contas = contasAtivas('tudo');
        const opcoes = (lista) => ['ambos', 'casa', 'loja'].map((e) => ({
          grupo: NOME_ESPACO[e],
          opcoes: lista.filter((c) => c.espaco === e).map((c) => ({ valor: `c:${c.id}`, rotulo: `${c.nome} (${exibir(c.saldo)})` })),
        })).filter((g) => g.opcoes.length);
        for (const id of [antigo?.contaId, antigo?.contaDestinoId]) {
          const c = id && achar('contas', id);
          if (c && !contas.includes(c)) contas.push(c);
        }
        const de = contas.find((c) => `c:${c.id}` === s.origem) || contas.find((c) => contaNoEspaco(c, s.espaco)) || contas[0];
        const para = contas.find((c) => `c:${c.id}` === s.destino) || contas.find((c) => c !== de);
        const selDe = seletor(opcoes(contas), de && `c:${de.id}`, (v) => { s.origem = v; });
        const selPara = seletor(opcoes(contas), para && `c:${para.id}`, (v) => { s.destino = v; });
        conta = { get valor() { return selDe.value; } };
        destino = { get valor() { return selPara.value; } };
        trocar(meio, contas.length > 1 ? [campo('Sai de', selDe), campo('Entra em', selPara)]
          : h('p', { class: 'texto-suave' }, 'Para transferir é preciso ter pelo menos duas contas. ', ligacao('Criar conta', '#/contas')));
        pintarExtras();
        return;
      }
      categoria = escolhaCategoria(s.espaco, s.tipo, s.categoriaId, (v) => { s.categoriaId = v; });
      const guardada = lerLocal(`origem.${s.espaco}.${s.tipo}`, null);
      conta = escolhaOrigem(s.espaco, s.tipo === 'receita' ? 'Entrou em' : 'Pago com', s.origem || guardada, {
        cartoes: s.tipo === 'despesa', soCartoes: antigo?.tipo === 'estorno',
        manter: antigo && (s.origem?.startsWith('c:') || s.espaco === antigo.espaco) && s.origem,
      }, (v) => { s.origem = v; s.fatura = null; pintarExtras(); });
      trocar(meio,
        // O espaço é sempre da escolha da pessoa; parcela, estorno e fixo já têm o seu.
        !ehParcela && !antigo?.fixoId && antigo?.tipo !== 'estorno' && escolha([{ valor: 'casa', rotulo: 'Casa' }, { valor: 'loja', rotulo: 'Loja' }], s.espaco,
          (v) => {
            Object.assign(s, { espaco: v, categoriaId: null, origem: s.origem?.startsWith('c:') ? s.origem : null, fatura: null });
            pintarMeio();
          }, { rotulo: 'Espaço' }),
        categoria, !ehParcela && conta);
      pintarExtras();
    }

    function pintarExtras() {
      partes.hidden = s.tipo !== 'despesa' || s.estorno;
      const c = s.tipo === 'despesa' && !ehParcela && cartao();
      if (!c) { trocar(extras); return; }
      const automatica = faturaDaCompra(c, data.valor || estado.hoje);
      const meses = [...new Set([-1, 0, 1, 2].map((i) => somarMeses(automatica, i)).concat(s.fatura || automatica))].sort();
      const fatura = seletor(meses.map((m) => ({ valor: m, rotulo: m === automatica ? `${mesCurto(m)} ✓` : mesCurto(m) })),
        s.fatura || automatica, (v) => { s.fatura = v; pintarResumo(); });
      const parcelas = seletor(intervalo(99).map((n) => ({ valor: n, rotulo: n === 1 ? 'À vista' : `${n}x` })), s.parcelas, (v) => {
        s.parcelas = Number(v);
        s.atual = Math.min(s.atual, s.parcelas);
        pintarExtras();
      });
      const parcelado = !antigo && !s.estorno && s.parcelas > 1;
      trocar(extras,
        h('div', { class: antigo || s.estorno ? 'pilha' : 'lado-a-lado' },
          !antigo && !s.estorno && campo('Parcelas', parcelas),
          campo(parcelado && s.andamento ? `Fatura da parcela ${s.atual}` : 'Fatura que vence em', fatura)),
        parcelado && escolha([{ valor: 'total', rotulo: 'Valor total' }, { valor: 'parcela', rotulo: 'Valor da parcela' }], s.modo,
          (v) => { s.modo = v; pintarResumo(); }, { rotulo: 'O valor digitado é' }),
        parcelado && chave('Compra já em andamento', s.andamento, (v) => { s.andamento = v; s.atual = v ? Math.max(2, s.atual) : 1; pintarExtras(); },
          'Lança só as parcelas que faltam.'),
        parcelado && s.andamento && campo('Próxima parcela a lançar',
          seletor(intervalo(s.parcelas).map((n) => ({ valor: n, rotulo: `${n} de ${s.parcelas}` })), s.atual, (v) => { s.atual = Number(v); pintarExtras(); })),
        resumo,
        !antigo && chave('É um estorno (devolução)', s.estorno, (v) => { s.estorno = v; s.parcelas = 1; s.andamento = false; s.atual = 1; pintarExtras(); },
          'Diminui a fatura e o gasto da categoria.'));
      extras.fatura = fatura;
      pintarResumo();
    }

    function pintarResumo() {
      const v = valor.centavos;
      if (s.parcelas < 2 || !v || !extras.fatura) { resumo.textContent = ''; return; }
      const ps = s.modo === 'parcela' ? Array(s.parcelas).fill(v) : dividir(v, s.parcelas);
      const texto = ps[0] === ps[ps.length - 1] ? `${s.parcelas}x de ${formatar(ps[0])}`
        : `${ps.filter((x) => x === ps[0]).length}x de ${formatar(ps[0])} e ${ps.filter((x) => x !== ps[0]).length}x de ${formatar(ps[ps.length - 1])}`;
      const primeira = extras.fatura.value;
      resumo.textContent = `${texto}, total ${formatar(ps.reduce((a, b) => a + b, 0))}. ${s.atual > 1 ? `Lança as ${s.parcelas - s.atual + 1} que faltam, nas` : 'Entra nas'} faturas de ${mesCurto(primeira)} a ${mesCurto(somarMeses(primeira, s.parcelas - s.atual))}.`;
    }

    data.aoMudar = () => { s.fatura = null; pintarExtras(); };

    async function salvar() {
      const v = valor.centavos;
      if (!v) { valor.focus(); throw new Aviso('Digite o valor.'); }
      const quando = ehParcela ? antigo.data : data.conferir();
      const deOutros = partes.hidden ? [] : partes.conferir();
      const l = {
        tipo: s.tipo, valor: v, data: quando, espaco: s.espaco, obs: obs.value.trim(),
        categoriaId: null, contaId: null, contaDestinoId: null, espacoDestino: null, cartaoId: null, faturaMes: null,
      };
      if (s.tipo === 'transferencia') {
        l.contaId = conta.valor?.slice(2);
        l.contaDestinoId = destino.valor?.slice(2);
        if (!l.contaId || !l.contaDestinoId) throw new Aviso('Crie pelo menos duas contas para transferir.');
        if (l.contaId === l.contaDestinoId) throw new Aviso('Escolha duas contas diferentes.');
        Object.assign(l, espacosDasContas(achar('contas', l.contaId), achar('contas', l.contaDestinoId)));
      } else {
        l.categoriaId = categoria.valor;
        if (!l.categoriaId) throw new Aviso('Escolha uma categoria.');
        if (ehParcela) {
          if (todas.entrada.checked) {
            if (v !== antigo.valor) throw new Aviso('Para mudar todas as parcelas, mantenha o valor e altere só a categoria e a observação.');
            if (JSON.stringify(deOutros) !== JSON.stringify(antigo.partes || [])) throw new Aviso('A parte de outra pessoa muda uma parcela por vez. Desligue "todas as parcelas".');
            await editarTodasParcelas(antigo, { categoriaId: l.categoriaId, obs: l.obs });
          } else await editarLancamento(antigo, { valor: v, categoriaId: l.categoriaId, obs: l.obs, ...camposPartes(deOutros) });
          return;
        }
        if (!conta.valor) throw new Aviso('Crie uma conta antes de lançar.');
        const k = cartao();
        if (k) {
          l.cartaoId = k.id;
          l.faturaMes = extras.fatura.value;
          if (s.estorno) l.tipo = 'estorno';
        } else l.contaId = conta.valor.slice(2);
      }
      if (antigo) { await editarLancamento(antigo, { ...l, ...camposPartes(deOutros) }); return; }
      const comPartes = (p) => (p?.length ? camposPartes(p) : {});
      if (l.cartaoId && s.parcelas > 1) {
        const grupoId = novoId();
        const valores = s.modo === 'parcela' ? Array(s.parcelas).fill(v) : dividir(v, s.parcelas);
        // No valor da parcela, a parte digitada também é por parcela.
        const divididas = !deOutros.length ? [] : s.modo === 'parcela' ? valores.map(() => deOutros) : partesNasParcelas(deOutros, valores);
        criarLancamentos(montarParcelas({
          valor: v, modo: s.modo, parcelas: s.parcelas, atual: s.atual, data: quando, faturaInicial: l.faturaMes,
        }).map((p) => ({ ...l, ...p, id: idParcela(grupoId, p.parcela), grupoId, parcelaInicial: s.atual, ...comPartes(divididas[p.parcela - 1]) })));
      } else criarLancamentos([{ ...l, ...comPartes(deOutros) }]);
      if (s.tipo !== 'transferencia') gravarLocal(`origem.${s.espaco}.${s.tipo}`, conta.valor);
      gravarLocal('ultimoEspaco', s.espaco);
    }

    const botao = h('button', { class: 'botao primario' }, 'Salvar');
    pintarMeio();
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        if (await executar(botao, salvar)) { fechar(); avisar(antigo ? 'Alteração salva.' : 'Lançamento salvo.'); }
      },
    },
    !antigo && escolha([{ valor: 'despesa', rotulo: 'Despesa' }, { valor: 'receita', rotulo: 'Receita' }, { valor: 'transferencia', rotulo: 'Transferência' }], s.tipo,
      (v) => { Object.assign(s, { tipo: v, categoriaId: null, origem: null, fatura: null, estorno: false, parcelas: 1, atual: 1, andamento: false }); pintarMeio(); }, { rotulo: 'Tipo' }),
    valor,
    ehParcela && h('p', { class: 'texto-suave' }, `Parcela ${antigo.parcela} de ${antigo.parcelas}, de ${dataCompleta(antigo.data)}, na fatura de ${mesCurto(antigo.faturaMes)}. Para trocar o cartão, a data ou o número de parcelas, exclua a compra e lance de novo.`),
    meio,
    !ehParcela && data,
    extras,
    partes,
    campo('Observação', obs),
    ehParcela && todas,
    h('div', { class: 'fixo-embaixo' }, botao));
  });
}
