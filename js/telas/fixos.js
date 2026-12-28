import { h, trocar, icone } from '../ui/dom.js';
import {
  abrirFolha, avisar, campo, campoDinheiro, cartaoTela, confirmar, dinheiro, escolha, executar, navegadorMes, seletor, vazio,
} from '../ui/componentes.js';
import { estado, achar, doEspaco, lerLocal, NOME_ESPACO } from '../estado.js';
import {
  Aviso, buscarLancamento, excluirFixo, mudarMesDoFixo, pagarFixo, salvar,
} from '../dados.js';
import { dataCompleta, dataCurta, diferencaMeses, mesCurto, mesDe, nomeMes, somarMeses } from '../dominio/datas.js';
import { formatar } from '../dominio/dinheiro.js';
import {
  dataEm, emAberto, fimPorParcelas, mudarValorDesde, ocorreEm, parcelaEm, situacaoFixo, totalFixos, vaiNoCartao, valorEm,
} from '../dominio/fixos.js';
import { escolhaEspaco } from './contas.js';
import { escolhaCategoria, escolhaData, escolhaOrigem } from './form-lancamento.js';
import { abrirDetalhe } from './lancamentos.js';
import { partesDoFixo, somaPartes } from '../dominio/partes.js';
import { escolhaPartes } from './form-partes.js';

const NOME = { pago: 'Pago', recebido: 'Recebido', pendente: 'Pendente', atrasado: 'Atrasado', pulado: 'Dispensado', cartao: 'Na fatura', previsto: 'Vai à fatura' };

function etiqueta(f, mes) {
  const s = situacaoFixo(f, mes, estado.hoje);
  let nome = NOME[s];
  if (s === 'pago' && f.tipo === 'receita') nome = NOME.recebido;
  if (vaiNoCartao(f, mes)) nome = { pago: NOME.cartao, pendente: NOME.previsto }[s] || nome;
  return h('span', { class: `etiqueta ${s}` }, nome);
}
const forma = (f) => achar(f.cartaoId ? 'cartoes' : 'contas', f.cartaoId || f.contaId)?.nome || 'Conta removida';

export function linhaFixo(f, mes, comMes = false) {
  const n = parcelaEm(f, mes);
  return h('button', { type: 'button', class: 'item', onclick: () => abrirFixo(f.id, mes) },
    h('span', { class: 'selo', 'aria-hidden': 'true' }, achar('categorias', f.categoriaId)?.icone || icone('fixos')),
    h('span', { class: 'item-texto' }, h('span', {}, f.nome),
      h('small', {}, [comMes ? dataCompleta(dataEm(f, mes)) : `Dia ${Number(dataEm(f, mes).slice(8))}`, forma(f), n && `${n} de ${f.parcelas}`].filter(Boolean).join(' · '))),
    h('span', { class: 'item-lado' }, dinheiro(valorEm(f, mes), f.tipo === 'receita' ? 'entra' : ''), etiqueta(f, mes)));
}

export function pagarOuReceber(f, mes) {
  const verbo = f.tipo === 'receita' ? 'Receber' : 'Pagar';
  abrirFolha(`${verbo} ${f.nome}`, (fechar) => {
    const valor = campoDinheiro({ valor: valorEm(f, mes), grande: true });
    const conta = escolhaOrigem(f.espaco, f.tipo === 'receita' ? 'Entrou em' : 'Pagar com a conta',
      f.contaId ? `c:${f.contaId}` : lerLocal(`origem.${f.espaco}.${f.tipo}`, null));
    const data = escolhaData(estado.hoje);
    const botao = h('button', { class: 'botao primario' }, verbo);
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const ok = await executar(botao, async () => {
          if (!valor.centavos) throw new Aviso('Digite o valor.');
          if (!conta.valor) throw new Aviso('Crie uma conta antes.');
          await pagarFixo(f, mes, { valor: valor.centavos, data: data.conferir(), conta: achar('contas', conta.valor.slice(2)) });
        });
        if (ok) { fechar(); avisar(f.tipo === 'receita' ? 'Recebimento registrado.' : 'Pagamento registrado.'); }
      },
    }, h('p', { class: 'texto-suave' }, `${NOME_ESPACO[f.espaco]}, referente a ${nomeMes(mes)}, com vencimento em ${dataCompleta(dataEm(f, mes))}. Se o valor deste mês foi outro, corrija aqui.`),
    valor, conta, data, h('div', { class: 'fixo-embaixo' }, botao));
  });
}

