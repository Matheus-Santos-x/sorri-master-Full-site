// Depois do build: coloca o HTML pronto da página dentro de <div id="root"> em dist/index.html.
// O navegador mostra o texto antes do JavaScript chegar e o React só "acorda" a página (hydrate).
import { readFile, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arquivoHtml = path.join(raiz, 'dist/index.html');
const pastaServidor = path.join(raiz, 'dist-ssr');

const { render } = await import(pathToFileURL(path.join(pastaServidor, 'entry-server.js')).href);
const html = await readFile(arquivoHtml, 'utf8');
if (!html.includes('<!--app-->')) throw new Error('dist/index.html sem o marcador <!--app-->');

const corpo = render();
await writeFile(arquivoHtml, html.replace('<!--app-->', corpo));
await rm(pastaServidor, { recursive: true, force: true });

const kb = (Buffer.byteLength(corpo) / 1024).toFixed(1);
console.log(`Pré-renderização: ${kb} KB de HTML com todo o texto do site em dist/index.html`);
