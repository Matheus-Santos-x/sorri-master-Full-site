// Usado só no build: gera o HTML da página para os robôs do Google lerem todo o texto
// sem precisar rodar JavaScript (scripts/seo/pre-renderizar.mjs).
import React from 'react';
import { renderToString } from 'react-dom/server';
import App from './App.jsx';

export function render() {
  return renderToString(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
