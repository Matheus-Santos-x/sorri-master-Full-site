/** Abaixo desta largura (px) o site usa o layout e o 3D de celular. */
export const MOBILE_BREAKPOINT = 960;

export const CLINIC = {
  name: 'Sorri Master',
  subtitle: 'Odontologia Avançada',
  address: 'Rua Geraldo Pereira de Barros, 711 — Centro',
  city: 'Lençóis Paulista, SP',
  cep: '18680-020',
  phoneDisplay: '(14) 99742-0792',
  whatsappDigits: '5514997420792',
  instagramHandle: '@sorri.master',
  instagramUrl: 'https://www.instagram.com/sorri.master/',
  /**
   * Dentistas mostrados em "Quem somos", embaixo do botão "Falar com a equipe".
   * Vazio ([]) = só aparece o convite para chamar a equipe no WhatsApp, sem nomes.
   * Para mostrar alguém, coloque um bloco assim:
   *   { name: 'Dra. Fulana', role: 'Ortodontia', cro: 'CROSP 000.000', photo: '/images/fulana.jpg' },
   * (suba a foto em public/images/; com photo: null aparecem as iniciais).
   */
  team: [],
  /**
   * Vídeo da clínica em "Quem somos". Suba o arquivo em public/videos/ e preencha, por exemplo:
   * aboutVideo: { src: '/videos/clinica.mp4', poster: '/images/clinica.jpg', aspect: '16 / 9' },
   * Use aspect: '9 / 16' para vídeo gravado em pé no celular. Com null, o espaço não aparece.
   * O arquivo precisa ter menos de 25 MB (limite da Cloudflare).
   */
  aboutVideo: null,
  mapsUrl:
    'https://www.google.com/maps/place/Sorri+Master+Odontologia+Avan%C3%A7ada/@-22.5985015,-48.7980195,18z',
};

/**
 * fitSize: tamanho (maior medida) em que cada .glb é encaixado na cena.
 * A prótese e as lentes são largas, por isso ficam menores que o implante, que é alto.
 */
export const MODEL_SLOTS = [
  { key: 'implante', label: 'Implante & Coroa', file: 'implante.glb', fitSize: 2.9 },
  { key: 'lentes', label: 'Lentes em Porcelana', file: 'lentes.glb', fitSize: 2.1 },
  { key: 'protese', label: 'Prótese & Reabilitação', file: 'protese.glb', fitSize: 2.25 },
];

/**
 * Tamanho dos modelos no celular (1 = igual ao computador). Eles passam por trás dos textos.
 * A posição de cada um no celular fica em stage.mobile de cada capítulo: modelPos[0] é o lado
 * (negativo = esquerda, positivo = direita, 0 = meio) e swingX é até onde ele vai antes de voltar.
 */
export const MOBILE_MODEL_SCALE = 0.95;

