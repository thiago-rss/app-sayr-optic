#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SLUG = 'sayr-optic';
const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };

function collectJs(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) collectJs(full, out);
    else if (e.name.endsWith('.js') || e.name.endsWith('.mjs')) out.push(full);
  }
  return out;
}

for (const req of ['index.html', 'sw.js', 'manifest.webmanifest', 'assets/icon.svg', 'docs/DAW-PLUGIN-SPEC.md', 'assets/samples/optic-ref-gliss.wav', 'assets/samples/optic-ref-microtonal.wav', '.nojekyll', 'src/main.js', 'src/ui/sayr-shell.js', `src/dsp/${SLUG}-processor.js`]) {
  check(fs.existsSync(req), `Arquivo obrigatório ausente: ${req}`);
}

for (const jsFile of collectJs('.')) {
  try {
    execFileSync(process.execPath, ['--check', jsFile], { stdio: 'pipe' });
  } catch (err) {
    failures.push(`Erro de sintaxe em ${jsFile}: ${err.stderr?.toString()}`);
  }
  const src = fs.readFileSync(jsFile, 'utf8');
  check(!/\.innerHTML\s*=/.test(src), `Uso proibido de innerHTML em ${jsFile}`);
  if (jsFile.startsWith('src/')) {
    check(!src.includes('../../../'), `Dependência externa proibida fora do app em ${jsFile}`);
  }
}

const sw = fs.readFileSync('sw.js', 'utf8');
check(sw.includes(`CACHE_PREFIX = '${SLUG}-'`), `sw.js sem CACHE_PREFIX '${SLUG}-'`);
check(sw.includes(`CACHE_NAME = '${SLUG}-v10'`), `sw.js sem CACHE_NAME '${SLUG}-v3'`);
check(sw.includes('startsWith(CACHE_PREFIX)'), 'sw.js sem filtro por CACHE_PREFIX');
check(!sw.includes('../'), 'sw.js não pode referenciar caminhos fora do app');

const main = fs.readFileSync('src/main.js', 'utf8');
check(main.includes('serviceWorker.register'), 'src/main.js não registra o Service Worker');

const html = fs.readFileSync('index.html', 'utf8');
const csp = html.match(/http-equiv="Content-Security-Policy"[^>]*content="([^"]+)"/i);
check(Boolean(csp), 'index.html sem Content-Security-Policy');
if (csp) {
  check(!csp[1].includes('unsafe-inline') && !csp[1].includes('unsafe-eval'), 'CSP insegura');
  check(csp[1].includes("object-src 'none'"), 'CSP sem object-src none');
}
check(html.includes('data-sayr-header'), 'Header sem data-sayr-header');
check(html.includes('sel-demo-preset'), 'index.html sem seletor de presets de demonstração (sel-demo-preset)');

const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
check(Boolean(manifest.name && manifest.short_name && Array.isArray(manifest.icons) && manifest.icons.length > 0), 'manifest.webmanifest incompleto ou sem ícones');

if (failures.length > 0) {
  console.error(`❌ GATE [${SLUG}] FALHOU:\n` + failures.map((f) => `  - ${f}`).join('\n'));
  process.exit(1);
}
console.log(`✅ GATE [${SLUG}] APROVADO (standalone v0.9.5-rc2, PWA v10, Sayr UI, DAW spec, samples WAV, demos, CSP, zero innerHTML).`);