function mudarValor(f, mes) {
  abrirFolha(`Mudar valor de ${f.nome}`, (fechar) => {
    const valor = campoDinheiro({ valor: valorEm(f, mes), grande: true });
    const alcance = escolha([{ valor: 'mes', rotulo: `Só em ${mesCurto(mes)}` }, { valor: 'diante', rotulo: `De ${mesCurto(mes)} em diante` }], 'mes', null, { rotulo: 'Vale para' });
    const botao = h('button', { class: 'botao primario' }, 'Salvar');
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const ok = await executar(botao, () => {
          if (!valor.centavos) throw new Aviso('Digite o valor.');
          if (alcance.valor === 'mes') mudarMesDoFixo(f, mes, { valor: valor.centavos });
          else mudarMesDoFixo(f, mes, { valor: null }, { valores: mudarValorDesde(f.valores, mes, valor.centavos) });
        });
        if (ok) { fechar(); avisar('Valor alterado.'); }
      },
    }, valor, alcance, botao);
  });
}

function encerrar(f) {
  abrirFolha(`Encerrar ${f.nome}`, (fechar) => {
    const atual = mesDe(estado.hoje);
    const meses = Array.from({ length: 13 }, (_, i) => somarMeses(atual, i)).filter((m) => m >= f.inicio);
    if (!meses.length) meses.push(f.inicio);
    const pago = Boolean(f.meses?.[atual]?.lancId);
    const mes = seletor(meses.map((m) => ({ valor: m, rotulo: nomeMes(m) })), pago && meses[1] ? meses[1] : meses[0]);
    return [
      h('p', { class: 'texto-suave' }, 'O fixo deixa de aparecer a partir do mês escolhido. O que já foi pago continua no histórico.'),
      campo('Encerrar a partir de', mes),
      h('button', { type: 'button', class: 'botao primario', onclick: () => {
        salvar('fixos', f.id, { fim: somarMeses(mes.value, -1) });
        fechar();
        avisar('Fixo encerrado.');
      } }, 'Encerrar'),
    ];
  });
}

export function abrirFixo(id, mes) {
  const f = achar('fixos', id);
  if (!f) return;
  const s = situacaoFixo(f, mes, estado.hoje);
  const noCartao = vaiNoCartao(f, mes);
  const n = parcelaEm(f, mes);
  const deOutros = f.tipo === 'despesa' ? partesDoFixo(f, valorEm(f, mes)) : [];
  abrirFolha(f.nome, (fechar) => {
    const depois = (fn) => () => { fechar(); fn(); };
    const dado = (a, b) => h('div', { class: 'conta-linha' }, h('span', { class: 'texto-suave' }, a), h('span', {}, b));
    const ver = h('button', { type: 'button', class: 'botao primario', onclick: async () => {
      let l;
      if (await executar(ver, async () => { l = await buscarLancamento(f.meses[mes].lancId); })) { fechar(); abrirDetalhe(l); }
    } }, 'Ver lançamento');
    const excluir = h('button', { type: 'button', class: 'botao perigo', onclick: async () => {
      if (!await confirmar('Excluir fixo?', 'Só é possível se nenhum mês tiver sido pago. Para parar de cobrar, use Encerrar.', 'Excluir')) return;
      if (await executar(excluir, () => excluirFixo(f))) { fechar(); avisar('Fixo excluído.'); }
    } }, 'Excluir');
    return [
      h('div', { class: 'conta-linha' }, h('span', { class: 'destaque' }, dinheiro(valorEm(f, mes), f.tipo === 'receita' ? 'entra' : '')), etiqueta(f, mes)),
      h('div', { class: 'pilha' },
        dado('Mês', nomeMes(mes)), dado(noCartao ? 'Data da cobrança' : 'Vencimento', dataCompleta(dataEm(f, mes))),
        dado(f.cartaoId ? 'Cartão' : 'Conta', forma(f)),
        n && dado('Parcela', `${n} de ${f.parcelas}`),
        f.fim && dado('Termina em', nomeMes(f.fim)),
        f.tipo === 'despesa' && dado('Tipo', f.classe === 'cortavel' ? 'Cortável' : 'Essencial'),
        dado('Espaço', NOME_ESPACO[f.espaco]),
        deOutros.length > 0 && [deOutros.map((p) => dado(`Parte de ${p.nome}`, formatar(p.valor))), dado('Sua parte', formatar(valorEm(f, mes) - somaPartes({ partes: deOutros })))]),
      noCartao && s === 'pendente' && h('small', {}, 'No cartão, ele entra sozinho na fatura quando a data chega e o app está aberto com internet.'),
      h('div', { class: 'pilha' },
        s === 'pago' ? ver : !noCartao && s !== 'pulado' && h('button', { type: 'button', class: 'botao primario', onclick: depois(() => pagarOuReceber(f, mes)) }, f.tipo === 'receita' ? 'Receber' : 'Pagar'),
        s !== 'pago' && h('button', { type: 'button', class: 'botao', onclick: depois(() => mudarValor(f, mes)) }, 'Mudar valor'),
        s !== 'pago' && h('button', { type: 'button', class: 'botao', onclick: () => { mudarMesDoFixo(f, mes, { pulado: s === 'pulado' ? null : true }); fechar(); avisar(s === 'pulado' ? 'Fixo de volta neste mês.' : 'Fixo dispensado neste mês.'); } },
          s === 'pulado' ? 'Voltar a contar neste mês' : 'Dispensar neste mês'),
        h('button', { type: 'button', class: 'botao', onclick: depois(() => formularioFixo(f)) }, 'Editar fixo'),
        h('div', { class: 'lado-a-lado' }, h('button', { type: 'button', class: 'botao', onclick: depois(() => encerrar(f)) }, 'Encerrar'), excluir)),
    ];
  });
}

