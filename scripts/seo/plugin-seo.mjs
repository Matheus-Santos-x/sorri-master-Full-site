// ============================================================================
// SEO ESTRUTURAL — gera o <head> do site a partir de src/data/cliente.js
// ============================================================================
// Coloca no lugar do comentário <!-- SEO --> do index.html:
//   título, descrição, canonical, Open Graph (WhatsApp/Facebook), Twitter,
//   geo, ícones e os dados estruturados JSON-LD (Organização local + FAQPage).
// Também gera robots.txt e sitemap.xml no build.
//
// Endereço do site (siteUrl): se estiver vazio em cliente.js, o build escreve
// __ORIGEM__ e o worker (worker/index.js) troca pelo endereço real em que o site
// foi aberto. Assim a imagem do WhatsApp sempre tem link completo, mesmo antes
// de o domínio oficial existir.

const TOKEN_ORIGEM = '__ORIGEM__';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const limpo = (obj) => {
  if (Array.isArray(obj)) {
    const lista = obj.map(limpo).filter((v) => v !== undefined);
    return lista.length ? lista : undefined;
  }
  if (obj && typeof obj === 'object') {
    const saida = {};
    for (const [k, v] of Object.entries(obj)) {
      const c = limpo(v);
      if (c !== undefined) saida[k] = c;
    }
    return Object.keys(saida).length ? saida : undefined;
  }
  if (obj === '' || obj === null || obj === undefined) return undefined;
  return obj;
};

const absoluto = (origem, caminho) => {
  if (!caminho) return '';
  if (/^https?:\/\//.test(caminho)) return caminho;
  return `${origem}${caminho.startsWith('/') ? '' : '/'}${caminho}`;
};

export function montarJsonLd(cliente, faq, origem) {
  const { seo, endereco, coordenadas, horarios } = cliente;
  const url = `${origem}/`;
  const idNegocio = `${url}#negocio`;

  const negocio = {
    '@type': cliente.tipoSchema,
    '@id': idNegocio,
    name: cliente.nome,
    alternateName: cliente.nomeAlternativo,
    legalName: cliente.razaoSocial,
    taxID: cliente.cnpj,
    description: seo.descricao,
    url,
    image: [absoluto(origem, seo.ogImagem), ...(cliente.fotos || []).map((f) => absoluto(origem, f))],
    logo: absoluto(origem, cliente.logo),
    telephone: cliente.telefone?.internacional,
    email: cliente.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: endereco.rua,
      addressLocality: endereco.cidade,
      addressRegion: endereco.uf,
      postalCode: endereco.cep,
      addressCountry: endereco.pais,
    },
    geo: coordenadas
      ? { '@type': 'GeoCoordinates', latitude: coordenadas.lat, longitude: coordenadas.lng }
      : undefined,
    hasMap: cliente.mapaUrl,
    openingHoursSpecification: (horarios || []).map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: h.dias.map((d) => `https://schema.org/${d}`),
      opens: h.abre,
      closes: h.fecha,
    })),
    areaServed: (cliente.areaAtendida || []).map((nome) => ({ '@type': 'City', name: nome })),
    knowsAbout: cliente.especialidades,
    priceRange: cliente.faixaDePreco,
    sameAs: cliente.redes,
    employee: (cliente.responsaveis || []).map((p) => ({
      '@type': 'Person',
      name: p.nome,
      jobTitle: p.cargo,
      identifier: p.registro,
    })),
  };

  const site = {
    '@type': 'WebSite',
    '@id': `${url}#site`,
    url,
    name: cliente.nome,
    inLanguage: seo.idioma,
    publisher: { '@id': idNegocio },
  };

  const pagina = {
    '@type': 'WebPage',
    '@id': `${url}#pagina`,
    url,
    name: seo.titulo,
    description: seo.descricao,
    inLanguage: seo.idioma,
    isPartOf: { '@id': `${url}#site` },
    about: { '@id': idNegocio },
    primaryImageOfPage: absoluto(origem, seo.ogImagem),
  };

  const grafo = [negocio, site, pagina];

  if (faq?.length) {
    grafo.push({
      '@type': 'FAQPage',
      '@id': `${url}#duvidas`,
      isPartOf: { '@id': `${url}#pagina` },
      mainEntity: faq.map((item) => ({
        '@type': 'Question',
        name: item.pergunta,
        acceptedAnswer: { '@type': 'Answer', text: item.resposta },
      })),
    });
  }

  return limpo({ '@context': 'https://schema.org', '@graph': grafo });
}

