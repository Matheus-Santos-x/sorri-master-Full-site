#!/usr/bin/env node
// Confere se o site está pronto para ir ao GitHub e para a Cloudflare.
// Uso, na raiz do projeto: node scripts/checar-entrega.mjs
// Não instala nada e não muda nenhum arquivo. Funciona no Windows, no Mac e no Linux.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const erros = [];
const avisos = [];
const ok = [];
const MiB = 1024 * 1024;

const existe = (p) => fs.existsSync(path.join(root, p));
const ler = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function listar(dir, filtro = () => true, saida = []) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return saida;
  for (const nome of fs.readdirSync(abs)) {
    if (nome === 'node_modules' || nome === 'dist' || nome === '.git') continue;
    const rel = path.join(dir, nome);
    const st = fs.statSync(path.join(root, rel));
    if (st.isDirectory()) listar(rel, filtro, saida);
    else if (filtro(rel)) saida.push({ rel, size: st.size });
  }
  return saida;
}

// 1) Arquivos que precisam estar na raiz
for (const f of ['index.html', 'package.json', '.gitignore', 'README.md']) {
  if (existe(f)) ok.push(`${f} na raiz`);
  else erros.push(`Falta ${f} na raiz do repositório.`);
}
const viteConfig = ['vite.config.js', 'vite.config.mjs', 'vite.config.ts'].find(existe);
if (viteConfig) ok.push(`${viteConfig} na raiz`);
else erros.push('Falta vite.config.js na raiz.');
if (!existe('package-lock.json')) avisos.push('Sem package-lock.json: rode "npm install" e envie o lock junto.');

// Arquivos com nome errado / no lugar errado (erros que já aconteceram)
if (existe('download')) erros.push('Existe um arquivo "download" na raiz. Se for o .gitignore, renomeie para ".gitignore".');
if (existe('gitignore') || existe('gitignore.txt')) erros.push('O .gitignore está sem o ponto no começo do nome.');
const soltosNaRaiz = fs.readdirSync(root).filter((n) => /\.(jsx|tsx)$/.test(n) || /^(App|main)\.(js|ts)$/.test(n) || n === 'styles.css');
if (soltosNaRaiz.length) erros.push(`Código solto na raiz (deveria estar em src/): ${soltosNaRaiz.join(', ')}`);
const glbNaRaiz = fs.readdirSync(root).filter((n) => /\.(glb|gltf|mp4|webm)$/i.test(n));
if (glbNaRaiz.length) erros.push(`Modelo ou vídeo solto na raiz (deveria estar em public/): ${glbNaRaiz.join(', ')}`);
if (existe('public/README.txt') || existe('README.txt')) {
  const txt = existe('README.txt') ? ler('README.txt') : '';
  if (/glb|modelo/i.test(txt)) avisos.push('README.txt sobre modelos está na raiz: o lugar dele é public/models/.');
}

