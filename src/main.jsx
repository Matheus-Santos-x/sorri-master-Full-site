import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { MOBILE_BREAKPOINT, MODEL_SLOTS } from './data/chapters.js';

// Primeiro quadro do 3D: o modelo da abertura e o código da cena começam a baixar cedo, em paralelo,
// sem esperar o React acordar a página. Fica fora do HTML de propósito: assim não disputa a internet com
// o texto e as fontes, que aparecem primeiro. Os outros modelos só baixam depois (carregamento preguiçoso).
const celular = window.innerWidth < MOBILE_BREAKPOINT;
const arquivoAbertura = MODEL_SLOTS[0].file; // o mesmo que a cena carrega primeiro (DentalStageScene.autoDetectGLBs)
const modeloAbertura = `/models/${celular ? arquivoAbertura.replace(/\.glb$/, '-mobile.glb') : arquivoAbertura}`;
// Espera o primeiro quadro ser pintado (texto na tela) e só então pede o 3D.
requestAnimationFrame(() => {
  setTimeout(() => {
    const preload = document.createElement('link');
    preload.rel = 'preload';
    preload.as = 'fetch';
    preload.crossOrigin = 'anonymous';
    preload.href = modeloAbertura;
    document.head.appendChild(preload);
    import('./scene/DentalStageScene.js');
  }, 0);
});

const container = document.getElementById('root');
const app = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// No site publicado o HTML já vem pronto (pré-renderizado): o React só liga os eventos.
// No modo de desenvolvimento a página chega vazia e o React desenha tudo.
if (container.firstElementChild) {
  hydrateRoot(container, app);
} else {
  createRoot(container).render(app);
}