export function montarHead(cliente, faq, origem) {
  const { seo, endereco, coordenadas } = cliente;
  const url = `${origem}/`;
  const imagem = absoluto(origem, seo.ogImagem);
  const json = JSON.stringify(montarJsonLd(cliente, faq, origem)).replace(/</g, '\\u003c');

  const linhas = [
    `<title>${esc(seo.titulo)}</title>`,
    `<meta name="description" content="${esc(seo.descricao)}" />`,
    seo.palavrasChave?.length ? `<meta name="keywords" content="${esc(seo.palavrasChave.join(', '))}" />` : '',
    `<meta name="robots" content="${seo.indexar === false ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1'}" />`,
    origem ? `<link rel="canonical" href="${esc(url)}" />` : '',
    `<meta name="theme-color" content="${esc(seo.corTema)}" />`,
    `<meta name="format-detection" content="telephone=no" />`,
    `<link rel="icon" href="/favicon.svg" type="image/svg+xml" />`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png" />`,
    // Open Graph: é o que o WhatsApp, Facebook, LinkedIn e iMessage leem para montar a prévia do link
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="${esc(seo.locale)}" />`,
    `<meta property="og:site_name" content="${esc(cliente.nome)}" />`,
    `<meta property="og:title" content="${esc(seo.ogTitulo || seo.titulo)}" />`,
    `<meta property="og:description" content="${esc(seo.ogDescricao || seo.descricao)}" />`,
    origem ? `<meta property="og:url" content="${esc(url)}" />` : '',
    `<meta property="og:image" content="${esc(imagem)}" />`,
    imagem.startsWith('https://') ? `<meta property="og:image:secure_url" content="${esc(imagem)}" />` : '',
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="${seo.ogImagemLargura}" />`,
    `<meta property="og:image:height" content="${seo.ogImagemAltura}" />`,
    `<meta property="og:image:alt" content="${esc(seo.ogImagemAlt)}" />`,
    // Twitter / X
    `<meta name="twitter:card" content="summary_large_image" />`,
    seo.twitterUsuario ? `<meta name="twitter:site" content="${esc(seo.twitterUsuario)}" />` : '',
    `<meta name="twitter:title" content="${esc(seo.ogTitulo || seo.titulo)}" />`,
    `<meta name="twitter:description" content="${esc(seo.ogDescricao || seo.descricao)}" />`,
    `<meta name="twitter:image" content="${esc(imagem)}" />`,
    `<meta name="twitter:image:alt" content="${esc(seo.ogImagemAlt)}" />`,
    // Busca local
    `<meta name="geo.region" content="${esc(`${endereco.pais}-${endereco.uf}`)}" />`,
    `<meta name="geo.placename" content="${esc(endereco.cidade)}" />`,
    coordenadas ? `<meta name="geo.position" content="${coordenadas.lat};${coordenadas.lng}" />` : '',
    coordenadas ? `<meta name="ICBM" content="${coordenadas.lat}, ${coordenadas.lng}" />` : '',
    `<script type="application/ld+json">${json}</script>`,
  ];
  return linhas.filter(Boolean).join('\n    ');
}

export function montarRobots(origem) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origem}/sitemap.xml\n`;
}

export function montarSitemap(origem) {
  const hoje = new Date().toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origem}/</loc>
    <lastmod>${hoje}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
}

/**
 * Plugin do Vite. Uso em vite.config.js:
 *   seoPlugin({ cliente: CLIENTE, faq: [{ pergunta, resposta }] })
 */
export function seoPlugin({ cliente, faq }) {
  let origem = '';
  let ehBuild = false;
  return {
    name: 'seo-estrutural',
    configResolved(config) {
      ehBuild = config.command === 'build' && !config.build.ssr;
      const fixo = (cliente.seo.siteUrl || '').replace(/\/+$/, '');
      origem = fixo || (ehBuild ? TOKEN_ORIGEM : '');
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes('<!-- SEO -->')) {
          throw new Error('index.html precisa do comentário <!-- SEO --> dentro do <head>.');
        }
        return html.replace('<!-- SEO -->', montarHead(cliente, faq, origem));
      },
    },
    generateBundle() {
      if (!ehBuild) return;
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: montarRobots(origem) });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: montarSitemap(origem) });
    },
  };
}
