// ============================================================================
// DADOS DO CLIENTE — LOCALIZAÇÃO, CONTATO E SEO (edite só este arquivo)
// ============================================================================
// Tudo o que muda de um cliente para outro fica aqui: nome, telefone, WhatsApp,
// endereço, horário, redes sociais e os textos que aparecem no Google e na
// prévia do WhatsApp. O site (src/data/chapters.js → CLINIC) e o <head> gerado
// no build (scripts/seo/plugin-seo.mjs) leem daqui.
//
// Regra: NUNCA inventar dado. Campo sem informação confirmada fica '' ou null —
// ele simplesmente some do site e dos dados estruturados.
// Odontologia (CFO): sem prometer resultado, sem "antes e depois" sem autorização.

export const CLIENTE = {
  // ---------------------------------------------------------------- IDENTIDADE
  nome: 'Sorri Master',
  subtitulo: 'Odontologia Avançada',
  nomeAlternativo: 'Sorri Master Odontologia Avançada',
  razaoSocial: '',
  cnpj: '',
  // Tipo no schema.org (subtipo de LocalBusiness). Odontologia: 'Dentist' · Advocacia: 'LegalService'
  tipoSchema: 'Dentist',
  logo: '/apple-touch-icon.png',
  fotos: [], // fotos reais da clínica (ex.: '/images/fachada.webp') entram no Google como imagem do negócio
  // Dentistas responsáveis com CRO (só com dado confirmado): { nome, cargo, registro: 'CROSP 000.000' }
  responsaveis: [],
  especialidades: [
    'Implantes dentários',
    'Lentes de contato dental',
    'Clareamento dental',
    'Próteses dentárias',
    'Reabilitação oral',
    'Ortodontia',
    'Endodontia (tratamento de canal)',
    'Odontologia preventiva',
  ],

  // ------------------------------------------------------------------ CONTATO
  telefone: { exibir: '(14) 99742-0792', internacional: '+5514997420792' },
  // WhatsApp só com dígitos, DDI + DDD
  whatsapp: '5514997420792',
  email: '',
  instagram: { url: 'https://www.instagram.com/sorri.master/', usuario: '@sorri.master' },
  // Perfis oficiais (Instagram, Google Meu Negócio, Facebook...) — viram "sameAs" no Google
  redes: ['https://www.instagram.com/sorri.master/'],

  // ----------------------------------------------------------------- ENDEREÇO
  endereco: {
    rua: 'Rua Geraldo Pereira de Barros, 711',
    bairro: 'Centro',
    cidade: 'Lençóis Paulista',
    uf: 'SP',
    cep: '18680-020',
    pais: 'BR',
  },
  // Coordenadas do link do Google Maps da clínica. null = não informar.
  coordenadas: { lat: -22.5985015, lng: -48.7980195 },
  mapaUrl: 'https://www.google.com/maps/place/Sorri+Master+Odontologia+Avan%C3%A7ada/@-22.5985015,-48.7980195,18z',
  areaAtendida: ['Lençóis Paulista'],

  // ------------------------------------------------------------------ HORÁRIO
  // Texto livre mostrado no site ('' = não mostra). Ex.: 'Segunda a sexta, das 8h às 18h'
  horarioTexto: '',
  // Mesmo horário no formato do Google (dias em inglês). Ex.:
  // [{ dias: ['Monday','Tuesday','Wednesday','Thursday','Friday'], abre: '08:00', fecha: '18:00' }]
  horarios: [],
  faixaDePreco: '',

  // ---------------------------------------------------------------------- SEO
  seo: {
    // Domínio oficial com https e sem barra no fim (ex.: 'https://sorrimaster.com.br').
    // Vazio: o site usa o endereço em que estiver aberto (o worker preenche sozinho).
    siteUrl: '',
    indexar: true,
    idioma: 'pt-BR',
    locale: 'pt_BR',
    corTema: '#f7f5f0',
    // Até ~60 caracteres: título azul no Google
    titulo: 'Sorri Master | Odontologia de Alto Padrão em Lençóis Paulista',
    // Até ~155 caracteres: texto cinza embaixo do título no Google
    descricao:
      'Odontologia avançada de alto padrão em Lençóis Paulista: implantes dentários, lentes de contato dental, próteses e ortodontia com planejamento digital.',
    palavrasChave: [
      'dentista Lençóis Paulista',
      'implante dentário Lençóis Paulista',
      'lentes de contato dental Lençóis Paulista',
      'odontologia de alto padrão',
      'odontologia estética',
      'prótese dentária',
      'ortodontia Lençóis Paulista',
      'clareamento dental',
    ],
    // Prévia do link no WhatsApp / Facebook / X
    ogTitulo: 'Sorri Master — Odontologia Avançada em Lençóis Paulista',
    ogDescricao:
      'Implantes, lentes de contato dental, próteses e ortodontia com precisão digital. Agende sua avaliação pelo WhatsApp.',
    ogImagem: '/og-image.jpg', // 1200 × 630, JPEG (gerada por scripts/seo/gerar-imagem-og.mjs)
    ogImagemLargura: 1200,
    ogImagemAltura: 630,
    ogImagemAlt: 'Abertura do site da Sorri Master Odontologia Avançada com implante dentário em 3D',
    twitterUsuario: '',
  },
};
