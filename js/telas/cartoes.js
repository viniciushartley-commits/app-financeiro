import { h, trocar, icone } from '../ui/dom.js';
import {
  abrirFolha, avisar, campo, campoDinheiro, cartaoTela, comOlho, confirmar, CORES, dinheiro, exibir, escolhaCor, executar, seletor, vazio,
} from '../ui/componentes.js';
import { estado, achar, cartoesAtivos, doEspaco, NOME_ESPACO } from '../estado.js';
import { Aviso, excluirSemHistorico, salvar } from '../dados.js';
import { dataCurta, mesCurto, mesDe } from '../dominio/datas.js';
import {
  faturaDaCompra, idFatura, limiteDisponivel, limiteUsado, periodoFatura, restanteFatura, situacaoFatura,
} from '../dominio/faturas.js';
import { previstosNaFatura } from '../dominio/fixos.js';
import { faturasAtuais, faturasDoMes, mesDaProximaFatura } from '../dominio/resumo.js';
import { escolhaEspaco } from './contas.js';
import { blocoPessoas } from './pessoas.js';

export const acharFatura = (cartaoId, mes) => achar('faturas', idFatura(cartaoId, mes));
export const mesAberto = (c) => faturaDaCompra(c, estado.hoje);
export const linkFatura = (c, mes) => `#/fatura/${encodeURIComponent(c.id)}/${mes}`;
export const NOME_SITUACAO = { aberta: 'Aberta', fechada: 'Fechada', atrasada: 'Atrasada', paga: 'Paga', futura: 'Futura' };

export function etiquetaFatura(c, mes) {
  const f = acharFatura(c.id, mes);
  const s = situacaoFatura(c, mes, f, estado.hoje);
  if (s === 'paga' && !f?.pago) return h('span', { class: 'etiqueta' }, 'Sem gastos');
  return h('span', { class: `etiqueta ${s}` }, NOME_SITUACAO[s]);
}

/** Linha de fatura usada na lista de cartões e no início. */
export function linhaFatura(c, mes, comNome = false) {
  const f = acharFatura(c.id, mes);
  const p = periodoFatura(c, mes);
  const falta = restanteFatura(f);
  const aberta = estado.hoje < p.fecha;
  return h('a', { class: 'item', href: linkFatura(c, mes) },
    comNome && h('i', { class: 'ponto', cor: c.cor }),
    h('span', { class: 'item-texto' }, h('span', {}, comNome ? c.nome : `Fatura de ${mesCurto(mes)}`),
      h('small', {}, `${aberta ? `Fecha ${dataCurta(p.fecha)}` : 'Fechada'} · vence ${dataCurta(p.vence)}`)),
    h('span', { class: 'item-lado' }, dinheiro(falta), etiquetaFatura(c, mes)));
}

export function formularioCartao(c = null) {
  abrirFolha(c ? 'Editar cartão' : 'Novo cartão', (fechar) => {
    const nome = h('input', { maxlength: '40', value: c?.nome || '', autocomplete: 'off', placeholder: 'Ex.: Cartão do banco' });
    const espaco = escolhaEspaco(c?.espaco || (estado.espaco === 'loja' ? 'loja' : 'casa'));
    const limite = campoDinheiro({ valor: c?.limite || 0, rotulo: 'Limite', opcional: true });
    const dias = Array.from({ length: 31 }, (_, i) => ({ valor: i + 1, rotulo: `Dia ${i + 1}` }));
    const fechamento = seletor(dias, c?.fechamento || 1);
    const vencimento = seletor(dias, c?.vencimento || 10);
    const cor = escolhaCor(c?.cor || CORES[(estado.cartoes.length + 1) % CORES.length]);
    const botao = h('button', { class: 'botao primario' }, 'Salvar');
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const ok = await executar(botao, () => {
          if (!nome.value.trim()) throw new Aviso('Dê um nome para o cartão.');
          const campos = {
            nome: nome.value.trim(), limite: limite.centavos || null, cor: cor.valor,
            fechamento: Number(fechamento.value), vencimento: Number(vencimento.value),
          };
          salvar('cartoes', c?.id, c ? campos : { ...campos, espaco: espaco.valor, arquivada: false });
        });
        if (ok) { fechar(); avisar('Cartão salvo.'); }
      },
    },
    !c && espaco, campo('Nome', nome), campo('Limite (opcional)', limite, 'Em branco, o app não mostra limite nem disponível.'),
    h('div', { class: 'lado-a-lado' }, campo('Fecha no', fechamento), campo('Vence no', vencimento)),
    h('small', {}, c ? 'Mudar os dias vale para as próximas compras. As já lançadas ficam na fatura em que estão.'
      : 'Compra no dia do fechamento ou depois vai para a fatura seguinte. Em meses curtos, os dias 29, 30 e 31 viram o último dia.'),
    h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Cor'), cor),
    h('div', { class: 'fixo-embaixo' }, botao));
  });
}

