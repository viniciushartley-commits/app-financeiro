import { h, trocar } from '../ui/dom.js';
import { campo, executar, avisar } from '../ui/componentes.js';
import { auth, signInWithEmailAndPassword, sendPasswordResetEmail } from '../firebase.js';
import { Aviso, salvarNome } from '../dados.js';

const ERROS = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'Confira o e-mail digitado.',
  'auth/user-disabled': 'Este login foi desativado.',
  'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  'auth/network-request-failed': 'Sem conexão. A primeira entrada precisa de internet.',
};
const traduzir = (e) => { throw new Aviso(ERROS[e.code] || 'Não foi possível entrar agora. Tente de novo.'); };
const marca = () => h('img', { src: 'icons/icone.svg', alt: '', width: '72', height: '72' });

export function telaEntrar(el) {
  const email = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email', required: true, autocapitalize: 'none' });
  const senha = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const entrar = h('button', { class: 'botao primario' }, 'Entrar');
  const esqueci = h('button', {
    type: 'button', class: 'botao',
    onclick: () => executar(esqueci, async () => {
      const e = email.value.trim();
      if (!e) { email.focus(); throw new Aviso('Digite seu e-mail acima e toque de novo em "Esqueci a senha".'); }
      await sendPasswordResetEmail(auth, e).catch((x) => { if (x.code !== 'auth/user-not-found') traduzir(x); });
      avisar('Se este e-mail tiver acesso, você vai receber um link para criar outra senha. Olhe também o spam.');
    }),
  }, 'Esqueci a senha');
  trocar(el, h('div', { class: 'entrada' }, marca(),
    h('div', {}, h('h1', {}, 'Financeiro'), h('p', { class: 'texto-suave' }, 'Entre com o e-mail e a senha já criados para você.')),
    h('form', {
      novalidate: true,
      onsubmit: (ev) => {
        ev.preventDefault();
        executar(entrar, async () => {
          if (!email.value.trim() || !senha.value) throw new Aviso('Preencha o e-mail e a senha.');
          await signInWithEmailAndPassword(auth, email.value.trim(), senha.value).catch(traduzir);
        });
      },
    }, campo('E-mail', email), campo('Senha', senha), entrar, esqueci)));
}

export function telaNome(el) {
  const nome = h('input', { maxlength: '30', autocomplete: 'nickname', required: true });
  trocar(el, h('div', { class: 'entrada' }, marca(),
    h('h1', {}, 'Como quer ser chamado?'),
    h('form', {
      onsubmit: (e) => {
        e.preventDefault();
        if (nome.value.trim()) salvarNome(nome.value.trim());
        else avisar('Digite um nome ou apelido.', 'erro');
      },
    }, campo('Nome ou apelido', nome, 'Aparece nos lançamentos que você criar. Dá para mudar depois.'),
    h('button', { class: 'botao primario' }, 'Continuar'))));
}

export function telaSemAcesso(el, sair) {
  trocar(el, h('div', { class: 'entrada' }, marca(), h('h1', {}, 'Este login não tem acesso'),
    h('p', { class: 'texto-suave' }, 'O banco de dados só libera os dois logins cadastrados. Saia e entre com o e-mail correto.'),
    h('button', { class: 'botao primario', type: 'button', onclick: sair }, 'Sair')));
}
