import { h, trocar, icone } from '../ui/dom.js';
import {
  abrirFolha, avisar, campo, cartaoTela, confirmar, executar, seletor,
} from '../ui/componentes.js';
import { estado, achar, lerLocal } from '../estado.js';
import { Aviso, salvarNome } from '../dados.js';
import { instalar, podeInstalar, procurarVersao, versaoInstalada } from '../pwa.js';
import { sair } from '../sessao.js';
import {
  exportarBackup, exportarCsv, importarBackup, lerArquivoBackup, recalcularSaldos,
} from '../backup.js';
import { dataCompleta, mesDe } from '../dominio/datas.js';

const linhaLink = (texto, dica, destino) => h('a', { class: 'item', href: destino },
  h('span', { class: 'item-texto' }, h('span', {}, texto), h('small', {}, dica)), icone('avancar'));

function confirmarImportacao(novo, nomeArquivo) {
  abrirFolha('Substituir os dados?', (fechar) => {
    const n = (c) => Object.keys(novo[c]).length;
    const palavra = h('input', { autocomplete: 'off', autocapitalize: 'characters' });
    const andamento = h('p', { class: 'texto-suave', role: 'status' });
    const botao = h('button', { type: 'button', class: 'botao perigo', onclick: async () => {
      const ok = await executar(botao, async () => {
        if (palavra.value.trim().toUpperCase() !== 'SUBSTITUIR') throw new Aviso('Digite SUBSTITUIR para confirmar.');
        await importarBackup(novo, (t) => { andamento.textContent = t; });
      });
      if (ok) { fechar(); avisar('Backup importado.'); }
    } }, 'Substituir tudo');
    return [
      h('p', {}, `O arquivo ${nomeArquivo} tem ${n('contas')} contas, ${n('cartoes')} cartões, ${n('fixos')} fixos e ${n('lancamentos')} lançamentos.`),
      h('p', { class: 'texto-suave' }, 'Tudo o que está no app agora, nos dois aparelhos, será trocado por esse conteúdo. Antes, o app baixa uma cópia dos dados atuais. Peça para a outra pessoa não lançar nada enquanto isso.'),
      campo('Para confirmar, digite SUBSTITUIR', palavra), andamento, botao,
    ];
  });
}

function blocoDados() {
  const ano = estado.hoje.slice(0, 4);
  const mes = mesDe(estado.hoje);
  const periodos = { mes: { de: mes, ate: mes }, ano: { de: `${ano}-01`, ate: `${ano}-12` }, tudo: null };
  const periodo = seletor([{ valor: 'mes', rotulo: 'Este mês' }, { valor: 'ano', rotulo: 'Este ano' }, { valor: 'tudo', rotulo: 'Tudo' }], 'mes');
  periodo.setAttribute('aria-label', 'Período do CSV');
  const ultimo = h('small', {});
  const mostrarUltimo = () => {
    const quando = lerLocal('ultimoBackup', null);
    ultimo.textContent = quando ? `Último backup neste aparelho: ${dataCompleta(quando)}.` : 'Nenhum backup feito neste aparelho ainda.';
  };
  mostrarUltimo();
  const exportar = h('button', { type: 'button', class: 'botao', onclick: () => executar(exportar, async () => { await exportarBackup(); mostrarUltimo(); avisar('Backup baixado.'); }) }, 'Exportar backup (JSON)');
  const csv = h('button', { type: 'button', class: 'botao', onclick: () => executar(csv, async () => { avisar(`${await exportarCsv(periodos[periodo.value])} lançamentos no CSV.`); }) }, 'Baixar CSV');
  const arquivo = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Arquivo de backup' });
  const importar = h('button', { type: 'button', class: 'botao', onclick: () => arquivo.click() }, 'Importar backup (JSON)');
  arquivo.addEventListener('change', async () => {
    const [f] = arquivo.files;
    if (!f) return;
    let novo;
    if (await executar(importar, async () => { novo = await lerArquivoBackup(f); })) confirmarImportacao(novo, f.name);
    arquivo.value = '';
  });
  const recalcular = h('button', { type: 'button', class: 'botao', onclick: () => executar(recalcular, async () => {
    const n = await recalcularSaldos();
    avisar(n ? `${n} ${n === 1 ? 'valor corrigido' : 'valores corrigidos'}.` : 'Tudo certo, nenhum saldo precisou de correção.');
  }) }, 'Recalcular saldos');
  return cartaoTela('Seus dados', null, exportar,
    ultimo, importar, arquivo, h('div', { class: 'linha-campo' }, periodo, csv),
    recalcular, h('small', {}, 'Refaz saldos e faturas a partir de todos os lançamentos. Use se algum valor parecer errado.'));
}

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
      blocoDados(),
      cartaoTela('Aplicativo', versao, podeInstalar() && h('button', { type: 'button', class: 'botao primario', onclick: instalar }, 'Instalar na tela inicial'), procurar, botaoSair));
    return () => {};
  },
};
