// Gera os PNGs a partir do SVG usando o Chromium do Playwright (ferramenta de desenvolvimento).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const svg = readFileSync('icons/icone.svg', 'utf8');
const mascara = svg.replace('rx="112"', '').replace('viewBox="0 0 512 512"', 'viewBox="-64 -64 640 640"')
  .replace('<rect width="512" height="512"', '<rect x="-64" y="-64" width="640" height="640"');
const b = await chromium.launch();
for (const [nome, tamanho, arte] of [['icone-192', 192, svg], ['icone-512', 512, svg], ['mascara-512', 512, mascara]]) {
  const p = await b.newPage({ viewport: { width: tamanho, height: tamanho } });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${arte}`);
  await p.screenshot({ path: `icons/${nome}.png`, omitBackground: true });
  await p.close();
}
await b.close();
