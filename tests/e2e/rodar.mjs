// Roda os grupos de testes em paralelo, cada um em um processo com banco próprio.
// Uso: node tests/e2e/rodar.mjs [grupo ...]
import { spawn } from 'node:child_process';
import { criarUsuarios } from './apoio.mjs';

const TODOS = ['basico', 'cartoes', 'fixos', 'resumo', 'dados', 'compartilhada', 'todos', 'pessoas'];
const grupo = process.env.GRUPO;

if (grupo) {
  const { abrirTudo, fecharTudo, limparBanco, rodar } = await import('./apoio.mjs');
  await limparBanco();
  await import(`./${grupo}.mjs`);
  await abrirTudo();
  const falhas = await rodar();
  await fecharTudo();
  process.exit(falhas ? 1 : 0);
}

await criarUsuarios();
const pedidos = process.argv.slice(2);
const grupos = pedidos.length ? pedidos : TODOS;
const codigos = await Promise.all(grupos.map((g) => new Promise((ok) => {
  const p = spawn(process.execPath, ['tests/e2e/rodar.mjs'], { env: { ...process.env, GRUPO: g, PORTA: 5051 + TODOS.indexOf(g) } });
  let texto = '';
  p.stdout.on('data', (d) => { texto += d; });
  p.stderr.on('data', (d) => { texto += d; });
  p.on('close', (c) => { console.log(`== ${g}\n${texto}`); ok(c); });
})));
process.exit(codigos.some(Boolean) ? 1 : 0);
