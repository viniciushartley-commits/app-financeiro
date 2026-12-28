// Atualiza a versão e a lista de arquivos do service worker.
// Uso: node tools/versao.mjs            grava sw.js
//      node tools/versao.mjs --conferir falha se sw.js estiver desatualizado
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const listar = (d) => readdirSync(d).sort().flatMap((n) => {
  const p = join(d, n);
  return statSync(p).isDirectory() ? listar(p) : [p.replaceAll('\\', '/')];
});
const arquivos = ['index.html', 'manifest.webmanifest', ...['css', 'icons', 'js', 'vendor'].flatMap(listar)];
const hashes = Object.fromEntries(arquivos.map((a) => [a, createHash('sha256').update(readFileSync(a)).digest('base64')]));
const antes = readFileSync('sw.js', 'utf8');
const corpo = antes.split('/* fim */')[1];
const versao = createHash('sha256').update(JSON.stringify(hashes) + corpo).digest('hex').slice(0, 8);
const depois = antes.replace(/\/\* gerado \*\/[\s\S]*?\/\* fim \*\//,
  () => `/* gerado */\nconst VERSAO = '${versao}';\nconst ARQUIVOS = ${JSON.stringify(hashes, null, 2)};\n/* fim */`);
if (process.argv.includes('--conferir')) {
  if (depois !== antes) { console.error('sw.js desatualizado. Rode: npm run versao'); process.exit(1); }
  console.log(`sw.js em dia (versão ${versao})`);
} else {
  writeFileSync('sw.js', depois);
  console.log(`sw.js atualizado (versão ${versao}, ${arquivos.length} arquivos)`);
}