export const CHAPTERS = [
  {
    id: 'abertura',
    layout: 'hero',
    index: '01',
    navLabel: 'Início',
    modelKey: 'implante',
    themeBg: '#f7f5f0',
    themeGlow: 'rgba(182, 145, 88, 0.14)',
    eyebrow: 'Odontologia Avançada · Lençóis Paulista',
    title: 'Odontologia de precisão desenhada para sorrisos naturais.',
    body: 'Implantes dentários, lentes em porcelana, próteses e ortodontia conduzidos com planejamento digital e atendimento individualizado no Centro de Lençóis Paulista.',
    bodyMobile: 'Implantes, lentes, próteses e ortodontia com planejamento digital, no Centro de Lençóis Paulista.',
    align: 'left',
    metrics: [
      { value: '0,2 mm', label: 'Precisão em porcelana' },
      { value: '3D', label: 'Planejamento digital' },
    ],
    stage: {
      // Luzes da cena: key = luz principal, accent/cool = luzes que giram em volta do modelo,
      // halo = brilho atrás do modelo, spot = onde fica o foco de luz no fundo (em % da tela)
      light: { key: '#fff4e2', accent: '#f0c27a', cool: '#9fc3ff', halo: '#f6dcae', spot: [68, 46], spotMobile: [62, 26] },
      cameraPos: [0.0, 0.3, 6.2],
      cameraTarget: [-0.85, 0.0, 0],
      fov: 35,
      modelPos: [0.95, 0.02, 0],
      modelRot: [0.1, -0.4, 0.05],
      explode: 0.0,
      mobile: {
        cameraPos: [0, 0.2, 8.0],
        cameraTarget: [0, -0.2, 0],
        fov: 40,
        modelPos: [0.5, 0.62, 0],
      },
    },
  },
  {
    id: 'implantes',
    layout: 'procedure',
    index: '02',
    navLabel: 'Implantes',
    modelKey: 'implante',
    themeBg: '#f2f4f7',
    themeGlow: 'rgba(120, 146, 178, 0.13)',
    eyebrow: 'Capítulo 02 · Implantes Dentários',
    title: 'Estabilidade biológica pensada camada por camada.',
    body: 'Do implante helicoidal em titânio biocompatível ao pilar protético sob medida e à coroa em porcelana translúcida: cada componente se encaixa no mícron para devolver segurança ao mastigar e sorrir.',
    bodyMobile: 'Implante em titânio, pilar sob medida e coroa em porcelana: cada peça encaixada para você voltar a mastigar e sorrir com segurança.',
    align: 'left',
    callouts: [
      {
        tag: 'CAMADA 01',
        title: 'Coroa em Porcelana Translúcida',
        detail: 'Brilho, textura e cor calibrados ao esmalte natural.',
      },
      {
        tag: 'CAMADA 02',
        title: 'Pilar Protético Sob Medida',
        detail: 'Vedação gengival precisa para saúde a longo prazo.',
      },
      {
        tag: 'CAMADA 03',
        title: 'Implante em Titânio Grau 5',
        detail: 'Roscas progressivas com alta estabilidade primária.',
      },
    ],
    stage: {
      // Luzes da cena: key = luz principal, accent/cool = luzes que giram em volta do modelo,
      // halo = brilho atrás do modelo, spot = onde fica o foco de luz no fundo (em % da tela)
      light: { key: '#f3f7ff', accent: '#8fb6ff', cool: '#f2c784', halo: '#dbe7fb', spot: [70, 48], spotMobile: [56, 24] },
      cameraPos: [-0.35, 0.2, 6.45],
      cameraTarget: [-0.75, 0.0, 0],
      fov: 34,
      modelPos: [1.18, 0.05, 0],
      modelRot: [0.15, 1.45, -0.04],
      explode: 1.0,
      mobile: {
        cameraPos: [0, 0.2, 8.0],
        cameraTarget: [0, -0.2, 0],
        fov: 40,
        modelPos: [0.38, 0.7, 0],
      },
    },
  },
  {
    id: 'estetica',
    layout: 'procedure',
    index: '03',
    navLabel: 'Lentes',
    modelKey: 'lentes',
    themeBg: '#faf9f6',
    themeGlow: 'rgba(196, 165, 114, 0.15)',
    eyebrow: 'Capítulo 03 · Estética & Lentes de Contato',
    title: 'Lentes ultrafinas que respeitam a harmonia do seu rosto.',
    body: 'Lentes de contato dental e clareamento supervisionado projetados com equilíbrio de proporção, translucidez natural e preservação máxima da estrutura dental.',
    bodyMobile: 'Lentes de contato dental e clareamento com proporção, translucidez natural e o máximo de preservação do dente.',
    align: 'right',
    callouts: [
      {
        tag: 'PORCELANA',
        title: 'Lentes de Contato Dental',
        detail: 'Lâminas ultrafinas com acabamento polido e naturalidade real.',
      },
      {
        tag: 'ESTÉTICA',
        title: 'Clareamento Assistido',
        detail: 'Protocolos seguros com controle de sensibilidade e uniformidade.',
      },
    ],
    stage: {
      // Luzes da cena: key = luz principal, accent/cool = luzes que giram em volta do modelo,
      // halo = brilho atrás do modelo, spot = onde fica o foco de luz no fundo (em % da tela)
      light: { key: '#fff6f0', accent: '#ffc9b8', cool: '#b9d4ff', halo: '#fbe3d8', spot: [30, 48], spotMobile: [40, 22] },
      cameraPos: [0.45, 0.32, 5.2],
      cameraTarget: [0.75, 0.05, 0],
      fov: 31,
      modelPos: [-1.05, 0.02, 0],
      modelRot: [0.12, 0.42, 0.02],
      explode: 0.0,
      mobile: {
        cameraPos: [0, 0.2, 8.0],
        cameraTarget: [0, -0.2, 0],
        fov: 40,
        modelPos: [-0.2, 0.85, 0],
        swingX: -0.6, // chega pela esquerda e volta para perto do meio
      },
    },
  },
  {
    id: 'proteses',
    layout: 'specialties',
    index: '04',
    navLabel: 'Próteses',
    modelKey: 'protese',
    themeBg: '#f3efe7',
    themeGlow: 'rgba(182, 145, 88, 0.16)',
    eyebrow: 'Capítulo 04 · Próteses, Ortodontia & Prevenção',
    title: 'Reabilitação oral completa sob o mesmo padrão clínico.',
    body: 'Reunimos próteses personalizadas, ortodontia, endodontia e prevenção em um atendimento pontual e acolhedor, com o mesmo cuidado em cada etapa.',
    bodyMobile: 'Próteses, ortodontia, canal e prevenção no mesmo lugar, com o mesmo cuidado.',
    align: 'left',
    specialties: [
      { name: 'Próteses & Reabilitação', desc: 'Reconstrução funcional e estética com conforto diário.' },
      { name: 'Implantes Dentários', desc: 'Reposição unitária ou total com planejamento preciso.' },
      { name: 'Ortodontia', desc: 'Alinhamento dental e correção da mordida em todas as idades.' },
      { name: 'Canal & Prevenção', desc: 'Endodontia segura, profilaxia e acompanhamento contínuo.' },
    ],
    stage: {
      // Luzes da cena: key = luz principal, accent/cool = luzes que giram em volta do modelo,
      // halo = brilho atrás do modelo, spot = onde fica o foco de luz no fundo (em % da tela)
      light: { key: '#fff2df', accent: '#f2b985', cool: '#c6b8ff', halo: '#f5dcc0', spot: [70, 50], spotMobile: [58, 22] },
      cameraPos: [-0.3, 0.45, 5.8],
      cameraTarget: [-0.7, -0.05, 0],
      fov: 34,
      modelPos: [1.12, -0.04, 0],
      modelRot: [0.22, -0.55, -0.03],
      explode: 0.0,
      mobile: {
        cameraPos: [0, 0.2, 8.0],
        cameraTarget: [0, -0.2, 0],
        fov: 40,
        modelPos: [0.2, 0.9, 0],
        swingX: 0.6, // chega pela direita e volta para perto do meio
      },
    },
  },
  {
    id: 'sobre',
    layout: 'about',
    index: '05',
    navLabel: 'Quem somos',
    modelKey: null, // sem modelo 3D nesta seção
    themeBg: '#f5f2ec',
    themeGlow: 'rgba(182, 145, 88, 0.13)',
    eyebrow: 'Capítulo 05 · Quem somos',
    title: 'Cuidado próximo, com padrão de odontologia avançada.',
    body: 'A Sorri Master fica no Centro de Lençóis Paulista. Implantes, lentes de contato dental, próteses, ortodontia, canal e prevenção são feitos no mesmo lugar, por uma equipe de dentistas, com planejamento antes de cada etapa.',
    align: 'center',
    values: [
      {
        title: 'Planejamento antes de tratar',
        desc: 'Cada caso começa com avaliação e planejamento, para você saber o que será feito e por quê.',
      },
      {
        title: 'Explicação clara',
        desc: 'Você conhece as opções, as etapas e os prazos do seu tratamento antes de decidir.',
      },
      {
        title: 'Acompanhamento depois',
        desc: 'O cuidado continua depois do tratamento, com retornos e prevenção.',
      },
    ],
    stage: {
      // Luzes da cena: key = luz principal, accent/cool = luzes que giram em volta do modelo,
      // halo = brilho atrás do modelo, spot = onde fica o foco de luz no fundo (em % da tela)
      light: { key: '#fff4e2', accent: '#f0c27a', cool: '#9fc3ff', halo: '#f6dcae', spot: [50, 40], spotMobile: [50, 30] },
      cameraPos: [0.4, 0.5, 6.4],
      cameraTarget: [0.75, -0.05, 0],
      fov: 34,
      modelPos: [-1.15, -0.02, 0],
      modelRot: [0.3, 0.55, 0.02],
      explode: 0.0,
      mobile: {
        cameraPos: [0, 0.6, 8.4],
        cameraTarget: [0, -0.4, 0],
        fov: 42,
        modelPos: [0, 0.9, -0.4],
      },
    },
  },
  {
    id: 'como-funciona',
    layout: 'steps',
    index: '06',
    navLabel: 'Como funciona',
    nav: false,
    modelKey: null, // sem modelo 3D nesta seção
    themeBg: '#f2f3f5',
    themeGlow: 'rgba(120, 146, 178, 0.11)',
    eyebrow: 'Capítulo 06 · Como funciona',
    title: 'Como é a sua primeira consulta.',
    body: 'Do primeiro contato ao fim do tratamento, você sabe qual é o próximo passo.',
    align: 'center',
    steps: [
      {
        title: 'Você chama no WhatsApp',
        desc: 'Conta o que está sentindo ou o que quer mudar no sorriso, e a equipe combina o melhor horário.',
      },
      {
        title: 'Avaliação na clínica',
        desc: 'O dentista examina, conversa com você e, quando necessário, pede exames complementares.',
      },
      {
        title: 'Plano de tratamento',
        desc: 'Você recebe as opções para o seu caso, com etapas, prazos e valores, antes de começar.',
      },
      {
        title: 'Tratamento e retornos',
        desc: 'Com tudo combinado, o tratamento começa, com acompanhamento em cada etapa.',
      },
    ],
    stage: {
      // Luzes da cena: key = luz principal, accent/cool = luzes que giram em volta do modelo,
      // halo = brilho atrás do modelo, spot = onde fica o foco de luz no fundo (em % da tela)
      light: { key: '#f3f7ff', accent: '#8fb6ff', cool: '#f2c784', halo: '#dbe7fb', spot: [50, 40], spotMobile: [50, 30] },
      cameraPos: [-0.3, 0.25, 6.6],
      cameraTarget: [-0.75, 0.0, 0],
      fov: 34,
      modelPos: [1.2, 0.02, 0],
      modelRot: [0.12, 2.6, 0.05],
      explode: 0.55,
      mobile: {
        cameraPos: [0, 0.35, 8.4],
        cameraTarget: [0, -0.5, 0],
        fov: 42,
        modelPos: [0, 0.9, -0.4],
      },
    },
  },
  {
    id: 'duvidas',
    layout: 'faq',
    index: '07',
    navLabel: 'Dúvidas',
    nav: false,
    modelKey: null, // sem modelo 3D nesta seção
    themeBg: '#f8f7f3',
    themeGlow: 'rgba(196, 165, 114, 0.12)',
    eyebrow: 'Capítulo 07 · Dúvidas frequentes',
    title: 'Perguntas que mais ouvimos.',
    body: 'Não achou a sua? Pergunte pelo WhatsApp.',
    align: 'center',
    faq: [
      {
        q: 'Como eu agendo uma avaliação?',
        a: 'Pelo WhatsApp (14) 99742-0792 ou pelo formulário no fim desta página. A equipe responde e combina o horário com você.',
      },
      {
        q: 'Onde fica a clínica?',
        a: 'Na Rua Geraldo Pereira de Barros, 711, no Centro de Lençóis Paulista (CEP 18680-020).',
      },
      {
        q: 'Quanto tempo leva um implante dentário?',
        a: 'Depende de cada caso: da quantidade de osso, de quantos dentes serão repostos e da saúde da gengiva. O prazo de cada etapa é definido na avaliação e explicado antes de começar.',
      },
      {
        q: 'Lentes de contato dental estragam os dentes?',
        a: 'A indicação só é feita depois da avaliação. Quando bem indicadas, as lentes são planejadas para preservar ao máximo a estrutura natural do dente.',
      },
      {
        q: 'Eu fico sabendo o valor antes de começar?',
        a: 'Sim. Depois da avaliação, você recebe o plano do seu tratamento com as etapas e os valores antes de decidir.',
      },
      {
        q: 'A clínica atende só estética?',
        a: 'Não. Além de implantes, lentes e próteses, a clínica atende ortodontia, tratamento de canal e prevenção, como limpeza e acompanhamento.',
      },
    ],
    stage: {
      // Luzes da cena: key = luz principal, accent/cool = luzes que giram em volta do modelo,
      // halo = brilho atrás do modelo, spot = onde fica o foco de luz no fundo (em % da tela)
      light: { key: '#fff6f0', accent: '#ffc9b8', cool: '#b9d4ff', halo: '#fbe3d8', spot: [50, 40], spotMobile: [50, 30] },
      cameraPos: [0.45, 0.3, 5.6],
      cameraTarget: [0.75, 0.05, 0],
      fov: 32,
      modelPos: [-1.05, 0.02, 0],
      modelRot: [0.1, -0.35, 0.0],
      explode: 0.0,
      mobile: {
        cameraPos: [0, 0.45, 7.6],
        cameraTarget: [0, -0.35, 0],
        fov: 42,
        modelPos: [0, 0.9, -0.4],
      },
    },
  },
  {
    id: 'agendamento',
    layout: 'closing',
    index: '08',
    navLabel: 'Agendar',
    modelKey: null, // sem modelo 3D nesta seção
    themeBg: '#f6f4ef',
    themeGlow: 'rgba(182, 145, 88, 0.12)',
    eyebrow: 'Capítulo 08 · Avaliação em Lençóis Paulista',
    title: 'Agende sua avaliação na Sorri Master.',
    body: 'Fale diretamente com nossa equipe no WhatsApp para marcar sua avaliação no Centro de Lençóis Paulista e receber um plano transparente para o seu caso.',
    align: 'center',
    stage: {
      // Luzes da cena: key = luz principal, accent/cool = luzes que giram em volta do modelo,
      // halo = brilho atrás do modelo, spot = onde fica o foco de luz no fundo (em % da tela)
      light: { key: '#fff4e2', accent: '#f0c27a', cool: '#9fc3ff', halo: '#f6dcae', spot: [50, 50], spotMobile: [50, 40] },
      cameraPos: [0.0, 0.65, 7.4],
      cameraTarget: [0.0, -0.15, 0],
      fov: 38,
      modelPos: [0.0, 0.55, -1.4],
      modelRot: [0.28, 0.65, 0.0],
      explode: 0.0,
      mobile: {
        cameraPos: [0, 0.65, 8.6],
        cameraTarget: [0, -0.25, 0],
        fov: 44,
        modelPos: [0, 0.9, -1.6],
      },
    },
  },
];
