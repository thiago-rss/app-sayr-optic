#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json'
};

async function run() {
  let playwright = null;
  try {
    playwright = await import('playwright');
  } catch {
    console.log('ℹ️  Playwright não instalado neste ambiente. Para rodar E2E completo: npm i -D playwright.');
    process.exit(0);
  }

  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    const full = path.resolve('.', rel);
    if (!full.startsWith(path.resolve('.')) || !fs.existsSync(full)) {
      res.writeHead(404); res.end('Not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const target = ['http:', '', `127.0.0.1:${port}`, ''].join('/');
  const browser = await playwright.chromium.launch();

  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(target, { waitUntil: 'networkidle' });

    const metrics = await page.evaluate(() => {
      const header = document.querySelector('[data-sayr-header]');
      return {
        headerHeight: header ? header.getBoundingClientRect().height : 999,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        hasPreset: Boolean(document.getElementById('sel-demo-preset'))
      };
    });

    if (metrics.headerHeight > 96) throw new Error(`Header 390px excedeu 96px (${metrics.headerHeight}px)`);
    if (metrics.overflowX > 1) throw new Error(`Overflow horizontal em 390px (${metrics.overflowX}px)`);
    if (!metrics.hasPreset) throw new Error('Seletor de presets de demonstração ausente');
    if (errors.length > 0) throw new Error(`Erros de console: ${errors.join('; ')}`);

    console.log(`✅ E2E 390px aprovado (header=${Math.round(metrics.headerHeight)}px, overflow=${metrics.overflowX}px).`);
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ E2E falhou:', err.message);
  process.exit(1);
});
