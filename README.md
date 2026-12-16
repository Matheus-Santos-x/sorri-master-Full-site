# Sorri Master — Odontologia Avançada (3D Scrollytelling)

Site 3D estilo Apple com estética clara minimalista, construído com **React + Vite + Three.js + GSAP ScrollTrigger + Lenis**.

## Como adicionar seus modelos `.glb` do Tripo Studio
1. Exporte os 3 modelos no Tripo Studio em formato **`.glb`** (com PBR ativado).
2. Salve na pasta `public/models/` com exatamente estes nomes:
   - `public/models/implante.glb`
   - `public/models/lentes.glb`
   - `public/models/protese.glb`
3. O site detecta e substitui automaticamente os modelos procedurais pelos seus `.glb`.
   *(Você também pode clicar no botão `.GLB` no topo da página para testar arquivos ao vivo no navegador.)*

## Rodar localmente
```bash
npm install
npm run dev
```

## Publicar na Cloudflare Pages (via GitHub)
- **Framework preset:** Vite
- **Build command:** `npm run build`
- **Build output directory:** `dist`
