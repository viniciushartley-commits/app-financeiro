// Gera vendor/firebase.js: um único módulo ES local com o que o app usa do SDK.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('node_modules/firebase/package.json', 'utf8'));
await build({
  stdin: {
    contents: `
      export { initializeApp } from 'firebase/app';
      export { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, connectAuthEmulator,
        onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
      export { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
        collection, doc, query, where, limit, onSnapshot, getDocs, getDocsFromServer,
        getDocFromServer, writeBatch, runTransaction, increment, serverTimestamp, deleteField, FieldPath, Timestamp,
        waitForPendingWrites, terminate, clearIndexedDbPersistence } from 'firebase/firestore';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, format: 'esm', platform: 'browser', target: 'chrome100', minify: true,
  legalComments: 'none',
  banner: { js: `/*! Firebase JS SDK ${version} - Copyright Google LLC - Apache-2.0 - gerado por tools/build-firebase.mjs */` },
  outfile: 'vendor/firebase.js',
});
console.log(`vendor/firebase.js gerado (Firebase ${version})`);
