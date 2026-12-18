import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { seoPlugin } from './scripts/seo/plugin-seo.mjs';
import { CLIENTE } from './src/data/cliente.js';
import { CHAPTERS } from './src/data/chapters.js';

const perguntas = CHAPTERS.flatMap((ch) => ch.faq || []).map((item) => ({ pergunta: item.q, resposta: item.a }));

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [
    react(),
    // <head> completo (título, Open Graph, Twitter, JSON-LD Dentist + FAQPage) a partir dos dados do cliente
    seoPlugin({ cliente: CLIENTE, faq: perguntas }),
  ],
  build: {
    // O build de servidor (pré-renderização) só gera o HTML; não copia public/ de novo
    copyPublicDir: !isSsrBuild,
  },
  ssr: {
    // gsap/lenis/lucide entram no pacote do servidor (evita erro de módulo ESM no Node)
    noExternal: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
}));
