import { h, trocar } from '../ui/dom.js';
import {
  abrirFolha, avisar, campo, campoDinheiro, cartaoTela, comOlho, confirmar, CORES, dinheiro, escolha, escolhaCor, executar, exibir, seletor, vazio,
} from '../ui/componentes.js';
import { estado, contasAtivas, NOME_ESPACO } from '../estado.js';
import { Aviso, ajustarSaldo, excluirSemHistorico, salvar, salvarConta } from '../dados.js';
import { formatar } from '../dominio/dinheiro.js';
import { compartilhada, contaNoEspaco } from '../dominio/lancamentos.js';

export const TIPOS_CONTA = { corrente: 'Conta corrente', poupanca: 'Poupança', dinheiro: 'Dinheiro', digital: 'Carteira digital' };
export const saldoTotal = (contas) => contas.reduce((s, c) => s + c.saldo, 0);
const sinal = (v) => (v < 0 ? 'negativo' : '');

/** Aviso para os saldos de Casa ou Loja que incluem conta dos dois espaços. */
export function notaCompartilhada(contas) {
  const partilhadas = contas.filter(compartilhada);
  if (estado.espaco === 'tudo' || !partilhadas.length) return null;
  const outro = estado.espaco === 'casa' ? 'Loja' : 'Casa';
  return h('small', {}, `Inclui ${exibir(saldoTotal(partilhadas))} de conta compartilhada: é o mesmo dinheiro que aparece na ${outro}. Em Tudo ele conta uma vez só.`);
}

export const linhaConta = (c, aoTocar) => h('button', { type: 'button', class: 'item', onclick: aoTocar || (() => abrirConta(c)) },
  h('i', { class: 'ponto', cor: c.cor }),
  h('span', { class: 'item-texto' }, h('span', {}, c.nome),
    h('small', {}, [TIPOS_CONTA[c.tipo], (estado.espaco === 'tudo' || !contaNoEspaco(c, estado.espaco)) ? NOME_ESPACO[c.espaco] : compartilhada(c) && 'Compartilhada'].filter(Boolean).join(' · '))),
  dinheiro(c.saldo, sinal(c.saldo)));

export const escolhaEspaco = (atual, aoMudar) => escolha([{ valor: 'casa', rotulo: 'Casa' }, { valor: 'loja', rotulo: 'Loja' }], atual, aoMudar, { rotulo: 'Espaço' });

export function formularioConta(conta = null) {
  abrirFolha(conta ? 'Editar conta' : 'Nova conta', (fechar) => {
    const nome = h('input', { maxlength: '40', value: conta?.nome || '', autocomplete: 'off', placeholder: 'Ex.: Banco, Carteira' });
    const tipo = seletor(Object.entries(TIPOS_CONTA).map(([valor, rotulo]) => ({ valor, rotulo })), conta?.tipo || 'corrente');
    const espaco = escolha([{ valor: 'casa', rotulo: 'Casa' }, { valor: 'loja', rotulo: 'Loja' }, { valor: 'ambos', rotulo: 'Casa e Loja' }],
      conta?.espaco || (estado.espaco === 'loja' ? 'loja' : 'casa'), null, { rotulo: 'Esta conta é da' });
    const inicial = campoDinheiro({ valor: conta?.saldoInicial || 0, negativo: true, rotulo: 'Saldo inicial' });
    const cor = escolhaCor(conta?.cor || CORES[estado.contas.length % CORES.length]);
    const botao = h('button', { class: 'botao primario' }, 'Salvar');
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const ok = await executar(botao, () => {
          if (!nome.value.trim()) throw new Aviso('Dê um nome para a conta.');
          salvarConta(conta, { nome: nome.value.trim(), tipo: tipo.value, cor: cor.valor, espaco: espaco.valor, saldoInicial: inicial.centavos });
        });
        if (ok) { fechar(); avisar('Conta salva.'); }
      },
    },
    h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Esta conta é da'), espaco,
      h('small', {}, 'Decide onde o saldo aparece. Todas as contas podem ser usadas em lançamentos dos dois espaços.')),
    campo('Nome', nome), campo('Tipo', tipo),
    campo('Saldo inicial', inicial, conta ? 'Mudar aqui altera o saldo atual na mesma diferença.' : 'Quanto há na conta hoje, antes dos próximos lançamentos.'),
    h('div', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Cor'), cor),
    h('div', { class: 'fixo-embaixo' }, botao));
  });
}

