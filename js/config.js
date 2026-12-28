// Configuração pública do Firebase. A chave não é segredo: quem protege os
// dados são o login e as regras do Firestore.
const producao = {
  apiKey: 'AIzaSyDsbwOho5coT2NEj6z1_mWpSVObIW8_0fs',
  authDomain: 'app-financeiro-f337b.firebaseapp.com',
  projectId: 'app-financeiro-f337b',
  storageBucket: 'app-financeiro-f337b.firebasestorage.app',
  messagingSenderId: '629326002086',
  appId: '1:629326002086:web:5c590c9099158cb1ec0167',
};

// Rodando no computador (localhost), o app SEMPRE usa o emulador, com um
// projeto de demonstração. Assim nenhum teste chega perto dos dados reais.
export const usarEmulador = ['localhost', '127.0.0.1'].includes(location.hostname);

// Cada porta local usa um banco fictício próprio, para os testes rodarem em paralelo.
export const firebaseConfig = usarEmulador
  ? { apiKey: 'demo', projectId: `demo-financeiro-${location.port}`, appId: 'demo' }
  : producao;
