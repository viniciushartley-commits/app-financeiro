import { h, trocar, icone } from '../ui/dom.js';
import { avisar, campo, cartaoTela, confirmar, executar } from '../ui/componentes.js';
import { estado, achar } from '../estado.js';
import { Aviso, salvarNome } from '../dados.js';
import { instalar, podeInstalar, procurarVersao, versaoInstalada } from '../pwa.js';
import { sair } from '../sessao.js';

const linhaLink = (texto, dica, destino) => h('a', { class: 'item', href: destino },
  h('span', { class: 'item-texto' }, h('span', {}, texto), h('small', {}, dica)), icone('avancar'));

export default {
  titulo: 'Ajustes',
  montar(el) {
    const nome = h('input', { maxlength: '30', autocomplete: 'nickname', value: achar('usuarios', estado.usuario.uid)?.nome || '' });
    const salvarBotao = h('button', { class: 'botao' }, 'Salvar');
    const versao = h('small', {});
    versaoInstalada().then((v) => { versao.textContent = `Versão ${v}`; });
    const procurar = h('button', { type: 'button', class: 'botao', onclick: () => executar(procurar, async () => {
      if (!navigator.onLine) throw new Aviso('Sem internet para procurar versão nova.');
      if (!await procurarVersao(true)) avisar('Você já está na versão mais nova.');
    }) }, 'Procurar versão nova');
    const botaoSair = h('button', { type: 'button', class: 'botao perigo', onclick: async () => {
      const falta = estado.enviando > 0 || estado.pendentes.size > 0;
      const texto = falta ? 'Há lançamentos que ainda não foram enviados. Se sair agora, eles serão perdidos.' : 'Os dados guardados neste aparelho são apagados. Nada muda no servidor.';
      if (await confirmar('Sair do app?', texto, falta ? 'Sair e perder' : 'Sair', falta)) await executar(botaoSair, sair);
    } }, 'Sair');
    trocar(el,
      cartaoTela('Você', null, h('form', { class: 'pilha', onsubmit: (e) => {
        e.preventDefault();
        if (!nome.value.trim()) { avisar('Digite um nome ou apelido.', 'erro'); return; }
        salvarNome(nome.value.trim());
        avisar('Nome salvo.');
      } }, campo('Como quer ser chamado', h('div', { class: 'linha-campo' }, nome, salvarBotao)))),
      cartaoTela('Organização', null, h('div', { class: 'itens' },
        linhaLink('Contas', 'Bancos, carteira, saldo inicial e ajuste de saldo', '#/contas'),
        linhaLink('Categorias', 'Criar, renomear e arquivar', '#/categorias'))),
      cartaoTela('Aplicativo', versao, podeInstalar() && h('button', { type: 'button', class: 'botao primario', onclick: instalar }, 'Instalar na tela inicial'), procurar, botaoSair));
    return () => {};
  },
};
