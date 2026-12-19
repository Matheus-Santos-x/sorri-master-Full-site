import React, { Fragment, useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RotateCcw,
  Rotate3d,
  Upload,
  X,
} from 'lucide-react';
import { CHAPTERS, CLINIC, MODEL_SLOTS, MOBILE_BREAKPOINT } from './data/chapters.js';
import { LiveBackground } from './components/LiveBackground.jsx';
import { SubjectSelect } from './components/SubjectSelect.jsx';

gsap.registerPlugin(ScrollTrigger);

/**
 * O painel ".GLB" é uma ferramenta para testar modelos do Tripo.
 * Visitantes não veem; ele aparece no `npm run dev` ou abrindo o site com ?modelos no fim do endereço.
 * (Lido depois que a página abre, para o HTML pré-renderizado ser igual ao primeiro desenho do React.)
 */
const isModelToolsUrl = () => new URLSearchParams(window.location.search).has('modelos');

const TREATMENTS = [
  'Implantes Dentários',
  'Lentes de Contato Dental & Estética',
  'Próteses & Reabilitação Oral',
  'Ortodontia',
  'Canal (Endodontia)',
  'Avaliação Geral / Prevenção',
];

function buildWhatsappUrl(message) {
  return `https://wa.me/${CLINIC.whatsappDigits}?text=${encodeURIComponent(message)}`;
}

const DEFAULT_WHATSAPP_MESSAGE = 'Olá! Vi o site da Sorri Master e gostaria de agendar uma avaliação.';

/** Primeiro capítulo sem modelo 3D (Quem somos). */
// Primeira seção sem 3D depois das seções com 3D (a abertura também não tem modelo, mas vem antes)
const FIRST_MODEL_INDEX = Math.max(0, CHAPTERS.findIndex((ch) => ch.modelKey));
const FIRST_NO_MODEL_INDEX = Math.max(
  0,
  CHAPTERS.findIndex((ch, i) => i > FIRST_MODEL_INDEX && !ch.modelKey)
);