function formularioAjuste(conta) {
  abrirFolha(`Ajustar saldo de ${conta.nome}`, (fechar) => {
    const real = campoDinheiro({ valor: conta.saldo, negativo: true, rotulo: 'Saldo real' });
    const obs = h('input', { maxlength: '120', placeholder: 'Opcional', autocomplete: 'off' });
    const botao = h('button', { class: 'botao primario' }, 'Ajustar');
    return h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        if (await executar(botao, () => ajustarSaldo(conta, real.centavos, obs.value.trim()))) { fechar(); avisar('Saldo ajustado.'); }
      },
    }, h('p', { class: 'texto-suave' }, `O app mostra ${formatar(conta.saldo)}. Digite quanto há de verdade. A diferença fica registrada como ajuste e não conta como receita nem despesa.`),
    campo('Saldo real', real), campo('Observação', obs), botao);
  });
}

function abrirConta(c) {
  abrirFolha(c.nome, (fechar) => {
    const depois = (fn) => () => { fechar(); fn(); };
    const arquivar = h('button', { type: 'button', class: 'botao', onclick: async () => {
      if (!c.arquivada) {
        if (estado.fixos.some((f) => f.contaId === c.id && (!f.fim || f.fim >= estado.hoje.slice(0, 7)))) {
          avisar('Há fixos ativos nesta conta. Troque a conta deles ou encerre antes de arquivar.', 'erro');
          return;
        }
        const aviso = c.saldo ? ` O saldo de ${exibir(c.saldo)} deixa de entrar no total.` : '';
        if (!await confirmar('Arquivar conta?', `Ela some das listas, mas o histórico continua.${aviso}`, 'Arquivar', false)) return;
      }
      salvar('contas', c.id, { arquivada: !c.arquivada });
      fechar();
      avisar(c.arquivada ? 'Conta reativada.' : 'Conta arquivada.');
    } }, c.arquivada ? 'Reativar' : 'Arquivar');
    const excluir = h('button', { type: 'button', class: 'botao perigo', onclick: async () => {
      if (!await confirmar('Excluir conta?', 'Só é possível se ela nunca tiver sido usada.', 'Excluir')) return;
      if (await executar(excluir, () => excluirSemHistorico('contas', c))) { fechar(); avisar('Conta excluída.'); }
    } }, 'Excluir');
    return [
      h('div', {}, h('small', {}, `${TIPOS_CONTA[c.tipo]} · ${NOME_ESPACO[c.espaco]}`), h('div', { class: 'destaque' }, dinheiro(c.saldo, sinal(c.saldo)))),
      h('div', { class: 'pilha' },
        h('a', { class: 'botao primario', href: `#/lancamentos?conta=c:${c.id}`, onclick: fechar }, 'Ver lançamentos'),
        h('button', { type: 'button', class: 'botao', onclick: depois(() => formularioAjuste(c)) }, 'Ajustar saldo'),
        h('button', { type: 'button', class: 'botao', onclick: depois(() => formularioConta(c)) }, 'Editar'),
        h('div', { class: 'lado-a-lado' }, arquivar, excluir)),
    ];
  });
}

export default {
  titulo: 'Contas',
  voltar: '#/inicio',
  barra: 'inicio',
  espaco: true,
  montar(el) {
    return () => {
      const contas = contasAtivas();
      const arquivadas = estado.contas.filter((c) => c.arquivada && contaNoEspaco(c, estado.espaco));
      const outras = contasAtivas('tudo').filter((c) => !contas.includes(c));
      const nova = h('button', { type: 'button', class: 'botao primario', onclick: () => formularioConta() }, 'Nova conta');
      trocar(el,
        contas.length ? [
          cartaoTela(null, null, h('div', {}, h('small', {}, 'Saldo total'), comOlho(h('div', { class: 'destaque' }, dinheiro(saldoTotal(contas), sinal(saldoTotal(contas)))))), notaCompartilhada(contas)),
          cartaoTela('Contas', null, h('div', { class: 'itens' }, contas.map((c) => linhaConta(c)))), nova,
        ] : vazio('Nenhuma conta por aqui', 'Cadastre onde o dinheiro fica: banco, poupança, carteira ou dinheiro.', 'Criar conta', () => formularioConta()),
        outras.length > 0 && cartaoTela('Do outro espaço', null,
          h('small', {}, 'Também podem ser usadas aqui, mas não entram neste saldo. Se uma delas serve para os dois, toque nela, em Editar e em "Casa e Loja".'),
          h('div', { class: 'itens' }, outras.map((c) => linhaConta(c)))),
        arquivadas.length > 0 && cartaoTela('Arquivadas', null, h('div', { class: 'itens' }, arquivadas.map((c) => linhaConta(c)))));
    };
  },
};
