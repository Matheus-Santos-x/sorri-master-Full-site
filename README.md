# Sorri Master — Odontologia Avançada (site 3D)

Site com scroll 3D, feito com **React + Vite + Three.js + GSAP ScrollTrigger + Lenis**.
Pensado primeiro para o celular.

## Onde mudar cada coisa

| O que | Arquivo |
|---|---|
| Textos de todas as seções, perguntas frequentes, telefone, endereço | `src/data/chapters.js` |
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

## Publicar na Cloudflare Pages (via GitHub)

- **Framework preset:** Vite
- **Build command:** `npm run build`
- **Build output directory:** `dist`