export function opcoesCartao(c) {
  abrirFolha(c.nome, (fechar) => {
    const arquivar = h('button', { type: 'button', class: 'botao', onclick: async () => {
      if (!c.arquivada) {
        if (estado.fixos.some((f) => f.cartaoId === c.id && (!f.fim || f.fim >= mesDe(estado.hoje)))) {
          avisar('Há fixos ativos neste cartão. Troque o cartão deles ou encerre antes de arquivar.', 'erro');
          return;
        }
        const usado = limiteUsado(c, estado.faturas);
        const texto = usado > 0 ? ` Ainda há ${exibir(usado)} em faturas a pagar, que somem dos avisos.` : '';
        if (!await confirmar('Arquivar cartão?', `Ele some das listas, mas o histórico continua.${texto}`, 'Arquivar', false)) return;
      }
      salvar('cartoes', c.id, { arquivada: !c.arquivada });
      fechar();
      avisar(c.arquivada ? 'Cartão reativado.' : 'Cartão arquivado.');
    } }, c.arquivada ? 'Reativar' : 'Arquivar');
    const excluir = h('button', { type: 'button', class: 'botao perigo', onclick: async () => {
      if (!await confirmar('Excluir cartão?', 'Só é possível se ele nunca tiver sido usado.', 'Excluir')) return;
      if (await executar(excluir, () => excluirSemHistorico('cartoes', c))) { fechar(); location.hash = '#/cartoes'; avisar('Cartão excluído.'); }
    } }, 'Excluir');
    return [
      h('small', {}, `${NOME_ESPACO[c.espaco]} · fecha dia ${c.fechamento} · vence dia ${c.vencimento}${c.limite ? ` · limite ${exibir(c.limite)}` : ''}`),
      h('div', { class: 'pilha' },
        h('button', { type: 'button', class: 'botao primario', onclick: () => { fechar(); formularioCartao(c); } }, 'Editar'),
        h('div', { class: 'lado-a-lado' }, arquivar, excluir)),
    ];
  });
}

export function medidorLimite(c) {
  if (!c.limite) return null;
  const livre = limiteDisponivel(c, estado.faturas);
  const usado = Math.max(0, Math.min(100, ((c.limite - livre) / c.limite) * 100));
  return h('div', { class: 'pilha' },
    h('div', { class: 'medidor', role: 'img', 'aria-label': `${Math.round(usado)}% do limite usado` }, h('i', { largura: usado, cor: c.cor })),
    h('div', { class: 'conta-linha' }, h('small', {}, 'Limite disponível'),
      h('small', {}, dinheiro(livre, livre < 0 ? 'negativo' : ''), ` de ${exibir(c.limite)}`)));
}

/** Fixos do cartão que ainda vão entrar em uma fatura. */
export const previstos = (c, mes) => previstosNaFatura(estado.fixos, c, mes, estado.hoje);

/** Dados que o app já escuta, no formato que as contas de fatura pedem. */
export const dadosFaturas = () => ({ cartoes: cartoesAtivos(), faturas: estado.faturas, fixos: estado.fixos, hoje: estado.hoje });

export const avisoAtraso = (valor) => valor > 0 && h('div', { class: 'recado atraso' }, icone('alerta'),
  h('span', {}, 'Inclui ', dinheiro(valor), ' de fatura atrasada'));

export const linhaPrevisto = (valor) => valor > 0 && h('div', { class: 'conta-linha' }, h('span', { class: 'texto-suave' }, 'Previsto'), dinheiro(valor));

function blocoTotal() {
  const dados = dadosFaturas();
  const r = faturasDoMes({ ...dados, mes: mesDaProximaFatura(dados) });
  // O link do título cobre o bloco inteiro; o olho fica por cima dele.
  return h('div', { class: 'bloco tocavel' },
    h('div', { class: 'bloco-topo' }, h('h2', {}, h('a', { class: 'cobre', href: '#/todos-cartoes' }, 'Total das faturas')), icone('avancar')),
    comOlho(h('div', { class: 'destaque' }, dinheiro(r.aPagar))),
    h('small', {}, `Falta pagar · vencimento em ${mesCurto(r.mes)}`),
    avisoAtraso(r.atrasado),
    linhaPrevisto(r.previsto));
}

export default {
  titulo: 'Cartões',
  espaco: true,
  montar(el) {
    return () => {
      const cartoes = cartoesAtivos();
      const arquivados = estado.cartoes.filter((c) => c.arquivada && doEspaco(c));
      trocar(el,
        cartoes.length ? [
          blocoTotal(),
          blocoPessoas(true),
          cartoes.map((c) => cartaoTela(c.nome,
            h('button', { type: 'button', class: 'ligacao', 'aria-label': `Opções de ${c.nome}`, onclick: () => opcoesCartao(c) }, 'Opções'),
            medidorLimite(c),
            h('div', { class: 'itens' }, faturasAtuais(c, estado.faturas, estado.hoje, mesAberto(c)).map((m) => linhaFatura(c, m))))),
          h('button', { type: 'button', class: 'botao primario', onclick: () => formularioCartao() }, 'Novo cartão'),
        ] : vazio('Nenhum cartão por aqui', 'Cadastre o cartão com os dias de fechamento e vencimento. As compras caem sozinhas na fatura certa.', 'Criar cartão', () => formularioCartao()),
        arquivados.length > 0 && cartaoTela('Arquivados', null, h('div', { class: 'itens' }, arquivados.map((c) => h('button', { type: 'button', class: 'item', onclick: () => opcoesCartao(c) },
          h('i', { class: 'ponto', cor: c.cor }), h('span', { class: 'item-texto' }, h('span', {}, c.nome)))))));
    };
  },
};
