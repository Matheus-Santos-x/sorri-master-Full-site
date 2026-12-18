// Worker do Cloudflare: entrega os arquivos de dist/ e, nas páginas que precisam
// de link completo (página inicial, robots.txt e sitemap.xml), troca __ORIGEM__
// pelo endereço em que o site foi aberto (ex.: https://seudominio.com.br).
// Isso mantém a prévia do WhatsApp/Facebook funcionando em qualquer domínio.
// Quando o domínio oficial for preenchido em src/data/cliente.js (seo.siteUrl),
// o build já escreve o endereço fixo e a troca aqui simplesmente não acha nada.

const COM_ORIGEM = new Set(['/', '/index.html', '/robots.txt', '/sitemap.xml']);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const resposta = await env.ASSETS.fetch(request);
    if (!COM_ORIGEM.has(url.pathname) || !resposta.ok || request.method !== 'GET') return resposta;

    const tipo = resposta.headers.get('content-type') || '';
    if (!/text\/|xml/.test(tipo)) return resposta;

    const corpo = (await resposta.text()).replaceAll('__ORIGEM__', url.origin);
    const cabecalhos = new Headers(resposta.headers);
    cabecalhos.delete('content-length');
    cabecalhos.delete('etag');
    if (tipo.includes('text/html')) {
      // A página muda a cada publicação: o navegador sempre confere se há versão nova
      cabecalhos.set('cache-control', 'public, max-age=0, must-revalidate');
    }
    return new Response(corpo, { status: resposta.status, headers: cabecalhos });
  },
};