// 2) index.html aponta para um arquivo que existe
if (existe('index.html')) {
  const html = ler('index.html');
  for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
    const src = m[1];
    if (/^https?:/.test(src)) continue;
    if (existe(src.replace(/^\//, ''))) ok.push(`index.html carrega ${src}`);
    else erros.push(`index.html carrega "${src}", mas esse arquivo não existe. (Erro "Failed to resolve ${src}" no build.)`);
  }
}

// 3) Todo import relativo aponta para um arquivo que existe
const codigo = listar('src', (r) => /\.(jsx?|tsx?|mjs)$/.test(r));
const exts = ['', '.js', '.jsx', '.ts', '.tsx', '.mjs', '/index.js', '/index.jsx', '/index.ts', '/index.tsx'];
let importsQuebrados = 0;
for (const { rel } of codigo) {
  const txt = ler(rel);
  for (const m of txt.matchAll(/(?:import|from)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const alvo = path.join(path.dirname(rel), m[1]);
    if (!exts.some((e) => existe(alvo + e))) {
      importsQuebrados++;
      erros.push(`${rel} importa "${m[1]}", que não existe.`);
    }
  }
}
if (codigo.length && !importsQuebrados) ok.push(`${codigo.length} arquivos em src/ com todos os imports certos`);
if (!codigo.length) erros.push('A pasta src/ está vazia ou não existe.');

// 4) package-lock.json bate com o package.json (senão o "npm ci" da Cloudflare falha)
if (existe('package.json') && existe('package-lock.json')) {
  try {
    const pkg = JSON.parse(ler('package.json'));
    const lock = JSON.parse(ler('package-lock.json'));
    const raiz = lock.packages?.[''] || {};
    const dif = [];
    for (const campo of ['dependencies', 'devDependencies']) {
      const a = pkg[campo] || {};
      const b = raiz[campo] || {};
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k]) dif.push(`${k} (${a[k] || '-'} no package.json, ${b[k] || '-'} no lock)`);
    }
    if (dif.length) erros.push(`package-lock.json não bate com o package.json: ${dif.join('; ')}. Rode "npm install" e envie os dois.`);
    else ok.push('package-lock.json bate com o package.json');
  } catch (e) {
    erros.push(`Não consegui ler o package.json ou o package-lock.json: ${e.message}`);
  }
}

// 5) Tamanho dos arquivos públicos (Cloudflare: máximo 25 MiB por arquivo)
const publicos = listar('public');
for (const { rel, size } of publicos) {
  const mb = (size / MiB).toFixed(2);
  if (size > 25 * MiB) erros.push(`${rel} tem ${mb} MB: a Cloudflare recusa arquivos acima de 25 MiB.`);
  else if (/-mobile\.glb$/i.test(rel) && size > 0.9 * MiB) avisos.push(`${rel} tem ${mb} MB: a meta do celular é até 0,7 MB (workflow /comprimir-modelo-3d).`);
  else if (/\.glb$/i.test(rel) && !/-mobile\.glb$/i.test(rel) && size > 2 * MiB) avisos.push(`${rel} tem ${mb} MB: a meta do computador é até 1,5 MB (workflow /comprimir-modelo-3d).`);
  else if (/\.(png|jpe?g)$/i.test(rel) && size > 600 * 1024) avisos.push(`${rel} tem ${mb} MB: converta para WebP ou diminua.`);
}
const glbs = publicos.filter((f) => /\.glb$/i.test(f.rel));
for (const g of glbs.filter((f) => !/-mobile\.glb$/i.test(f.rel))) {
  const mobile = g.rel.replace(/\.glb$/i, '-mobile.glb');
  if (!publicos.some((f) => f.rel === mobile)) avisos.push(`Falta a versão de celular ${mobile}.`);
}
if (glbs.length) {
  const usaMeshopt = codigo.some(({ rel }) => /setMeshoptDecoder/.test(ler(rel)));
  if (!usaMeshopt) erros.push('Há modelos .glb, mas o código não chama loader.setMeshoptDecoder(MeshoptDecoder): modelos comprimidos não abrem.');
  else ok.push(`${glbs.length} modelos .glb, com o decodificador meshopt ligado`);
}

// 6) Cloudflare: Workers ou Pages, sem misturar
if (existe('wrangler.json') || existe('wrangler.jsonc') || existe('wrangler.toml')) {
  const nome = ['wrangler.json', 'wrangler.jsonc', 'wrangler.toml'].find(existe);
  const txt = ler(nome);
  if (/["']?directory["']?\s*[:=]\s*["']\.\/dist["']/.test(txt)) ok.push(`${nome} (Workers) publica a pasta ./dist`);
  else avisos.push(`${nome} existe, mas não aponta assets.directory para "./dist". Se o projeto for Pages, apague este arquivo.`);
  if (/pages/i.test(existe('README.md') ? ler('README.md') : '') && !/workers/i.test(ler('README.md'))) avisos.push('O README fala em Cloudflare Pages, mas existe wrangler (Workers). Escolha um só.');
}

// 7) Celular: um limite só, botões com a fonte do site
const css = listar('src', (r) => /\.css$/.test(r)).map(({ rel }) => ler(rel)).join('\n');
const js = codigo.map(({ rel }) => ler(rel)).join('\n');
const bp = js.match(/MOBILE_BREAKPOINT\s*=\s*(\d+)/);
if (bp) {
  const n = Number(bp[1]);
  if (css && !css.includes(`max-width: ${n - 1}px`)) avisos.push(`MOBILE_BREAKPOINT é ${n}, mas o CSS não usa "max-width: ${n - 1}px". Use o mesmo limite no CSS e no JS.`);
  else ok.push(`limite de celular único (${n}px) no CSS e no JS`);
  const outros = [...js.matchAll(/innerWidth\s*[<>]=?\s*(\d{3,4})/g)].map((m) => Number(m[1])).filter((v) => v !== n);
  if (outros.length) avisos.push(`O JS usa outros limites de largura (${[...new Set(outros)].join(', ')}) além do MOBILE_BREAKPOINT.`);
} else if (codigo.length) {
  avisos.push('Não achei a constante MOBILE_BREAKPOINT. Crie uma só e use o mesmo valor no CSS.');
}
if (css && !/button[^{]*\{[^}]*font-family:\s*inherit/.test(css.replace(/\n/g, ' '))) avisos.push('Falta "button, input, select, textarea { font-family: inherit; }" no CSS (os botões ficam em Arial).');
if (css && !/100lvh/.test(css) && /webgl|canvas/i.test(js)) avisos.push('O canvas 3D não usa 100lvh: no celular o modelo pode dar um pulo no primeiro scroll.');
if (css && !/prefers-reduced-motion/.test(css)) avisos.push('O CSS não trata prefers-reduced-motion.');

// 7b) Movimento PC × celular (references/regras-pc-e-celular.md)
const htmlTodo = (existe('index.html') ? ler('index.html') : '') + js;
if (/syncTouch\s*:\s*true/.test(js)) erros.push('Lenis com syncTouch: true: no celular a rolagem fica "de sabão" ou trava. Use syncTouch: false (regra 2).');
if (/<select[\s>]/.test(htmlTodo) && !/data-seletor|SeletorProprio|seletor-proprio|role="combobox"|role=\{?["']combobox/.test(htmlTodo)) avisos.push('Há <select> com a lista nativa do navegador. Use templates/modulos/seletor-proprio.js (regra 13).');
if (/\.(marquee|faixa)[\w-]*\s*\{[^}]*animation\s*:/.test(css.replace(/\n/g, ' '))) avisos.push('A faixa (marquee) usa animação CSS: ela para no Android com "remover animações" e não reage ao dedo. Use templates/modulos/faixa-viva.js (regra 8).');
if (/if\s*\(\s*(?:reduced|REDUCED|reducedMotion|reduce|prefersReduced)\s*\)\s*\{?\s*return/.test(js)) avisos.push('O JS sai cedo com "reduzir movimento" (if (reduced) return). Corte só o que anda sozinho; o que segue o scroll continua (regra 1).');
if (/grid-template-columns:\s*1fr\s*;/.test(css)) avisos.push('Há grid com "grid-template-columns: 1fr": texto longo (ex.: opção de formulário) empurra a página para o lado no celular. Use minmax(0, 1fr) (regra 13).');
if (/style\.filter\s*=\s*`blur/.test(js) && !/'lite'|'leve'|"lite"|"leve"/.test(js)) avisos.push('Texto animado com filter: blur sem modo leve para o celular. Use templates/modulos/revelar-palavras.js (regra 6).');

// 7c) SEO estrutural e leveza (references/seo-e-leveza.md)
const indexHtml = existe('index.html') ? ler('index.html') : '';
const pkgSeo = existe('package.json') ? JSON.parse(ler('package.json')) : {};
const wranglerTxt = existe('wrangler.json') ? ler('wrangler.json') : '';
if (!existe('src/data/cliente.js')) avisos.push('Falta src/data/cliente.js (contato, endereço e SEO do cliente num arquivo só). Modelo em templates/seo/.');
if (indexHtml && !indexHtml.includes('<!-- SEO -->') && !/property="og:image"/.test(indexHtml)) avisos.push('index.html sem <!-- SEO --> (plugin do <head>) e sem og:image: o link no WhatsApp sai sem prévia.');
if (/property="og:image"\s+content="\/(?!\/)/.test(indexHtml)) avisos.push('og:image com link relativo: o WhatsApp não mostra. Use link completo (plugin-seo + worker).');
if (/fonts\.googleapis\.com/.test(indexHtml)) avisos.push('Google Fonts por CSS externo bloqueia a primeira pintura (~800 ms). Baixe o .woff2 para public/fonts/web/.');
if (/<link[^>]+rel="preload"[^>]+\.glb/.test(indexHtml)) avisos.push('Preload de .glb no HTML disputa a internet com o texto no 4G. Peça o 1º modelo no main.jsx depois do primeiro quadro.');
if (!/pre-renderizar|prerender|renderToString/.test(JSON.stringify(pkgSeo.scripts || {})) && existe('src/main.jsx')) avisos.push('Build sem pré-renderização: o texto do site não está no HTML para o Google. Use templates/seo/ (entry-server + pre-renderizar).');
if (indexHtml.includes('<!-- SEO -->') && wranglerTxt && !/"main"\s*:/.test(wranglerTxt)) {
  const cli = existe('src/data/cliente.js') ? ler('src/data/cliente.js') : '';
  if (/siteUrl:\s*''/.test(cli)) erros.push('seo.siteUrl vazio sem worker: __ORIGEM__ fica escrito no HTML. Ponha "main": "worker/index.js" e run_worker_first no wrangler.json.');
}
if (/method:\s*['"]HEAD['"]/.test(js)) avisos.push('fetch HEAD antes de baixar o modelo: uma ida e volta a mais ao servidor. Baixe direto e, se falhar, tente o próximo arquivo.');
if (/^import\s[^;]*from\s+['"]three['"]/m.test(codigo.filter(({ rel }) => /App\.(j|t)sx?$/.test(rel)).map(({ rel }) => ler(rel)).join('\n'))) avisos.push('App importa three direto: o 3D entra no pacote inicial. Use import() dinâmico da cena.');
if (!publicos.some((f) => /favicon\.(svg|ico|png)$/.test(f.rel))) avisos.push('Sem favicon em public/: o console mostra 404 e o Lighthouse tira ponto.');
if (!publicos.some((f) => /_headers$/.test(f.rel))) avisos.push('Sem public/_headers: sem cache longo para assets e fontes.');

// 8) Git: node_modules e dist não podem ir para o repositório
try {
  const rastreados = execSync('git ls-files', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  if (/^node_modules\//m.test(rastreados)) erros.push('node_modules está no Git. Tire do repositório e confira o .gitignore.');
  if (/^dist\//m.test(rastreados)) erros.push('dist está no Git. Tire do repositório e confira o .gitignore.');
} catch {
  avisos.push('Esta pasta não é um repositório Git (ou o git não está instalado).');
}

// Resultado
console.log('\nConferência do site\n');
for (const m of ok) console.log(`  OK     ${m}`);
for (const m of avisos) console.log(`  AVISO  ${m}`);
for (const m of erros) console.log(`  ERRO   ${m}`);
console.log(`\n${erros.length} erro(s), ${avisos.length} aviso(s).`);
console.log(erros.length ? 'Corrija os erros antes de enviar ao GitHub.\n' : 'Pode rodar "npm ci" e "npm run build" para a conferência final.\n');
process.exit(erros.length ? 1 : 0);