function initials(name) {
  return name
    .replace(/^(Dr|Dra)\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

/**
 * Converte a posição do scroll em um valor contínuo de 0 até (capítulos - 1),
 * usando a posição real de cada seção. Assim, seções de alturas diferentes
 * (como as Dúvidas, que crescem quando abertas) continuam sincronizadas com o 3D.
 */
/** Quanto (fração da altura da tela) o 3D atrasa em relação à página antes de trocar de modelo. */
const STAGE_DELAY_VH = 0.18;

// Cada âncora é { s, e }: entre s e e o 3D fica parado no capítulo (seção presa); entre o e de um
// e o s do seguinte ele viaja. Seção comum: s = e.
function stageValueAt(anchors, reference) {
  const last = anchors.length - 1;
  if (!anchors.length || reference <= anchors[0].e) return 0;
  for (let i = 0; i < last; i++) {
    if (reference < anchors[i + 1].s) {
      if (reference <= anchors[i].e) return i;
      const span = anchors[i + 1].s - anchors[i].e || 1;
      return i + (reference - anchors[i].e) / span;
    }
    if (reference <= anchors[i + 1].e) return i + 1;
  }
  return last;
}

/**
 * Ponto de cada seção em que o 3D já mostra o modelo dela.
 * Computador: o centro da seção. Celular: o topo da seção, porque ali fica o espaço
 * livre onde o modelo aparece antes do cartão de texto subir.
 */
function sectionAnchor(el) {
  const rect = el.getBoundingClientRect();
  const top = rect.top + window.scrollY;
  const vh = window.innerHeight;
  // Seção presa: o 3D chega quando ela encosta no topo e fica no capítulo até ela soltar
  // (referência = scroll + vh/2 - atraso, a mesma de syncStage)
  if (el.classList.contains('chapter--pinned')) {
    const ref = vh / 2 - vh * STAGE_DELAY_VH;
    return { s: top + ref, e: top + rect.height - vh + ref };
  }
  const a = window.innerWidth < MOBILE_BREAKPOINT ? top + vh * 0.2 : top + Math.min(rect.height, vh) / 2;
  return { s: a, e: a };
}

/** Progresso 0..1 de uma seção presa (0 quando encosta no topo, 1 quando solta). */
function pinnedProgress(el, scrollY) {
  if (!el) return 0;
  const top = el.getBoundingClientRect().top + scrollY;
  const run = el.offsetHeight - window.innerHeight;
  return run > 0 ? Math.min(1, Math.max(0, (scrollY - top) / run)) : 0;
}

export default function App() {
  const canvasRef = useRef(null);
  const mainRef = useRef(null);
  const sceneRef = useRef(null);
  const lenisRef = useRef(null);
  const progressBarRef = useRef(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [inspectMode, setInspectMode] = useState(false);
  const [glbDrawerOpen, setGlbDrawerOpen] = useState(false);
  const [glbError, setGlbError] = useState('');
  const [slotStatus, setSlotStatus] = useState(() =>
    Object.fromEntries(MODEL_SLOTS.map((s) => [s.key, { mode: 'procedural', label: s.label }]))
  );

  const [showModelTools, setShowModelTools] = useState(import.meta.env.DEV);
  useEffect(() => {
    if (isModelToolsUrl()) setShowModelTools(true);
  }, []);

  const [patientName, setPatientName] = useState('');
  const [treatment, setTreatment] = useState(TREATMENTS[0]);

  // Cor de fundo e brilho ambiente acompanham o capítulo atual
  useEffect(() => {
    const ch = CHAPTERS[activeIndex] || CHAPTERS[0];
    document.body.style.backgroundColor = ch.themeBg;
    document.documentElement.style.setProperty('--glow', ch.themeGlow);
  }, [activeIndex]);

  // Cena 3D + Lenis + ScrollTrigger
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // O 3D (three.js) vem num arquivo separado, baixado em paralelo: o texto da página
    // aparece e responde sem esperar por ele. Até a cena chegar, o scroll guarda o estado.
    let stage = null;
    let disposed = false;
    const pending = { progress: 0, layers: 0, fades: {} };
    import('./scene/DentalStageScene.js').then(({ DentalStageScene }) => {
      if (disposed) return;
      stage = new DentalStageScene(canvas, {
        onSlotsUpdate: (status) => setSlotStatus(status),
      });
      stage.setExitFades(pending.fades);
      stage.setProgress(pending.progress, { immediate: true });
      stage.setLayerProgress(pending.layers, { immediate: true });
      sceneRef.current = stage;
      // Para conferir a cena pelo console do navegador quando o site é aberto com ?modelos
      if (isModelToolsUrl()) window.__stage = stage;
    });

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lenis = null;
    let tickerFn = null;

    if (!reduceMotion) {
      lenis = new Lenis({
        lerp: 0.085,
        smoothWheel: true,
        wheelMultiplier: 0.92,
      });
      lenisRef.current = lenis;

      lenis.on('scroll', ScrollTrigger.update);
      tickerFn = (time) => lenis.raf(time * 1000);
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);
    }

    const sections = CHAPTERS.map((ch) => document.getElementById(ch.id));
    const pinnedEl = document.querySelector('.chapter--pinned');
    const layerSteps = pinnedEl ? pinnedEl.querySelectorAll('.callout-card').length : 0;
    let anchors = [];
    let lastLayer = -1;

    const syncStage = (scrollY, immediate = false) => {
      const vh = window.innerHeight;
      // O 3D troca de modelo um pouco mais abaixo na rolagem (STAGE_DELAY_VH da altura da tela)
      const value = stageValueAt(anchors, scrollY + vh / 2 - vh * STAGE_DELAY_VH);
      pending.progress = value / (CHAPTERS.length - 1);
      stage?.setProgress(pending.progress, { immediate });
      // Implantes (seção presa): a rolagem destrava uma camada por vez, no texto e no 3D
      if (pinnedEl) {
        const lp = pinnedProgress(pinnedEl, scrollY);
        pending.layers = lp;
        stage?.setLayerProgress(lp, { immediate });
        pinnedEl.style.setProperty('--pin', lp.toFixed(3));
        // mesmas faixas do 3D: a camada 1 acende quando a coroa já subiu um pouco, etc.
        const layer = lp < 0.12 ? 0 : lp < 0.42 ? 1 : lp < 0.7 ? 2 : layerSteps;
        if (layer !== lastLayer) {
          lastLayer = layer;
          pinnedEl.dataset.camada = String(layer);
        }
      }
      // Brilho do fundo: bem fraco enquanto o 3D aparece, ganha força a partir do capítulo 5
      const aurora = 0.14 + 0.86 * Math.min(1, Math.max(0, (value - (FIRST_NO_MODEL_INDEX - 1.4)) / 1.2));
      document.documentElement.style.setProperty('--aurora', aurora.toFixed(3));
      const idx = Math.round(stageValueAt(anchors, scrollY + vh / 2));
      setActiveIndex((prev) => (prev !== idx ? idx : prev));
    };

    let firstMeasure = true;
    const measure = () => {
      const vh = window.innerHeight;
      anchors = sections.map((el) => (el ? sectionAnchor(el) : { s: 0, e: 0 }));
      // No topo da página o 3D já está exatamente na abertura. Sem isso, no celular o
      // modelo dava um pulo no primeiro movimento do scroll.
      if (anchors.length) anchors[0] = { s: anchors[0].s, e: Math.max(anchors[0].e, vh / 2) };

      // Celular: o modelo continua na tela até o fim do capítulo e some (esmaecendo)
      // enquanto a seção seguinte, sem 3D, sobe do pé da tela até um pouco acima do meio.
      const fades = {};
      if (window.innerWidth < MOBILE_BREAKPOINT) {
        for (let i = 0; i < CHAPTERS.length - 1; i++) {
          const next = sections[i + 1];
          if (!CHAPTERS[i].modelKey || CHAPTERS[i + 1].modelKey || !next) continue;
          const span = anchors[i + 1].s - anchors[i].e || 1;
          const ref = vh / 2 - vh * STAGE_DELAY_VH; // referência = scroll + isto
          let start;
          let end;
          // Próteses: a dentadura some enquanto o card "Girar a prótese em 360°" sobe até ela
          // (começa com o card a 62% da tela e termina quando a linha de baixo dele passa de 30%)
          const inspect = sections[i]?.querySelector('.inspect-card');
          if (inspect) {
            const r = inspect.getBoundingClientRect();
            start = (r.top + window.scrollY - 0.62 * vh + ref - anchors[i].e) / span;
            end = (r.bottom + window.scrollY - 0.3 * vh + ref - anchors[i].e) / span;
          } else {
            const nextTop = next.getBoundingClientRect().top + window.scrollY;
            // topo da seção seguinte a 80% e a 35% da altura da tela
            start = (nextTop - 0.3 * vh - anchors[i].e) / span;
            end = (nextTop + 0.15 * vh - anchors[i].e) / span;
          }
          fades[i] = [Math.max(0, start), Math.min(1, Math.max(end, start + 0.05))];
        }
      }
      pending.fades = fades;
      stage?.setExitFades(fades);
      syncStage(window.scrollY, firstMeasure);
      firstMeasure = false;
    };
    measure();
    ScrollTrigger.addEventListener('refresh', measure);

    let introFrame = 0;
    let introSafety = 0;
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: document.documentElement,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => {
          syncStage(self.scroll());
          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${self.progress})`;
          }
        },
      });

      // As entradas rodam sempre: muitos Android ligam "reduzir animações" na economia de bateria
      {
        // Abertura: o título sobe palavra por palavra e o resto aparece saindo do desfoque.
        // Começa depois do 1º quadro do 3D: preparar a cena trava o navegador por um instante e,
        // com lagSmoothing(0) (necessário para o Lenis), a animação pularia direto para o fim.
        // Durante a entrada o relógio do GSAP absorve travadas; depois volta ao normal.
        // O HTML pré-renderizado chega com o título escondido pela classe js-anim (index.html).
        // Ela sai ANTES do .from(): o GSAP lê o estado final do CSS, e com a classe ainda ali
        // o título "terminaria" escondido. Tudo no mesmo instante, sem desenhar a tela no meio.
        document.documentElement.classList.remove('js-anim');
        window.__appReady = true;
        const intro = gsap.timeline({
          paused: true,
          onComplete: () => gsap.ticker.lagSmoothing(0),
        });
        // Abertura: o nome sai do desfoque letra por letra e um círculo se abre mostrando o site
        const html = document.documentElement;
        const curtain = html.classList.contains('intro-on') ? document.querySelector('.intro-curtain') : null;
        let heroAt = 0;
        if (curtain) {
          try {
            sessionStorage.setItem('sm-abertura', '1');
          } catch {
            // navegação privada sem sessionStorage: a abertura só repete
          }
          const endCurtain = () => html.classList.remove('intro-on');
          intro
            .fromTo(
              '.intro-letter',
              { opacity: 0, yPercent: 30, filter: 'blur(16px)' },
              { opacity: 1, yPercent: 0, filter: 'blur(0px)', duration: 0.9, ease: 'power3.out', stagger: 0.045 },
              0
            )
            .fromTo('.intro-sub', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out' }, 0.55)
            .to('.intro-name, .intro-sub', { scale: 1.12, opacity: 0, filter: 'blur(10px)', duration: 0.8, ease: 'power2.in' }, 1.45)
            .fromTo(curtain, { '--hole': '0vmax' }, { '--hole': '130vmax', duration: 1.1, ease: 'power3.inOut', onComplete: endCurtain }, 1.5);
          heroAt = 1.95;
          // Rolou ou tocou durante a abertura: acelera até o fim em vez de prender a pessoa
          const hurry = () => intro.timeScale(3.5);
          window.addEventListener('wheel', hurry, { once: true, passive: true });
          window.addEventListener('touchstart', hurry, { once: true, passive: true });
        }
        intro
          .from('.hero-title .word > span', { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.06 }, heroAt)
          .from(
            '.hero-reveal',
            { y: 18, opacity: 0, filter: 'blur(8px)', duration: 0.9, ease: 'power3.out', stagger: 0.08, clearProps: 'filter' },
            heroAt + 0.35
          );
        gsap.ticker.lagSmoothing(250, 33);
        introSafety = setTimeout(() => gsap.ticker.lagSmoothing(0), 3000);   // limite, mesmo em aparelho lento
        introFrame = requestAnimationFrame(() => {
          introFrame = requestAnimationFrame(() => intro.play());
        });

        // Capítulos: cada bloco entra subindo e saindo do desfoque
        gsap.utils.toArray('.chapter-animate').forEach((el) => {
          gsap.fromTo(
            el,
            { y: 34, opacity: 0, filter: 'blur(10px)' },
            {
              y: 0,
              opacity: 1,
              filter: 'blur(0px)',
              duration: 0.95,
              ease: 'power3.out',
              clearProps: 'filter',
              scrollTrigger: {
                trigger: el,
                start: 'top 88%',
                toggleActions: 'play none none reverse',
              },
            }
          );
        });

        // Cards das especialidades e das lentes: chegam pelos lados, saindo do desfoque,
        // presos à rolagem (scrub): rolando para cima eles voltam
        gsap.utils.toArray('.specialty-card, .chapter:not(.chapter--pinned) .callout-card').forEach((el) => {
          const pos = Array.prototype.indexOf.call(el.parentElement.children, el);
          const side = pos % 2 === 0 ? -1 : 1;
          gsap.fromTo(
            el,
            { x: side * 64, opacity: 0, filter: 'blur(10px)' },
            {
              x: 0,
              opacity: 1,
              filter: 'blur(0px)',
              ease: 'none',
              scrollTrigger: { trigger: el, start: 'top 98%', end: 'top 70%', scrub: 0.6 },
            }
          );
        });

        // Itens das seções sem 3D (valores, passos, perguntas...) entram em sequência
        gsap.utils.toArray('.reveal-group').forEach((group) => {
          const items = group.querySelectorAll('.reveal-item');
          if (!items.length) return;
          gsap.from(items, {
            y: 22,
            opacity: 0,
            filter: 'blur(8px)',
            duration: 0.8,
            ease: 'power3.out',
            stagger: 0.08,
            clearProps: 'filter',
            scrollTrigger: { trigger: group, start: 'top 82%', once: true },
          });
        });
      }
    });

    // Quando a altura da página muda (fontes carregando, pergunta aberta...), recalcula o scroll
    let refreshTimer = 0;
    const resizeObserver = new ResizeObserver(() => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => ScrollTrigger.refresh(), 120);
    });
    if (mainRef.current) resizeObserver.observe(mainRef.current);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setInspectMode(false);
        setGlbDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      resizeObserver.disconnect();
      clearTimeout(refreshTimer);
      ScrollTrigger.removeEventListener('refresh', measure);
      cancelAnimationFrame(introFrame);
      clearTimeout(introSafety);
      ctx.revert();
      if (tickerFn) gsap.ticker.remove(tickerFn);
      if (lenis) lenis.destroy();
      lenisRef.current = null;
      disposed = true;
      stage?.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Brilho que segue o dedo/mouse nos cards (.glow): mais forte e mais claro onde passa
  useEffect(() => {
    let active = null;
    const onMove = (e) => {
      const card = e.target.closest?.('.glow');
      if (active && active !== card) active.style.setProperty('--o', 0);
      active = card;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
      card.style.setProperty('--o', 1);
    };
    const onLeave = () => {
      active?.style.setProperty('--o', 0);
      active = null;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onLeave, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onLeave);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  // Modo 360°: libera o giro do modelo e trava o scroll da página
  useEffect(() => {
    sceneRef.current?.setInspectMode(inspectMode);
    if (inspectMode) {
      lenisRef.current?.stop();
      document.documentElement.classList.add('is-inspecting');
    } else {
      lenisRef.current?.start();
      document.documentElement.classList.remove('is-inspecting');
    }
  }, [inspectMode]);

  const scrollToChapter = (id) => {
    setInspectMode(false);
    const el = document.getElementById(id);
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { duration: 1.2 });
    } else {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleGLBUpload = async (slotKey, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !sceneRef.current) return;
    setGlbError('');
    try {
      await sceneRef.current.loadGLBFile(slotKey, file);
    } catch (err) {
      console.error('Erro ao carregar GLB:', err);
      setGlbError(`Não foi possível abrir ${file.name}. Confira se é um arquivo .glb válido.`);
    }
  };

  const handleBookingSubmit = (e) => {
    e.preventDefault();
    const name = patientName.trim();
    const message = name
      ? `Olá! Me chamo ${name} e gostaria de agendar uma avaliação para ${treatment} na Sorri Master.`
      : `Olá! Gostaria de agendar uma avaliação para ${treatment} na Sorri Master.`;
    window.open(buildWhatsappUrl(message), '_blank', 'noopener,noreferrer');
  };

  const activeChapter = CHAPTERS[activeIndex] || CHAPTERS[0];
  // A abertura e o agendamento já têm o próprio botão de WhatsApp
  const hideFloatingCta = activeChapter.layout === 'hero' || activeChapter.layout === 'closing' || inspectMode;
  const navChapters = CHAPTERS.filter((ch) => ch.nav !== false);
  const chapterHasModel = Boolean(activeChapter.modelKey);

  return (
    <>
      <div className="intro-curtain" aria-hidden="true">
        <span className="intro-name">
          {'Sorri Master'.split('').map((ch, i) => (
            <span key={i} className="intro-letter">
              {ch === ' ' ? '\u00a0' : ch}
            </span>
          ))}
        </span>
        <span className="intro-sub">Odontologia avançada · Lençóis Paulista</span>
      </div>
      <div className="ambient-wash" aria-hidden="true" />
      <LiveBackground />
      <div className="aurora" aria-hidden="true">
        <span className="aurora-blob aurora-blob--champagne" />
        <span className="aurora-blob aurora-blob--blue" />
        <span className="aurora-blob aurora-blob--blush" />
      </div>
      <div className="scroll-progress" ref={progressBarRef} aria-hidden="true" />

      <canvas
        ref={canvasRef}
        className={`webgl-canvas ${inspectMode ? 'is-inspecting' : ''}`}
        aria-label="Visualização 3D interativa dos procedimentos da Sorri Master"
      />

      <header className="site-header">
        <div className="header-inner">
          <a
            href="#abertura"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              scrollToChapter('abertura');
            }}
          >
            <span className="brand-mark">SM</span>
            <span className="brand-text">
              <span className="brand-name">{CLINIC.name}</span>
              <span className="brand-sub">{CLINIC.subtitle}</span>
            </span>
          </a>

          <nav className="nav-links" aria-label="Seções do site">
            {navChapters.map((ch) => (
              <button
                key={ch.id}
                type="button"
                className={`nav-link ${
                  activeChapter.id === ch.id || (ch.navGroup && activeChapter.navGroup === ch.navGroup)
                    ? 'is-active'
                    : ''
                }`}
                onClick={() => scrollToChapter(ch.id)}
              >
                {ch.menuLabel || ch.navLabel}
              </button>
            ))}
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className={`btn btn-ghost btn-360 ${inspectMode ? 'is-active' : ''} ${
                chapterHasModel || inspectMode ? '' : 'is-hidden'
              }`}
              tabIndex={chapterHasModel || inspectMode ? 0 : -1}
              onClick={() => setInspectMode((v) => !v)}
              aria-pressed={inspectMode}
              aria-label="Girar o modelo 3D em 360°"
            >
              <Rotate3d size={15} />
              <span className="btn-360-label">360°</span>
            </button>

            {showModelTools && (
              <button
                type="button"
                className={`btn btn-ghost ${glbDrawerOpen ? 'is-active' : ''}`}
                onClick={() => setGlbDrawerOpen((v) => !v)}
                title="Testar modelos .glb do Tripo"
              >
                <Box size={15} />
                <span>.GLB</span>
              </button>
            )}

            <a
              className="btn btn-primary btn-header-cta"
              href={buildWhatsappUrl(DEFAULT_WHATSAPP_MESSAGE)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>Agendar</span>
              <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </header>

      {showModelTools && glbDrawerOpen && (
        <aside className="glb-drawer" aria-label="Testar modelos 3D">
          <div className="glb-drawer-head">
            <h4>Modelos 3D (.glb do Tripo)</h4>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setGlbDrawerOpen(false)}
              aria-label="Fechar painel de modelos"
            >
              <X size={14} />
            </button>
          </div>
          <p className="glb-drawer-sub">
            Abra um <code>.glb</code> para testar na hora. Para publicar, salve o arquivo em{' '}
            <code>public/models/</code>.
          </p>

          {MODEL_SLOTS.map((slot) => {
            const st = slotStatus[slot.key];
            return (
              <div key={slot.key} className="glb-slot-row">
                <div className="glb-slot-info">
                  <span className="glb-slot-name">{slot.label}</span>
                  <span className="glb-slot-status">
                    {st?.mode === 'glb' ? `GLB: ${st.label}` : `Modelo padrão (${slot.file})`}
                  </span>
                </div>
                <div className="glb-slot-actions">
                  <label className="glb-upload-label">
                    <Upload size={12} />
                    <span>Abrir</span>
                    <input type="file" accept=".glb" onChange={(e) => handleGLBUpload(slot.key, e)} />
                  </label>
                  {st?.mode === 'glb' && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Voltar ${slot.label} para o modelo padrão`}
                      onClick={() => sceneRef.current?.resetSlotToProcedural(slot.key)}
                    >
                      <RotateCcw size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {glbError && (
            <p className="glb-drawer-error" role="alert">
              {glbError}
            </p>
          )}
        </aside>
      )}

      <aside className="chapter-rail" aria-label="Progresso das seções">
        {CHAPTERS.map((ch, idx) => (
          <button
            key={ch.id}
            type="button"
            className={`rail-dot ${activeIndex === idx ? 'is-active' : ''}`}
            onClick={() => scrollToChapter(ch.id)}
            aria-label={`Ir para ${ch.navLabel}`}
          >
            <span className="rail-dot-label">
              {ch.index} · {ch.navLabel}
            </span>
            <span className="rail-dot-pip" />
          </button>
        ))}
      </aside>

      {inspectMode && (
        <div className="inspect-banner" role="status">
          <span className="inspect-hint-desktop">Arraste para girar · role para aproximar</span>
          <span className="inspect-hint-touch">Arraste para girar · pinça para aproximar</span>
          <button type="button" className="btn btn-champagne btn-small" onClick={() => setInspectMode(false)}>
            Voltar
          </button>
        </div>
      )}

      {/* Botão fixo de WhatsApp no celular (some na abertura e no agendamento) */}
      <a
        className={`floating-whatsapp ${hideFloatingCta ? 'is-hidden' : ''}`}
        href={buildWhatsappUrl(DEFAULT_WHATSAPP_MESSAGE)}
        target="_blank"
        rel="noopener noreferrer"
        aria-hidden={hideFloatingCta}
        tabIndex={hideFloatingCta ? -1 : 0}
      >
        <MessageCircle size={19} />
        <span>Agendar avaliação</span>
      </a>

      <main ref={mainRef} className={`story-main ${inspectMode ? 'is-dimmed' : ''}`}>
        {CHAPTERS.map((ch, idx) => (
          <Fragment key={ch.id}>
          {/* Faixa com os tratamentos na passagem dos capítulos com 3D para as seções sem 3D */}
          {idx === FIRST_NO_MODEL_INDEX && <TreatmentsMarquee />}
          <section
            id={ch.id}
            className={`chapter chapter--${ch.layout} ${ch.modelKey || ch.layout === 'hero' ? '' : 'chapter--no-model'} ${
              ch.pinned ? 'chapter--pinned' : ''
            }`}
          >
            <div className="wrap">
              {ch.layout === 'about' ? (
                <AboutSection chapter={ch} />
              ) : ch.layout === 'team' ? (
                <TeamSection chapter={ch} />
              ) : ch.layout === 'steps' ? (
                <StepsSection chapter={ch} />
              ) : ch.layout === 'faq' ? (
                <FaqSection chapter={ch} />
              ) : ch.layout === 'closing' ? (
                <ClosingPanel
                  chapter={ch}
                  patientName={patientName}
                  setPatientName={setPatientName}
                  treatment={treatment}
                  setTreatment={setTreatment}
                  onSubmit={handleBookingSubmit}
                />
              ) : (
                <div
                  className={`chapter-grid ${
                    ch.align === 'right' ? 'align-right' : ch.align === 'center' ? 'align-center' : ''
                  }`}
                >
                  <div className={`chapter-card ${idx > 0 ? 'chapter-animate' : ''}`}>
                    {/* Sobretítulo e texto da abertura ficam parados desde o 1º quadro (são o maior conteúdo da tela
                        para o Google medir a velocidade); quem entra animado é o título, botões e números */}
                    <span className="eyebrow">{ch.eyebrow}</span>
                    {idx === 0 ? (
                      <h1 className="chapter-title hero-title" aria-label={ch.title}>
                        <SplitWords text={ch.title} />
                      </h1>
                    ) : (
                      <h2 className="chapter-title">{ch.title}</h2>
                    )}
                    <p className="chapter-body">
                      {ch.bodyMobile ? (
                        <>
                          <span className="text-desktop">{ch.body}</span>
                          <span className="text-mobile">{ch.bodyMobile}</span>
                        </>
                      ) : (
                        ch.body
                      )}
                    </p>

                    {ch.layout === 'hero' && (
                      <HeroExtras chapter={ch} onExplore={() => scrollToChapter('implantes')} />
                    )}
                    {ch.callouts && <Callouts items={ch.callouts} pinned={ch.pinned} />}
                    {ch.layout === 'specialties' && (
                      <Specialties items={ch.specialties} onInspect={() => setInspectMode(true)} />
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
          </Fragment>
        ))}
      </main>

      <footer className="site-footer">
        <div className="wrap footer-inner">
          <div className="footer-brand">
            <span className="brand-name">{CLINIC.name}</span>
            <span className="footer-sub">{CLINIC.subtitle}</span>
          </div>
          <address className="footer-address">
            {CLINIC.address}
            <br />
            {CLINIC.city} · CEP {CLINIC.cep}
            {CLINIC.hours ? (
              <>
                <br />
                {CLINIC.hours}
              </>
            ) : null}
          </address>
          <div className="footer-links">
            <a href={buildWhatsappUrl(DEFAULT_WHATSAPP_MESSAGE)} target="_blank" rel="noopener noreferrer">
              WhatsApp {CLINIC.phoneDisplay}
            </a>
            {CLINIC.instagramUrl ? (
              <a href={CLINIC.instagramUrl} target="_blank" rel="noopener noreferrer">
                Instagram {CLINIC.instagramHandle}
              </a>
            ) : null}
            <a href={CLINIC.mapsUrl} target="_blank" rel="noopener noreferrer">
              Como chegar
            </a>
          </div>
        </div>
      </footer>

      <div className={`gradual-blur ${hideFloatingCta ? 'is-hidden' : ''}`} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
    </>
  );
}

const MARQUEE_ITEMS = ['Implantes', 'Lentes de contato dental', 'Próteses', 'Ortodontia', 'Canal', 'Clareamento', 'Prevenção'];

function TreatmentsMarquee() {
  return (
    <div className="treatments-marquee" aria-hidden="true">
      <div className="treatments-marquee-track">
        {[0, 1].map((copy) => (
          <Fragment key={copy}>
            {MARQUEE_ITEMS.map((item) => (
              <Fragment key={`${copy}-${item}`}>
                <span>{item}</span>
                <i>✦</i>
              </Fragment>
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function SplitWords({ text }) {
  const words = text.split(' ');
  return words.map((w, i) => (
    <Fragment key={`${w}-${i}`}>
      <span className="word" aria-hidden="true">
        <span>{w}</span>
      </span>
      {i < words.length - 1 ? ' ' : ''}
    </Fragment>
  ));
}

function HeroExtras({ chapter, onExplore }) {
  return (
    <>
      <div className="cta-row hero-reveal">
        <a
          className="btn btn-primary"
          href={buildWhatsappUrl('Olá! Gostaria de agendar uma avaliação na Sorri Master.')}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={16} />
          <span>Agendar avaliação</span>
        </a>
        <button type="button" className="btn btn-secondary" onClick={onExplore}>
          <span>Explorar em 3D</span>
          <ArrowDown size={15} />
        </button>
      </div>

      <div className="metrics-row hero-reveal">
        {chapter.metrics.map((m) => (
          <div key={m.label} className="metric-item">
            <span className="metric-value">{m.value}</span>
            <span className="metric-label">{m.label}</span>
          </div>
        ))}
      </div>

      <span className="scroll-cue hero-reveal">
        <ArrowDown size={13} />
        Role para ver cada tratamento em 3D
      </span>
    </>
  );
}

function Callouts({ items, pinned }) {
  return (
    <>
      {/* Seção presa: contador das camadas que a rolagem já destravou */}
      {pinned && (
        <div className="layer-meter" aria-hidden="true">
          <span className="layer-meter-count">
            Camada <b className="layer-meter-num" /> de {items.length}
          </span>
          <span className="layer-meter-bar">
            <i />
          </span>
        </div>
      )}
      <div className="callout-list">
        {items.map((c) => (
          <article key={c.tag} className="callout-card glow">
            <span className="callout-tag">{c.tag}</span>
            <h3 className="callout-title">{c.title}</h3>
            <p className="callout-detail">{c.detail}</p>
          </article>
        ))}
      </div>
    </>
  );
}

function Specialties({ items, onInspect }) {
  return (
    <>
      <div className="specialties-grid">
        {items.map((sp) => (
          <article key={sp.name} className="specialty-card glow">
            <h3>{sp.name}</h3>
            <p>{sp.desc}</p>
          </article>
        ))}
      </div>

      <button type="button" className="inspect-card glow" onClick={onInspect}>
        <img
          className="inspect-card-thumb"
          src="/images/protese-360.webp"
          alt="Prótese dentária em 3D"
          width="160"
          height="160"
          loading="lazy"
          decoding="async"
        />
        <span className="inspect-card-text">
          <strong>
            <Rotate3d size={16} aria-hidden="true" />
            Girar a prótese em 360°
          </strong>
          <span>Arraste para ver todos os lados</span>
        </span>
      </button>
    </>
  );
}

function SectionHeading({ chapter }) {
  return (
    <>
      <span className="eyebrow">{chapter.eyebrow}</span>
      <h2 className="chapter-title">{chapter.title}</h2>
      <p className="chapter-body">{chapter.body}</p>
    </>
  );
}

function AboutSection({ chapter }) {
  const video = CLINIC.aboutVideo;
  return (
    <div className="info-panel about-panel chapter-animate">
      <div className="about-intro">
        <SectionHeading chapter={chapter} />
        <ul className="values-list reveal-group">
          {chapter.values.map((v) => (
            <li key={v.title} className="reveal-item">
              <h3>{v.title}</h3>
              <p>{v.desc}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="about-media reveal-group">
        {video && (
          <div className="about-video" style={{ aspectRatio: video.aspect || '16 / 9' }}>
            <video src={video.src} poster={video.poster} controls playsInline preload="none">
              Seu navegador não conseguiu abrir o vídeo.
            </video>
          </div>
        )}

        <div className="team reveal-item">
          <h3 className="team-title">Nossa equipe</h3>
          <p className="team-text">
            A Sorri Master tem uma equipe de dentistas. Chame no WhatsApp e veja quem pode cuidar do seu caso.
          </p>
          <a
            className="btn btn-secondary team-cta"
            href={buildWhatsappUrl('Olá! Gostaria de conhecer os dentistas da Sorri Master que podem me atender.')}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={16} />
            <span>Falar com a equipe no WhatsApp</span>
          </a>
          {false && (
          <ul className="team-list">
            {CLINIC.team.map((person) => (
              <li key={person.name} className="team-card">
                {person.photo ? (
                  <img className="team-photo" src={person.photo} alt={`Foto de ${person.name}`} loading="lazy" decoding="async" />
                ) : (
                  <span className="team-monogram" aria-hidden="true">
                    {initials(person.name)}
                  </span>
                )}
                <div className="team-info">
                  <strong>{person.name}</strong>
                  <span>{person.role}</span>
                  {person.cro && <span className="team-cro">{person.cro}</span>}
                </div>
              </li>
            ))}
          </ul>
          )}
        </div>

        <div className="location-card glow reveal-item">
          <MapPin size={18} aria-hidden="true" />
          <div>
            <h3>Onde estamos</h3>
            <p>
              {CLINIC.address}
              <br />
              {CLINIC.city} · CEP {CLINIC.cep}
            </p>
            <a href={CLINIC.mapsUrl} target="_blank" rel="noopener noreferrer">
              <span>Como chegar</span>
              <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Aba "Profissionais": carrossel que se arrasta para o lado. Quando nem todos cabem na tela,
 * o último card visível fica metade para dentro e metade para fora (convite para arrastar).
 * Celular: arrasta com o dedo (rolagem nativa com encaixe). Computador: setas, roda lateral e
 * arrastar com o mouse.
 */
function TeamSection({ chapter }) {
  const trackRef = useRef(null);
  const barRef = useRef(null);
  const [fits, setFits] = useState(true);
  const [edges, setEdges] = useState({ start: true, end: false });
  const team = CLINIC.team;

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = track.scrollWidth - track.clientWidth;
      const nextFits = max <= 2;
      setFits((prev) => (prev !== nextFits ? nextFits : prev));
      const p = max > 0 ? track.scrollLeft / max : 0;
      if (barRef.current) {
        const visible = track.clientWidth / Math.max(1, track.scrollWidth);
        barRef.current.style.transform = `translateX(${(p * (1 / visible - 1) * 100).toFixed(2)}%)`;
        barRef.current.style.width = `${(visible * 100).toFixed(2)}%`;
      }
      const start = track.scrollLeft <= 2;
      const end = track.scrollLeft >= max - 2;
      setEdges((prev) => (prev.start !== start || prev.end !== end ? { start, end } : prev));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    track.addEventListener('scroll', schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(track);

    // Computador: arrastar com o mouse (no celular o dedo já arrasta nativamente)
    const drag = { on: false, x: 0, left: 0, moved: false };
    const onDown = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag.on = true;
      drag.moved = false;
      drag.x = e.clientX;
      drag.left = track.scrollLeft;
      track.classList.add('is-dragging');
    };
    const onMove = (e) => {
      if (!drag.on) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 4) drag.moved = true;
      track.scrollLeft = drag.left - dx;
    };
    const onUp = () => {
      if (!drag.on) return;
      drag.on = false;
      track.classList.remove('is-dragging');
    };
    // Depois de arrastar, o soltar do mouse não pode "clicar" no botão do card
    const onClickCapture = (e) => {
      if (drag.moved) {
        e.preventDefault();
        e.stopPropagation();
        drag.moved = false;
      }
    };
    track.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    track.addEventListener('click', onClickCapture, true);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      track.removeEventListener('scroll', schedule);
      track.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      track.removeEventListener('click', onClickCapture, true);
    };
  }, []);

  const go = (dir) => {
    const track = trackRef.current;
    const card = track?.querySelector('.pro-card');
    if (!track || !card) return;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    track.scrollBy({ left: dir * (card.offsetWidth + gap), behavior: 'smooth' });
  };

  return (
    <div className="info-panel team-panel chapter-animate">
      <div className="team-panel-head">
        <div className="team-panel-intro">
          <SectionHeading chapter={chapter} />
        </div>
        {!fits && (
          <div className="team-arrows" aria-label="Navegar pelos profissionais">
            <button type="button" className="team-arrow" onClick={() => go(-1)} disabled={edges.start} aria-label="Profissionais anteriores">
              <ArrowLeft size={18} />
            </button>
            <button type="button" className="team-arrow" onClick={() => go(1)} disabled={edges.end} aria-label="Próximos profissionais">
              <ArrowRight size={18} />
            </button>
          </div>
        )}
      </div>

      <ul
        ref={trackRef}
        className={`team-track ${fits ? 'is-fit' : ''} ${team.length <= 3 ? 'is-few' : ''}`}
        aria-label={`${team.length} profissionais`}
      >
        {team.map((person) => (
          <li key={person.name} className="pro-card glow">
            <div className="pro-photo">
              {person.photo ? (
                <img src={person.photo} alt={`Foto de ${person.name}`} loading="lazy" decoding="async" draggable={false} />
              ) : (
                <span className="pro-monogram" aria-hidden="true">
                  {initials(person.name)}
                </span>
              )}
            </div>
            <div className="pro-info">
              <h3 className="pro-name">{person.name}</h3>
              {person.role && <p className="pro-role">{person.role}</p>}
              {person.cro && <p className="pro-cro">{person.cro}</p>}
            </div>
            <a
              className="pro-cta"
              href={buildWhatsappUrl(`Olá! Gostaria de agendar uma avaliação com ${person.name} na Sorri Master.`)}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
            >
              <MessageCircle size={15} />
              <span>Agendar pelo WhatsApp</span>
            </a>
          </li>
        ))}
      </ul>

      {!fits && (
        <div className="team-progress" aria-hidden="true">
          <span ref={barRef} className="team-progress-bar" />
        </div>
      )}
    </div>
  );
}

// COMO FUNCIONA: a seção prende e, rolando para baixo, os 4 passos andam para o lado.
// Ela prende só o tempo exato de passar os cards; no último, o scroll volta ao normal.
function StepsSection({ chapter }) {
  const rootRef = useRef(null);
  const viewportRef = useRef(null);
  const trackRef = useRef(null);
  const fillRef = useRef(null);
  const counterRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    const section = root?.closest('section');
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!root || !section || !viewport || !track) return undefined;

    const cards = Array.from(track.children);
    const n = cards.length;
    let overflow = 0;
    let absTop = 0;
    let lastActive = -1;
    let raf = 0;

    const update = () => {
      raf = 0;
      const top = absTop - window.scrollY;
      const p = overflow > 0 ? Math.max(0, Math.min(1, -top / overflow)) : 0;
      track.style.transform = `translate3d(${(-p * overflow).toFixed(1)}px, 0, 0)`;
      // Card em foco fica inteiro; os vizinhos ficam um pouco menores e mais claros
      const focus = p * (n - 1);
      cards.forEach((card, i) => card.style.setProperty('--d', Math.min(1, Math.abs(focus - i)).toFixed(3)));
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${(0.25 + p * 0.75).toFixed(3)})`;
      const active = Math.round(focus);
      if (active !== lastActive) {
        lastActive = active;
        if (counterRef.current) counterRef.current.textContent = String(active + 1).padStart(2, '0');
        cards.forEach((card, i) => card.classList.toggle('is-active', i === active));
      }
    };

    const measure = () => {
      // Celular: anda até o último card encostar na margem, como o primeiro.
      // Computador: até o último card encostar na borda direita.
      const first = cards[0];
      const last = cards[n - 1];
      overflow =
        window.innerWidth < MOBILE_BREAKPOINT && first && last
          ? Math.max(0, last.offsetLeft - first.offsetLeft)
          : Math.max(0, track.scrollWidth - viewport.clientWidth);
      // Altura = tela presa + exatamente a distância que os cards precisam andar
      section.style.height = overflow > 0 ? `${root.offsetHeight + overflow}px` : '';
      absTop = section.getBoundingClientRect().top + window.scrollY;
      update();
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    ScrollTrigger.addEventListener('refresh', measure);
    const ro = new ResizeObserver(measure);
    ro.observe(viewport);
    document.fonts?.ready?.then(measure);
    return () => {
      window.removeEventListener('scroll', onScroll);
      ScrollTrigger.removeEventListener('refresh', measure);
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={rootRef} className="process-sticky">
      <div className="process-head chapter-animate">
        <div className="process-head-copy">
          <SectionHeading chapter={chapter} />
        </div>
        <div className="process-meter" aria-hidden="true">
          <span className="process-counter">
            <span ref={counterRef}>01</span>
            <span className="process-counter-total"> / {String(chapter.steps.length).padStart(2, '0')}</span>
          </span>
          <span className="process-bar">
            <span ref={fillRef} className="process-bar-fill" />
          </span>
        </div>
      </div>

      <div ref={viewportRef} className="process-viewport">
        <ol ref={trackRef} className="process-track">
          {chapter.steps.map((step, i) => (
            <li key={step.title} className={`process-card glow${i === 0 ? ' is-active' : ''}`}>
              <div className="process-card-top">
                <span className="process-num">{String(i + 1).padStart(2, '0')}</span>
                <span className="process-line" aria-hidden="true" />
              </div>
              <h3>{step.title}</h3>
              <p>{step.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function FaqSection({ chapter }) {
  return (
    <div className="info-panel faq-panel chapter-animate">
      <div className="faq-intro">
        <SectionHeading chapter={chapter} />
      </div>
      <div className="faq-list reveal-group">
        {chapter.faq.map((item) => (
          <details key={item.q} className="faq-item glow reveal-item">
            <summary>
              <span>{item.q}</span>
              <Plus size={18} className="faq-icon" aria-hidden="true" />
            </summary>
            <p>{item.a}</p>
          </details>
        ))}
        <a
          className="btn btn-secondary faq-cta"
          href={buildWhatsappUrl('Olá! Tenho uma dúvida sobre os tratamentos da Sorri Master.')}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={16} />
          <span>Perguntar pelo WhatsApp</span>
        </a>
      </div>
    </div>
  );
}

function ClosingPanel({ chapter, patientName, setPatientName, treatment, setTreatment, onSubmit }) {
  return (
    <div className="closing-panel chapter-animate">
      <div>
        <span className="eyebrow">{chapter.eyebrow}</span>
        <h2 className="chapter-title">{chapter.title}</h2>
        <p className="chapter-body">{chapter.body}</p>

        <div className="clinic-meta">
          <div className="clinic-meta-row">
            <MapPin size={17} />
            <span>
              {CLINIC.address} · {CLINIC.city}
            </span>
          </div>
          <div className="clinic-meta-row">
            <Phone size={17} />
            <a href={`tel:+${CLINIC.whatsappDigits}`}>{CLINIC.phoneDisplay}</a>
          </div>
          <div className="clinic-meta-links">
            <a href={CLINIC.mapsUrl} target="_blank" rel="noopener noreferrer">
              <span>Ver no Google Maps</span>
              <ArrowUpRight size={14} />
            </a>
            {CLINIC.instagramUrl ? (
              <a href={CLINIC.instagramUrl} target="_blank" rel="noopener noreferrer">
                <span>Instagram {CLINIC.instagramHandle}</span>
                <ArrowUpRight size={14} />
              </a>
            ) : null}
          </div>
        </div>
      </div>

      <form className="booking-box glow" onSubmit={onSubmit}>
        <h3>Agendar pelo WhatsApp</h3>
        <div className="field">
          <label htmlFor="patient-name">Seu nome</label>
          <input
            id="patient-name"
            type="text"
            autoComplete="given-name"
            placeholder="Como prefere ser chamado(a)?"
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
          />
        </div>
        <div className="field">
          {/* Lista com a cara do site no lugar da lista nativa do navegador (igual no PC e no celular) */}
          <SubjectSelect
            id="treatment-select"
            label="Tratamento de interesse"
            options={TREATMENTS}
            value={treatment}
            onChange={setTreatment}
          />
        </div>
        <button type="submit" className="btn btn-champagne btn-block">
          <MessageCircle size={17} />
          <span>Agendar pelo WhatsApp</span>
        </button>
      </form>
    </div>
  );
}
