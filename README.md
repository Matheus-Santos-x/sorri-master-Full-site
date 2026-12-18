# Sorri Master — Odontologia Avançada (site 3D)

Site com scroll 3D, feito com **React + Vite + Three.js + GSAP ScrollTrigger + Lenis**.
Pensado primeiro para o celular.

## Onde mudar cada coisa

| O que | Arquivo |
|---|---|
| **Dados do cliente**: nome, telefone, WhatsApp, endereço, coordenadas, horário, Instagram e textos do Google / prévia do WhatsApp | `src/data/cliente.js` |
| Textos de todas as seções e perguntas frequentes | `src/data/chapters.js` |
| Dentistas, fotos e vídeo em "Quem somos" (hoje só aparece o convite para chamar a equipe) | `team` e `aboutVideo` em `src/data/chapters.js`; fotos e vídeos em `public/images/` e `public/videos/` |
| Posição dos modelos 3D no celular | `stage.mobile` de cada capítulo em `src/data/chapters.js` (`modelPos` e `swingX`) |
| Foto da prótese no botão "Girar em 360°" | `public/images/protese-360.webp` |
| Visual (cores, tamanhos, layout de celular) | `src/styles.css` |
| Cena 3D (câmera, luz, modelos) | `src/scene/DentalStageScene.js` |
| Faixa de tratamentos antes do rodapé | `MARQUEE_ITEMS` em `src/App.jsx` |
| Brilho que segue o dedo nos cards | classe `glow` no elemento (estilo em `src/styles.css`, bloco "Acabamento de alto padrão") |

## Modelos 3D (`public/models/`)

| Arquivo | Usado em |
|---|---|
| `implante.glb`, `lentes.glb`, `protese.glb` | computador |
| `implante-mobile.glb`, `lentes-mobile.glb`, `protese-mobile.glb` | celular (versões mais leves) |

Os arquivos são comprimidos com **meshopt** e têm texturas em **WebP**; o site já tem o decodificador ligado.
Se um arquivo não existir, o site mostra o modelo 3D feito em código no lugar.

Para o site abrir rápido, cada modelo deve ficar com uns 1,3 MB no computador e 0,6 MB no celular.
Para comprimir um modelo novo do Tripo (o `--simplify-ratio` diminui a malha; confira se o modelo continua bonito):

```bash
npx @gltf-transform/cli optimize original.glb implante.glb --compress meshopt --texture-compress webp --texture-size 2048 --simplify-ratio 0.08 --simplify-error 0.0004 --join false --instance false --flatten false
```

Para a versão de celular, troque para `--texture-size 1024 --simplify-ratio 0.07` e salve como `implante-mobile.glb`.

Para testar um `.glb` no navegador sem publicar, abra o site com `?modelos` no fim do endereço
(por exemplo `https://seusite.com/?modelos`) e use o botão **.GLB** no topo.

## Rodar localmente

```bash
npm install
npm run dev
```

## SEO estrutural (como funciona)

- **`<head>` gerado no build** por `scripts/seo/plugin-seo.mjs` a partir de `src/data/cliente.js`: título, descrição, canonical, Open Graph (WhatsApp/Facebook), Twitter/X, geo e **JSON-LD** (`Dentist` — tipo de LocalBusiness — + `WebSite` + `WebPage` + `FAQPage` montado das perguntas de `chapters.js`).
- **HTML pré-renderizado**: o build coloca o texto completo da página no `index.html` (`scripts/seo/pre-renderizar.mjs`). O Google lê tudo sem rodar JavaScript e o visitante vê o texto antes do 3D; o React só "acorda" a página (`hydrateRoot`).
- **`robots.txt` e `sitemap.xml`** são gerados no build.
- **Domínio**: enquanto `seo.siteUrl` estiver vazio, o worker (`worker/index.js`) troca `__ORIGEM__` pelo endereço em que o site foi aberto, para a prévia do WhatsApp ter link completo. Quando o domínio oficial estiver no ar, preencha `seo.siteUrl`.
- **Imagem da prévia** (`public/og-image.jpg`, 1200×630) e ícone (`public/apple-touch-icon.png`): `npm run build && npm run imagem-og` gera os dois a partir do próprio site.
- **Leveza**: o 3D (three.js) vem num arquivo separado e só é pedido depois que o texto aparece; o modelo da abertura baixa primeiro e os outros dois depois, quando o navegador está livre; fontes no próprio site; cache longo em `public/_headers`.

## Publicar na Cloudflare Workers (via GitHub)

O projeto usa **Cloudflare Workers (Workers Builds)** pelo `wrangler.json` da raiz:

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Pasta publicada:** `./dist`, com o worker `worker/index.js` na frente só de `/`, `/robots.txt` e `/sitemap.xml`

Para testar localmente exatamente como na Cloudflare: `npm run build && npm run preview:worker` e abra `http://localhost:8787`.
