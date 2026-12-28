// Servidor local que imita o GitHub Pages: o site fica em /app-financeiro/.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain',
};
export const BASE = '/app-financeiro/';

export function servir(raiz, porta) {
  const servidor = createServer(async (req, res) => {
    const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!caminho.startsWith(BASE)) { res.writeHead(404).end('fora do subcaminho'); return; }
    const rel = normalize(caminho.slice(BASE.length) || 'index.html');
    if (rel.startsWith('..')) { res.writeHead(403).end(); return; }
    try {
      const dados = await readFile(join(typeof raiz === 'function' ? raiz() : raiz, rel));
      res.writeHead(200, { 'content-type': TIPOS[extname(rel)] || 'application/octet-stream', 'cache-control': 'max-age=600' }).end(dados);
    } catch { res.writeHead(404).end('não encontrado'); }
  });
  return new Promise((ok) => servidor.listen(porta, '127.0.0.1', () => ok(servidor)));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await servir(process.cwd(), 5050);
  console.log(`http://127.0.0.1:5050${BASE} (use junto com o Firebase Emulator)`);
}
