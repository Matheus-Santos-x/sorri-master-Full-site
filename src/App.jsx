import React, { Fragment, useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowDown,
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
import { DentalStageScene } from './scene/DentalStageScene.js';

gsap.registerPlugin(ScrollTrigger);

/**
 * O painel ".GLB" é uma ferramenta para testar modelos do Tripo.
 * Visitantes não veem; ele aparece no `npm run dev` ou abrindo o site com ?modelos no fim do endereço.
 */
const SHOW_MODEL_TOOLS =
  import.meta.env.DEV ||
  (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('modelos'));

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
const FIRST_NO_MODEL_INDEX = Math.max(0, CHAPTERS.findIndex((ch) => !ch.modelKey));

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
function stageValueAt(anchors, reference) {
  const last = anchors.length - 1;
  if (!anchors.length || reference <= anchors[0]) return 0;
  for (let i = 0; i < last; i++) {
    if (reference < anchors[i + 1]) {
      const span = anchors[i + 1] - anchors[i] || 1;
      return i + (reference - anchors[i]) / span;
    }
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
  if (window.innerWidth < MOBILE_BREAKPOINT) return top + vh * 0.2;
  return top + Math.min(rect.height, vh) / 2;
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

    const stage = new DentalStageScene(canvas, {
      onSlotsUpdate: (status) => setSlotStatus(status),
    });
    sceneRef.current = stage;
    // Para conferir a cena pelo console do navegador quando o site é aberto com ?modelos
    if (SHOW_MODEL_TOOLS) window.__stage = stage;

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
    let anchors = [];

    const syncStage = (scrollY, immediate = false) => {
      const value = stageValueAt(anchors, scrollY + window.innerHeight / 2);
      stage.setProgress(value / (CHAPTERS.length - 1), { immediate });
      // Brilho do fundo: bem fraco enquanto o 3D aparece, ganha força a partir do capítulo 5
      const aurora = 0.14 + 0.86 * Math.min(1, Math.max(0, (value - (FIRST_NO_MODEL_INDEX - 1.4)) / 1.2));
      const root = document.documentElement.style;
      root.setProperty('--aurora', aurora.toFixed(3));
      // Foco de luz no fundo: fica atrás do modelo e segue ele de um capítulo para o outro
      const i0 = Math.min(CHAPTERS.length - 1, Math.floor(value));
      const i1 = Math.min(CHAPTERS.length - 1, i0 + 1);
      const f = value - i0;
      const mobile = window.innerWidth < MOBILE_BREAKPOINT;
      const spotOf = (ch) => (mobile ? ch.stage.light.spotMobile : ch.stage.light.spot);
      const s0 = spotOf(CHAPTERS[i0]);
      const s1 = spotOf(CHAPTERS[i1]);
      root.setProperty('--spot-x', `${(s0[0] + (s1[0] - s0[0]) * f).toFixed(2)}%`);
      root.setProperty('--spot-y', `${(s0[1] + (s1[1] - s0[1]) * f).toFixed(2)}%`);
      root.setProperty('--stage', (1 - aurora).toFixed(3));
      const idx = Math.round(value);
      setActiveIndex((prev) => (prev !== idx ? idx : prev));
    };

    let firstMeasure = true;
    const measure = () => {
      const vh = window.innerHeight;
      anchors = sections.map((el) => (el ? sectionAnchor(el) : 0));
      // No topo da página o 3D já está exatamente na abertura. Sem isso, no celular o
      // modelo dava um pulo no primeiro movimento do scroll.
      if (anchors.length) anchors[0] = Math.max(anchors[0], vh / 2);

      // Celular: o modelo continua na tela até o fim do capítulo e some (esmaecendo)
      // enquanto a seção seguinte, sem 3D, sobe do pé da tela até um pouco acima do meio.
      const fades = {};
      if (window.innerWidth < MOBILE_BREAKPOINT) {
        for (let i = 0; i < CHAPTERS.length - 1; i++) {
          const next = sections[i + 1];
          if (!CHAPTERS[i].modelKey || CHAPTERS[i + 1].modelKey || !next) continue;
          const span = anchors[i + 1] - anchors[i] || 1;
          const nextTop = next.getBoundingClientRect().top + window.scrollY;
          // referência = scroll + vh/2; topo da seção seguinte a 80% e a 35% da altura da tela
          const start = (nextTop - 0.3 * vh - anchors[i]) / span;
          const end = (nextTop + 0.15 * vh - anchors[i]) / span;
          fades[i] = [Math.max(0, start), Math.min(1, Math.max(end, start + 0.05))];
        }
      }
      stage.setExitFades(fades);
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

      if (!reduceMotion) {
        // Abertura: o título sobe palavra por palavra e o resto aparece saindo do desfoque.
        // Começa depois do 1º quadro do 3D: preparar a cena trava o navegador por um instante e,
        // com lagSmoothing(0) (necessário para o Lenis), a animação pularia direto para o fim.
        // Durante a entrada o relógio do GSAP absorve travadas; depois volta ao normal.
        const intro = gsap.timeline({
          paused: true,
          onComplete: () => gsap.ticker.lagSmoothing(0),
        });
        intro
          .from('.hero-title .word > span', { yPercent: 115, rotate: 4, duration: 1.25, ease: 'expo.out', stagger: 0.06 }, 0)
          .from(
            '.hero-reveal',
            { y: 18, opacity: 0, filter: 'blur(8px)', duration: 0.9, ease: 'power3.out', stagger: 0.08, clearProps: 'filter' },
            0.35
          )
          .fromTo('.hero-card', { '--sheen': '-60%' }, { '--sheen': '170%', duration: 1.9, ease: 'power2.inOut' }, 0.5);
        gsap.ticker.lagSmoothing(250, 33);
        introSafety = setTimeout(() => gsap.ticker.lagSmoothing(0), 3000);   // limite, mesmo em aparelho lento
        introFrame = requestAnimationFrame(() => {
          introFrame = requestAnimationFrame(() => intro.play());
        });

        // Títulos: cada palavra sobe de dentro de uma máscara quando o título entra na tela
        gsap.utils.toArray('.split-title').forEach((title) => {
          gsap.from(title.querySelectorAll('.word > span'), {
            yPercent: 115,
            rotate: 4,
            duration: 1.15,
            ease: 'expo.out',
            stagger: 0.05,
            scrollTrigger: { trigger: title, start: 'top 88%', toggleActions: 'play none none reverse' },
          });
        });

        // Etiquetas: a linha dourada cresce e o texto aparece da esquerda para a direita
        gsap.utils.toArray('.chapter:not(.chapter--hero) .eyebrow').forEach((el) => {
          gsap.from(el, {
            clipPath: 'inset(0 100% 0 0)',
            duration: 1,
            ease: 'expo.out',
            clearProps: 'clipPath',
            scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none reverse' },
          });
        });

        // Texto que "acende" palavra por palavra conforme a rolagem
        gsap.utils.toArray('.paint').forEach((p) => {
          const words = p.querySelectorAll('.paint-word');
          if (!words.length) return;
          // Celular: o cartão para no pé da tela, então o texto acende sozinho (em ~1 s) quando aparece.
          // Computador: acende junto com a rolagem.
          const phone = window.innerWidth < MOBILE_BREAKPOINT;
          gsap.fromTo(
            words,
            { opacity: 0.2 },
            phone
              ? {
                  opacity: 1,
                  duration: 0.5,
                  ease: 'power1.out',
                  stagger: { amount: 1.1 },
                  scrollTrigger: { trigger: p, start: 'top 94%', toggleActions: 'play none none reverse' },
                }
              : {
                  opacity: 1,
                  ease: 'none',
                  stagger: 0.08,
                  scrollTrigger: { trigger: p, start: 'top 95%', end: 'top 62%', scrub: 0.6 },
                }
          );
        });

        // Vidro: um reflexo de luz passa pelo cartão quando ele aparece
        gsap.utils.toArray('.glass-sheen').forEach((el) => {
          gsap.fromTo(
            el,
            { '--sheen': '-60%' },
            {
              '--sheen': '170%',
              duration: 1.8,
              ease: 'power2.inOut',
              scrollTrigger: { trigger: el, start: 'top 82%', toggleActions: 'play none none none' },
            }
          );
        });

        // Capítulos: cada bloco entra subindo e saindo do desfoque
        gsap.utils.toArray('.chapter-animate').forEach((el) => {
          // (sem desfoque animado: em cartão de vidro ele pesa no celular)
          gsap.fromTo(
            el,
            { y: 48, opacity: 0, scale: 0.97 },
            {
              y: 0,
              opacity: 1,
              scale: 1,
              duration: 1.1,
              ease: 'expo.out',
              scrollTrigger: {
                trigger: el,
                start: 'top 88%',
                toggleActions: 'play none none reverse',
              },
            }
          );
        });

        // Itens das seções sem 3D (valores, passos, perguntas...) entram em sequência
        gsap.utils.toArray('.reveal-group').forEach((group) => {
          const items = group.querySelectorAll('.reveal-item');
          if (!items.length) return;
          gsap.from(items, {
            y: 26,
            opacity: 0,
            scale: 0.96,
            duration: 0.95,
            ease: 'expo.out',
            stagger: 0.08,
            scrollTrigger: { trigger: group, start: 'top 86%', once: true },
          });
        });

        // Como funciona: uma linha de luz desce ligando os passos conforme a rolagem
        gsap.utils.toArray('.steps-list').forEach((list) => {
          gsap.fromTo(
            list,
            { '--fill': 0 },
            {
              '--fill': 1,
              ease: 'none',
              scrollTrigger: { trigger: list, start: 'top 75%', end: 'bottom 55%', scrub: 0.6 },
            }
          );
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
      stage.dispose();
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
      <div className="ambient-wash" aria-hidden="true" />
      {/* Foco de luz de estúdio atrás do modelo 3D (posição em --spot-x / --spot-y) */}
      <div className="stage-light" aria-hidden="true" />
      <div className="aurora" aria-hidden="true">
        <span className="aurora-blob aurora-blob--champagne" />
        <span className="aurora-blob aurora-blob--blue" />
        <span className="aurora-blob aurora-blob--blush" />
      </div>
      <div className="grain" aria-hidden="true" />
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
                className={`nav-link ${activeChapter.id === ch.id ? 'is-active' : ''}`}
                onClick={() => scrollToChapter(ch.id)}
              >
                {ch.navLabel}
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

            {SHOW_MODEL_TOOLS && (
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

      {SHOW_MODEL_TOOLS && glbDrawerOpen && (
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
            className={`chapter chapter--${ch.layout} ${ch.modelKey ? '' : 'chapter--no-model'}`}
          >
            <div className="wrap">
              {ch.layout === 'about' ? (
                <AboutSection chapter={ch} />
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
                  <div className={`chapter-card glass ${idx > 0 ? 'chapter-animate glass-sheen' : 'hero-card'}`}>
                    <span className={`eyebrow ${idx === 0 ? 'hero-reveal' : ''}`}>{ch.eyebrow}</span>
                    {idx === 0 ? (
                      <h1 className="chapter-title hero-title" aria-label={ch.title}>
                        <SplitWords text={ch.title} />
                      </h1>
                    ) : (
                      <h2 className="chapter-title split-title" aria-label={ch.title}>
                        <SplitWords text={ch.title} />
                      </h2>
                    )}
                    <p className={`chapter-body ${idx === 0 ? 'hero-reveal' : 'paint'}`}>
                      {ch.bodyMobile ? (
                        <>
                          <span className="text-desktop">
                            <PaintWords text={ch.body} />
                          </span>
                          <span className="text-mobile">
                            <PaintWords text={ch.bodyMobile} />
                          </span>
                        </>
                      ) : (
                        <PaintWords text={ch.body} />
                      )}
                    </p>

                    {ch.layout === 'hero' && (
                      <HeroExtras chapter={ch} onExplore={() => scrollToChapter('implantes')} />
                    )}
                    {ch.callouts && <Callouts items={ch.callouts} />}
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
          </address>
          <div className="footer-links">
            <a href={buildWhatsappUrl(DEFAULT_WHATSAPP_MESSAGE)} target="_blank" rel="noopener noreferrer">
              WhatsApp {CLINIC.phoneDisplay}
            </a>
            <a href={CLINIC.instagramUrl} target="_blank" rel="noopener noreferrer">
              Instagram {CLINIC.instagramHandle}
            </a>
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

/** Separa um texto em palavras para "acender" uma por uma com o scroll (classe .paint no pai). */
function PaintWords({ text }) {
  const words = text.split(' ');
  return words.map((w, i) => (
    <Fragment key={`${w}-${i}`}>
      <span className="paint-word">{w}</span>
      {i < words.length - 1 ? ' ' : ''}
    </Fragment>
  ));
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

function Callouts({ items }) {
  return (
    <div className="callout-list reveal-group">
      {items.map((c) => (
        <article key={c.tag} className="callout-card glow reveal-item">
          <span className="callout-tag">{c.tag}</span>
          <h3 className="callout-title">{c.title}</h3>
          <p className="callout-detail">{c.detail}</p>
        </article>
      ))}
    </div>
  );
}

function Specialties({ items, onInspect }) {
  return (
    <>
      <div className="specialties-grid reveal-group">
        {items.map((sp) => (
          <article key={sp.name} className="specialty-card glow reveal-item">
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
      <h2 className="chapter-title split-title" aria-label={chapter.title}>
        <SplitWords text={chapter.title} />
      </h2>
      <p className="chapter-body paint">
        <PaintWords text={chapter.body} />
      </p>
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
            <li key={v.title} className="value-card glass glass-sheen reveal-item">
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

        <div className="team glass glass-sheen reveal-item">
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
          {CLINIC.team.length > 0 && (
          <ul className="team-list">
            {CLINIC.team.map((person) => (
              <li key={person.name} className="team-card">
                {person.photo ? (
                  <img className="team-photo" src={person.photo} alt={`Foto de ${person.name}`} loading="lazy" />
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

        <div className="location-card glass glow reveal-item">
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

function StepsSection({ chapter }) {
  return (
    <div className="info-panel steps-panel chapter-animate">
      <div className="steps-intro">
        <SectionHeading chapter={chapter} />
      </div>
      <ol className="steps-list reveal-group">
        {chapter.steps.map((step, i) => (
          <li key={step.title} className="step glass reveal-item" style={{ '--i': i }}>
            <span className="step-number" aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.desc}</p>
            </div>
          </li>
        ))}
      </ol>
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
          <details key={item.q} className="faq-item glass glow reveal-item">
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
    <div className="closing-panel glass-dark glass-sheen chapter-animate">
      <div>
        <span className="eyebrow">{chapter.eyebrow}</span>
        <h2 className="chapter-title split-title" aria-label={chapter.title}>
          <SplitWords text={chapter.title} />
        </h2>
        <p className="chapter-body paint">
          <PaintWords text={chapter.body} />
        </p>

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
            <a href={CLINIC.instagramUrl} target="_blank" rel="noopener noreferrer">
              <span>Instagram {CLINIC.instagramHandle}</span>
              <ArrowUpRight size={14} />
            </a>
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
          <label htmlFor="treatment-select">Tratamento de interesse</label>
          <select id="treatment-select" value={treatment} onChange={(e) => setTreatment(e.target.value)}>
            {TREATMENTS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-champagne btn-block">
          <MessageCircle size={17} />
          <span>Agendar pelo WhatsApp</span>
        </button>
      </form>
    </div>
  );
}
