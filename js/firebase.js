import * as fb from '../vendor/firebase.js';
import { firebaseConfig, usarEmulador } from './config.js';

const app = fb.initializeApp(firebaseConfig);

// Sem o "popup resolver": só há login por e-mail e senha, e assim o SDK não
// carrega nenhum script de fora.
export const auth = fb.initializeAuth(app, {
  persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence],
});
auth.languageCode = 'pt-BR';

export const db = fb.initializeFirestore(app, {
  localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
});

if (usarEmulador) {
  fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  fb.connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

export * from '../vendor/firebase.js';
