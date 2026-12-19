import React, { useEffect, useRef } from 'react';
import { MOBILE_BREAKPOINT } from '../data/chapters.js';

// FUNDO VIVO — fica fixo atrás de tudo (inclusive do dente 3D) e respira nos espaços claros.
// Mesmo fundo do site da advocacia, nas cores da Sorri Master (champanhe + azul clínico bem leve).
// Três camadas num único requestAnimationFrame:
//   1) duas cordas desfocadas com um filete de luz que corre por dentro (canvas pequeno, esticado e com blur no CSS)
//   2) textura de linho/mineral gerada UMA vez e só deslocada por transform (custo zero de pixels por quadro)
//   3) grade arquitetônica nítida e quase invisível, com pequenas cruzes que sobem
// O fluxo anda sempre para a frente; rolar a página só acelera por um instante. O cursor curva a corda de leve.

// Cores na paleta da clínica (fundo #f7f5f0, champanhe #a67c46, azul-acinzentado clínico)
const COR = {
  haloCentro: 'rgba(196,160,108,0.46)',
  haloPonta: 'rgba(196,160,108,0.18)',
  corpo: 'rgba(226,206,174,0.6)',
  haloFundo: 'rgba(150,172,200,0.32)',
  haloFundoPonta: 'rgba(150,172,200,0.12)',
  brilho: (a) => `rgba(255,252,246,${a})`,
  linhaGrade: 'rgba(21,24,30,0.04)',
  cruz: 'rgba(166,124,70,0.16)',
};

const TILE = 160;