export function formularioFixo(f = null) {
  const atual = mesDe(estado.hoje);
  const historico = Object.values(f?.meses || {}).some((m) => m.lancId);
  const s = {
    tipo: f?.tipo || 'despesa', espaco: f?.espaco || (estado.espaco === 'loja' ? 'loja' : 'casa'),
    termino: f?.fim ? (f.parcelas && f.fim === fimPorParcelas(f.inicio, f.parcelas) ? 'parcelas' : 'mes') : 'nunca',
    origem: f ? (f.cartaoId ? `k:${f.cartaoId}` : `c:${f.contaId}`) : null, categoriaId: f?.categoriaId || null,
  };
  abrirFolha(f ? 'Editar fixo' : 'Novo fixo', (fechar) => {
    const nome = h('input', { maxlength: '60', value: f?.nome || '', autocomplete: 'off', placeholder: 'Ex.: Aluguel, internet, streaming' });
    const valor = campoDinheiro({ rotulo: 'Valor por mês', aoMudar: () => partes.recalcular() });
    // Ao editar, as partes são mostradas para o valor de hoje do fixo.
    const valorHoje = f && valorEm(f, atual < f.inicio ? f.inicio : atual);
    const partes = escolhaPartes(f && partesDoFixo(f, valorHoje), () => (f ? valorHoje : valor.centavos));
    const dia = seletor(Array.from({ length: 31 }, (_, i) => ({ valor: i + 1, rotulo: `Dia ${i + 1}` })), f?.dia || 5);
    const classe = escolha([{ valor: 'essencial', rotulo: 'Essencial' }, { valor: 'cortavel', rotulo: 'Cortável' }], f?.classe || 'essencial', null, { rotulo: 'Essencial ou cortável' });
    const meio = h('div', { class: 'pilha' });
    const fim = h('div', { class: 'pilha' });
    let categoria; let origem; let inicio; let parcelas; let ultimo;

    function pintarMeio() {
      partes.hidden = s.tipo !== 'despesa';
      categoria = escolhaCategoria(s.espaco, s.tipo, s.categoriaId, (v) => { s.categoriaId = v; });
      origem = escolhaOrigem(s.espaco, s.tipo === 'receita' ? 'Entra em' : 'Pago com', s.origem, { cartoes: s.tipo === 'despesa', manter: f && s.origem }, (v) => { s.origem = v; pintarFim(); });
      s.origem = origem.valor;
      trocar(meio, categoria, origem,
        s.tipo === 'despesa' && h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Este gasto é'), classe,
          h('small', {}, 'Cortável é o que daria para cancelar, como streaming e assinaturas. Ele aparece no simulador.')));
      pintarFim();
    }
    function pintarFim() {
      const antes = inicio?.value || f?.inicio || atual;
      const noCartao = s.origem?.startsWith('k:');
      const lista = Array.from({ length: noCartao ? 13 : 25 }, (_, i) => somarMeses(atual, noCartao ? i : i - 12));
      if (f && !lista.includes(f.inicio)) lista.unshift(f.inicio);
      inicio = seletor(lista.map((m) => ({ valor: m, rotulo: nomeMes(m) })), lista.includes(antes) ? antes : atual, () => pintarFim());
      inicio.disabled = historico;
      const guardado = parcelas?.value || f?.parcelas || 12;
      parcelas = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '600', value: String(guardado) });
      const meses = Array.from({ length: 121 }, (_, i) => somarMeses(inicio.value, i));
      const ultimoAntes = ultimo?.value || f?.fim;
      if (ultimoAntes && !meses.includes(ultimoAntes)) meses.push(ultimoAntes);
      ultimo = seletor(meses.sort().map((m) => ({ valor: m, rotulo: nomeMes(m) })), ultimoAntes || somarMeses(inicio.value, 11));
      trocar(fim,
        campo('Começa em', inicio, historico ? 'Não muda mais porque já há meses pagos.' : noCartao ? null : 'Se o deste mês já foi pago, comece no mês que vem.'),
        campo('Termina', seletor([{ valor: 'nunca', rotulo: 'Sem data para acabar' }, { valor: 'parcelas', rotulo: 'Depois de várias parcelas' }, { valor: 'mes', rotulo: 'Em um mês certo' }], s.termino, (v) => { s.termino = v; pintarFim(); fim.lastElementChild.scrollIntoView({ block: 'nearest' }); })),
        s.termino === 'parcelas' && campo('Quantas parcelas', parcelas, 'Contando a partir do mês em que começa.'),
        s.termino === 'mes' && campo('Último mês', ultimo));
    }

    const botao = h('button', { class: 'botao primario' }, 'Salvar');
    pintarMeio();
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const ok = await executar(botao, () => {
          if (!nome.value.trim()) throw new Aviso('Dê um nome para o fixo.');
          if (!f && !valor.centavos) throw new Aviso('Digite o valor.');
          if (!categoria.valor) throw new Aviso('Escolha uma categoria.');
          if (!origem.valor) throw new Aviso('Crie uma conta antes de cadastrar um fixo.');
          const cartaoId = origem.valor.startsWith('k:') ? origem.valor.slice(2) : null;
          const n = Number(parcelas.value);
          const deOutros = partes.hidden ? [] : partes.conferir();
          if (s.termino === 'parcelas' && (!Number.isInteger(n) || n < 1 || n > 600)) throw new Aviso('Digite um número de parcelas entre 1 e 600.');
          if (s.termino === 'mes' && ultimo.value < inicio.value) throw new Aviso('O último mês não pode ser antes do início.');
          const campos = {
            tipo: s.tipo, espaco: s.espaco, nome: nome.value.trim(), dia: Number(dia.value), categoriaId: categoria.valor,
            contaId: cartaoId ? null : origem.valor.slice(2), cartaoId,
            // Ao passar para o cartão, só os meses daqui em diante entram na fatura.
            cartaoDesde: cartaoId ? (f ? (f.cartaoId ? f.cartaoDesde || f.inicio : atual) : inicio.value) : null,
            classe: s.tipo === 'despesa' ? classe.valor : null, inicio: inicio.value,
            fim: { nunca: null, parcelas: fimPorParcelas(inicio.value, n || 1), mes: ultimo.value }[s.termino],
            parcelas: s.termino === 'parcelas' ? n : null,
            partes: deOutros.length ? deOutros : null, partesBase: deOutros.length ? (f ? valorHoje : valor.centavos) : null,
          };
          if (f) {
            if (campos.inicio !== f.inicio) campos.valores = [{ ...f.valores[0], desde: [campos.inicio, f.valores[0].desde].sort()[0] }, ...f.valores.slice(1)];
            salvar('fixos', f.id, campos);
          } else salvar('fixos', null, { ...campos, valores: [{ desde: inicio.value, valor: valor.centavos }], meses: {} });
        });
        if (ok) { fechar(); avisar('Fixo salvo.'); }
      },
    },
    !f && [
      escolha([{ valor: 'despesa', rotulo: 'Gasto' }, { valor: 'receita', rotulo: 'Receita' }], s.tipo, (v) => { Object.assign(s, { tipo: v, categoriaId: null, origem: null }); pintarMeio(); }, { rotulo: 'Tipo' }),
      escolhaEspaco(s.espaco, (v) => { Object.assign(s, { espaco: v, categoriaId: null, origem: s.origem?.startsWith('c:') ? s.origem : null }); pintarMeio(); })],
    campo('Nome', nome),
    h('div', { class: f ? 'pilha' : 'lado-a-lado' }, !f && campo('Valor por mês', valor), campo('Dia', dia)),
    meio, partes, fim, h('div', { class: 'fixo-embaixo' }, botao));
  });
}

