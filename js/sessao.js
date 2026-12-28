import { auth, db, signOut, terminate, clearIndexedDbPersistence } from './firebase.js';
import { pararOuvintes } from './estado.js';

/** Sai e apaga a cópia local dos dados deste aparelho. */
export async function sair() {
  pararOuvintes();
  await signOut(auth);
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch (e) { console.warn('Cópia local mantida:', e.code); }
  for (const k of Object.keys(localStorage)) if (k.startsWith('fin.')) localStorage.removeItem(k);
  location.hash = '';
  location.reload();
}