// Ruído determinístico (mesma textura em todo carregamento)
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gerarTileLinho() {
  const c = document.createElement('canvas');
  c.width = TILE;
  c.height = TILE;
  const g = c.getContext('2d');
  const img = g.createImageData(TILE, TILE);
  const rnd = mulberry32(20240611);
  // Fios do linho: cada linha e cada coluna têm um tom próprio (repete sem emenda no tile)
  const fioH = Array.from({ length: TILE }, () => rnd());
  const fioV = Array.from({ length: TILE }, () => rnd());
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const grao = rnd();
      const v = 226 + grao * 22 + fioH[y] * 9 + fioV[x] * 6 - (grao > 0.985 ? 26 : 0);
      const i = (y * TILE + x) * 4;
      img.data[i] = Math.min(255, v + 4);
      img.data[i + 1] = Math.min(255, v + 2);
      img.data[i + 2] = Math.min(255, v - 2);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

export function LiveBackground() {
  const cordaRef = useRef(null);
  const texturaRef = useRef(null);
  const gradeRef = useRef(null);

  useEffect(() => {
    const corda = cordaRef.current;
    const textura = texturaRef.current;
    const grade = gradeRef.current;
    if (!corda || !textura || !grade) return undefined;

    const cg = corda.getContext('2d');
    const gg = grade.getContext('2d');
    const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let celular = window.innerWidth < MOBILE_BREAKPOINT;

    let W = 0; // tamanho do canvas da corda (resolução reduzida)
    let H = 0;
    let GW = 0; // tamanho da grade em px de CSS
    let GH = 0;
    let dprGrade = 1;
    let larguraAnterior = -1;
    let blurCanvas = ''; // blur aplicado dentro do canvas pequeno (bem mais leve que o filtro CSS por quadro)
    // Navegadores com filtro no canvas 2D: o desfoque é feito na resolução reduzida e o CSS só estica a imagem.
    // Sem suporte (Safari antigo), fica o blur do CSS, como antes.
    const temFiltroCanvas = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;

    const medir = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // No celular a barra de endereço muda só a altura: ignora para não redesenhar nem pular
      if (celular && vw === larguraAnterior && W > 0) return;
      larguraAnterior = vw;
      celular = vw < MOBILE_BREAKPOINT;
      const escala = celular ? 0.34 : 0.42;
      // 100lvh: usa a maior altura da tela para não sobrar faixa quando a barra some
      const altura = Math.max(vh, document.documentElement.clientHeight, corda.parentElement.clientHeight);
      W = Math.max(64, Math.round((vw + 96) * escala));
      H = Math.max(64, Math.round((altura + 96) * escala));
      corda.width = W;
      corda.height = H;
      if (temFiltroCanvas) {
        blurCanvas = `blur(${((celular ? 18 : 26) * escala).toFixed(1)}px)`;
        corda.classList.add('is-blur-interno');
      }

      dprGrade = Math.min(window.devicePixelRatio || 1, celular ? 1.25 : 1.5);
      GW = vw;
      GH = altura;
      grade.width = Math.round(GW * dprGrade);
      grade.height = Math.round(GH * dprGrade);
    };

    textura.style.backgroundImage = `url(${gerarTileLinho()})`;

    // Uma onda principal + harmônica 1,75x (amplitude 0,34x) + leve diagonal; anda sempre para a frente
    const yOnda = (x, base, amp, freq, fase, tempo, incl, curva) =>
      base +
      amp * Math.sin(x * freq - tempo + fase) +
      amp * 0.34 * Math.sin(x * freq * 1.75 - tempo * 1.32 + fase * 1.6) +
      incl * (x - W / 2) +
      curva(x);

    const pontos = new Float32Array(2 * 72);
    const tracar = (base, amp, freq, fase, tempo, incl, curva) => {
      const n = pontos.length / 2;
      for (let i = 0; i < n; i++) {
        const x = -W * 0.06 + (W * 1.12 * i) / (n - 1);
        pontos[i * 2] = x;
        pontos[i * 2 + 1] = yOnda(x, base, amp, freq, fase, tempo, incl, curva);
      }
      cg.beginPath();
      cg.moveTo(pontos[0], pontos[1]);
      for (let i = 1; i < n - 1; i++) {
        const mx = (pontos[i * 2] + pontos[i * 2 + 2]) / 2;
        const my = (pontos[i * 2 + 1] + pontos[i * 2 + 3]) / 2;
        cg.quadraticCurveTo(pontos[i * 2], pontos[i * 2 + 1], mx, my);
      }
      cg.lineTo(pontos[(n - 1) * 2], pontos[(n - 1) * 2 + 1]);
    };

    const gradHorizontal = (pontaCor, centroCor) => {
      const gr = cg.createLinearGradient(0, 0, W, 0);
      gr.addColorStop(0, pontaCor);
      gr.addColorStop(0.5, centroCor);
      gr.addColorStop(1, pontaCor);
      return gr;
    };

    // Filete de luz: gradiente horizontal estreito cujo pico viaja pela corda
    const gradBrilho = (pos, pico) => {
      const cx = (-0.3 + pos * 1.6) * W;
      const meia = W * 0.26;
      const gr = cg.createLinearGradient(cx - meia, 0, cx + meia, 0);
      gr.addColorStop(0, COR.brilho(0.18));
      gr.addColorStop(0.5, COR.brilho(pico));
      gr.addColorStop(1, COR.brilho(0.18));
      return gr;
    };

    // Cursor: a corda principal se curva um pouco na direção dele (só mouse)
    const cursor = { x: 0.5, y: 0.38, forca: 0, alvo: 0 };
    const onPointer = (e) => {
      if (e.pointerType !== 'mouse') return;
      cursor.x = e.clientX / window.innerWidth;
      cursor.y = e.clientY / window.innerHeight;
      cursor.alvo = 1;
    };
    const onLeave = () => {
      cursor.alvo = 0;
    };
    // No celular: a corda se inclina para o dedo enquanto ele rola a página
    const onTouch = (e) => {
      const t = e.touches[0];
      if (!t) return;
      cursor.x = t.clientX / window.innerWidth;
      cursor.y = t.clientY / window.innerHeight;
      cursor.alvo = 0.8;
    };
    const curvaCursor = (x) => {
      if (cursor.forca < 0.002) return 0;
      const cx = cursor.x * W;
      const d = (x - cx) / (W * 0.16);
      const puxa = (cursor.y * H - H * 0.38) * 0.32;
      return puxa * cursor.forca * Math.exp(-d * d);
    };
    const semCurva = () => 0;

    const desenharCorda = (flow) => {
      cg.filter = 'none';
      cg.clearRect(0, 0, W, H);
      if (blurCanvas) cg.filter = blurCanvas;
      cg.lineCap = 'round';
      cg.lineJoin = 'round';

      // Corda secundária, mais funda e mais lenta
      const t2 = flow * 0.62;
      tracar(H * 0.66, H * 0.055, (Math.PI * 2 * 0.9) / W, 2.1, t2, -0.035, semCurva);
      cg.strokeStyle = gradHorizontal(COR.haloFundoPonta, COR.haloFundo);
      cg.lineWidth = H * 0.095;
      cg.stroke();
      cg.strokeStyle = gradBrilho((flow * 0.13 * 0.8 + 0.5) % 1, 0.72);
      cg.lineWidth = H * 0.026;
      cg.stroke();

      // Corda principal: halo largo + corpo acetinado + filamento luminoso, no mesmo traçado
      tracar(H * 0.38, H * 0.075, (Math.PI * 2 * 1.1) / W, 0, flow, 0.05, curvaCursor);
      cg.strokeStyle = gradHorizontal(COR.haloPonta, COR.haloCentro);
      cg.lineWidth = H * 0.135;
      cg.stroke();
      cg.strokeStyle = COR.corpo;
      cg.lineWidth = H * 0.068;
      cg.stroke();
      cg.strokeStyle = gradBrilho((flow * 0.13) % 1, 0.92);
      cg.lineWidth = H * 0.032;
      cg.stroke();
    };

    const desenharGrade = (flow) => {
      gg.setTransform(dprGrade, 0, 0, dprGrade, 0, 0);
      gg.clearRect(0, 0, GW, GH);
      const colunas = celular ? 4 : 7;
      const passo = GW / colunas;
      gg.lineWidth = 1 / dprGrade;
      gg.strokeStyle = COR.linhaGrade;
      gg.beginPath();
      for (let i = 1; i < colunas; i++) {
        const x = Math.round(i * passo * dprGrade) / dprGrade + 0.5 / dprGrade;
        gg.moveTo(x, 0);
        gg.lineTo(x, GH);
      }
      gg.stroke();

      // Cotas (+) nos cruzamentos, subindo no ritmo do fluxo
      const sobe = (flow * 14) % passo;
      const braco = celular ? 4 : 5;
      gg.strokeStyle = COR.cruz;
      gg.beginPath();
      for (let i = 1; i < colunas; i++) {
        const x = Math.round(i * passo * dprGrade) / dprGrade + 0.5 / dprGrade;
        for (let y = passo * 0.5 - sobe; y < GH + passo; y += passo) {
          gg.moveTo(x - braco, y);
          gg.lineTo(x + braco, y);
          gg.moveTo(x, y - braco);
          gg.lineTo(x, y + braco);
        }
      }
      gg.stroke();
    };

    // Fluxo sempre crescente; o scroll dá um empurrão que decai suave (até ~4,6x)
    const velocidadeBase = calmo ? 0.32 : 1;
    let flow = 0;
    let boost = 0;
    let ultimoScroll = window.scrollY;
    let ultimoT = 0;
    let raf = 0;
    let rodando = false;
    let acumulado = 1;

    const quadro = (agora) => {
      raf = requestAnimationFrame(quadro);
      const dt = ultimoT ? Math.min(0.05, (agora - ultimoT) / 1000) : 1 / 60;
      ultimoT = agora;

      const sy = window.scrollY;
      const velScroll = Math.abs(sy - ultimoScroll) / Math.max(dt, 0.001);
      ultimoScroll = sy;
      const alvoBoost = Math.min(3.6, velScroll / 520);
      // Sobe rápido quando rola, desce devagar quando para
      const k = alvoBoost > boost ? 1 - Math.exp(-dt * 7) : 1 - Math.exp(-dt * 1.4);
      boost += (alvoBoost - boost) * k;

      cursor.forca += (cursor.alvo - cursor.forca) * (1 - Math.exp(-dt * 3));
      flow += dt * 0.55 * velocidadeBase * (1 + boost * (calmo ? 0.4 : 1));

      // Corda e grade a ~30 quadros por segundo (desfocadas e lentas: a diferença não aparece);
      // a textura anda a cada quadro porque é só um transform
      acumulado += dt;
      if (acumulado >= 1 / 31) {
        acumulado = 0;
        desenharCorda(flow);
        desenharGrade(flow);
      }
      const gx = (flow * 9) % TILE;
      const gy = (flow * 5) % TILE;
      textura.style.transform = `translate3d(${-gx}px, ${-gy}px, 0)`;
    };

    const iniciar = () => {
      if (rodando || document.hidden) return;
      rodando = true;
      ultimoT = 0;
      ultimoScroll = window.scrollY;
      raf = requestAnimationFrame(quadro);
    };
    const parar = () => {
      rodando = false;
      cancelAnimationFrame(raf);
    };
    const onVisibilidade = () => (document.hidden ? parar() : iniciar());
    const onResize = () => {
      const antes = W;
      medir();
      if (W !== antes && !rodando) {
        desenharCorda(flow);
        desenharGrade(flow);
      }
    };

    medir();
    desenharCorda(0);
    desenharGrade(0);

    // Começa depois do primeiro quadro pintado: não disputa com o texto da abertura (LCP)
    const ocioso = window.requestIdleCallback || ((fn) => window.setTimeout(fn, 200));
    const cancelarOcioso = window.cancelIdleCallback || window.clearTimeout;
    const idOcioso = ocioso(iniciar, { timeout: 900 });

    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('touchstart', onTouch, { passive: true });
    window.addEventListener('touchmove', onTouch, { passive: true });
    window.addEventListener('touchend', onLeave, { passive: true });
    document.addEventListener('visibilitychange', onVisibilidade);

    return () => {
      cancelarOcioso(idOcioso);
      parar();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('touchstart', onTouch);
      window.removeEventListener('touchmove', onTouch);
      window.removeEventListener('touchend', onLeave);
      document.removeEventListener('visibilitychange', onVisibilidade);
    };
  }, []);

  return (
    <div className="live-bg" aria-hidden="true">
      <canvas ref={cordaRef} className="live-bg-corda" />
      <div ref={texturaRef} className="live-bg-textura" />
      <canvas ref={gradeRef} className="live-bg-grade" />
    </div>
  );
}