let mesVisto = null;

export default {
  titulo: 'Fixos',
  espaco: true,
  montar(el) {
    mesVisto = mesDe(estado.hoje);
    const atualizar = () => {
      const mes = mesVisto;
      const atual = mesDe(estado.hoje);
      const todos = estado.fixos.filter((f) => doEspaco(f));
      const novo = h('button', { type: 'button', class: 'botao primario', onclick: () => formularioFixo() }, 'Novo fixo');
      if (!todos.length) {
        trocar(el, vazio('Nenhum fixo por aqui', 'Cadastre o que se repete todo mês: aluguel, luz, internet, salário. O app avisa o que está para vencer.', 'Criar fixo', () => formularioFixo()));
        return;
      }
      const ordem = (a, b) => a.dia - b.dia || a.nome.localeCompare(b.nome);
      const doMes = todos.filter((f) => ocorreEm(f, mes)).sort(ordem);
      const t = totalFixos(todos, mes);
      const antigos = mes === atual ? todos.flatMap((f) => emAberto(f, somarMeses(atual, -1), estado.hoje).filter((o) => o.situacao === 'atrasado')) : [];
      const faltam = doMes.filter((f) => ['pendente', 'atrasado'].includes(situacaoFixo(f, mes, estado.hoje)) && f.tipo === 'despesa').reduce((soma, f) => soma + valorEm(f, mes), 0);
      const grupo = (titulo, lista) => lista.length > 0 && cartaoTela(titulo, null, h('div', { class: 'itens' }, lista.map((f) => linhaFixo(f, mes))));
      const encerrados = todos.filter((f) => f.fim && f.fim < atual);
      trocar(el,
        navegadorMes(mes, (m) => { mesVisto = m; atualizar(); }),
        cartaoTela(null, null, h('div', { class: 'dupla' },
          h('div', {}, h('small', {}, 'Receitas fixas'), dinheiro(t.receita, 'entra')),
          h('div', {}, h('small', {}, 'Gastos fixos'), dinheiro(t.despesa, 'sai'))),
        faltam > 0 && h('small', {}, `Ainda faltam ${formatar(faltam)} em gastos deste mês.`),
        h('a', { class: 'botao', href: '#/simulador' }, icone('tesoura'), 'Simular cortes')),
        antigos.length > 0 && cartaoTela('Atrasados de outros meses', null, h('div', { class: 'itens' }, antigos.map((o) => linhaFixo(o.fixo, o.mes, true)))),
        grupo('Essenciais', doMes.filter((f) => f.tipo === 'despesa' && f.classe !== 'cortavel')),
        grupo('Cortáveis', doMes.filter((f) => f.classe === 'cortavel')),
        grupo('Receitas', doMes.filter((f) => f.tipo === 'receita')),
        !doMes.length && h('p', { class: 'texto-suave' }, 'Nenhum fixo neste mês.'),
        novo,
        encerrados.length > 0 && h('details', { class: 'dobra' }, h('summary', {}, `Encerrados (${encerrados.length})`),
          h('div', { class: 'itens' }, encerrados.map((f) => h('button', { type: 'button', class: 'item', onclick: () => abrirFixo(f.id, f.fim < f.inicio ? f.inicio : f.fim) },
            h('span', { class: 'item-texto' }, h('span', {}, f.nome), h('small', {}, f.fim < f.inicio ? 'Encerrado antes de começar' : `Até ${nomeMes(f.fim)}, ${diferencaMeses(f.inicio, f.fim) + 1} meses`)))))));
    };
    return atualizar;
  },
};
