// Gera public/og-image.jpg (1200 × 630, a prévia do link no WhatsApp/Facebook/X)
// e public/apple-touch-icon.png (180 × 180) a partir do próprio site.
// Uso: npm run build && npm run imagem-og   (precisa do Playwright instalado)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const servidor = await preview({ root: raiz, preview: { port: 4399, strictPort: true } });
const navegador = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await pagina.goto('http://localhost:4399/', { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(3500); // modelo 3D aparece e a entrada do título termina
  await pagina.addStyleTag({ content: '.floating-whatsapp,.gradual-blur,.scroll-progress{display:none!important}' });
  await pagina.screenshot({ path: path.join(raiz, 'public/og-image.jpg'), type: 'jpeg', quality: 84 });

  const svg = await readFile(path.join(raiz, 'public/favicon.svg'), 'utf8');
  const icone = await navegador.newPage({ viewport: { width: 180, height: 180 } });
  await icone.setContent(`<style>html,body{margin:0}svg{width:180px;height:180px;display:block}</style>${svg}`);
  await icone.screenshot({ path: path.join(raiz, 'public/apple-touch-icon.png'), omitBackground: false });
  console.log('Gerados: public/og-image.jpg e public/apple-touch-icon.png');
} finally {
  await navegador.close();
  servidor.httpServer.close();
}
