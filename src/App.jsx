import React, { useEffect, useRef, useState } from 'react';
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
  RotateCcw,
  Rotate3d,
  Upload,
  X,
} from 'lucide-react';
import { CHAPTERS, CLINIC, MODEL_SLOTS } from './data/chapters.js';
import { DentalStageScene } from './scene/DentalStageScene.js';

gsap.registerPlugin(ScrollTrigger);

function buildWhatsappUrl(message) {
  return `https://wa.me/${CLINIC.whatsappDigits}?text=${encodeURIComponent(message)}`;
}

export default function App() {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const lenisRef = useRef(null);
  const progressBarRef = useRef(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [inspectMode, setInspectMode] = useState(false);
  const [glbDrawerOpen, setGlbDrawerOpen] = useState(false);
  const [slotStatus, setSlotStatus] = useState(() =>
    Object.fromEntries(MODEL_SLOTS.map((s) => [s.key, { mode: 'procedural', label: s.label }]))
  );

  // Quick WhatsApp booking state
  const [patientName, setPatientName] = useState('');
  const [treatment, setTreatment] = useState('Implantes Dentários');

  // Update body background + ambient studio wash smoothly on chapter change
  useEffect(() => {
    const ch = CHAPTERS[activeIndex] || CHAPTERS[0];
    document.body.style.backgroundColor = ch.themeBg;
    document.documentElement.style.setProperty('--glow', ch.themeGlow);
  }, [activeIndex]);

  // Mount persistent 3D world + Lenis + GSAP ScrollTrigger conductor
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const stage = new DentalStageScene(canvas, {
      onSlotsUpdate: (status) => setSlotStatus(status),
    });
    sceneRef.current = stage;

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

    const ctx = gsap.context(() => {
      // Master reversible scroll conductor (0 -> 1 across entire document)
      ScrollTrigger.create({
        trigger: document.documentElement,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          stage.setProgress(self.progress);
          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${self.progress})`;
          }
          const idx = Math.round(self.progress * (CHAPTERS.length - 1));
          setActiveIndex((prev) => (prev !== idx ? idx : prev));
        },
      });

      // Subtle luxury editorial reveals per chapter
      if (!reduceMotion) {
        gsap.utils.toArray('.chapter-animate').forEach((el) => {
          gsap.fromTo(
            el,
            { y: 26, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.85,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: el,
                start: 'top 82%',
                toggleActions: 'play none none reverse',
              },
            }
          );
        });
      }
    });

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setInspectMode(false);
        setGlbDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      ctx.revert();
      if (tickerFn) gsap.ticker.remove(tickerFn);
      if (lenis) lenis.destroy();
      stage.dispose();
    };
  }, []);

  // Sync interactive 360° Inspect Mode with Three.js OrbitControls & Lenis
  useEffect(() => {
    sceneRef.current?.setInspectMode(inspectMode);
    if (inspectMode) {
      lenisRef.current?.stop();
    } else {
      lenisRef.current?.start();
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
    if (!file || !sceneRef.current) return;
    try {
      await sceneRef.current.loadGLBFile(slotKey, file);
    } catch (err) {
      console.error('Erro ao carregar GLB:', err);
    }
    e.target.value = '';
  };

  const handleBookingSubmit = (e) => {
    e.preventDefault();
    const greeting = patientName.trim()
      ? `Olá! Me chamo ${patientName.trim()} e gostaria de agendar uma avaliação para ${treatment} na Sorri Master.`
      : `Olá! Gostaria de agendar uma avaliação para ${treatment} na Sorri Master.`;
    window.open(buildWhatsappUrl(greeting), '_blank', 'noopener,noreferrer');
  };

  const activeChapter = CHAPTERS[activeIndex] || CHAPTERS[0];

  return (
    <>
      <div className="ambient-wash" aria-hidden="true" />
      <div className="scroll-progress" ref={progressBarRef} aria-hidden="true" />

      <canvas
        ref={canvasRef}
        className={`webgl-canvas ${inspectMode ? 'is-inspecting' : ''}`}
        aria-label="Visualização 3D interativa dos procedimentos da Sorri Master"
      />

      {/* Minimalist Fixed Header */}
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

          <nav className="nav-links" aria-label="Navegação por capítulos">
            {CHAPTERS.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                className={`nav-link ${activeIndex === idx ? 'is-active' : ''}`}
                onClick={() => scrollToChapter(ch.id)}
              >
                {ch.navLabel}
              </button>
            ))}
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className={`btn btn-ghost ${inspectMode ? 'is-active' : ''}`}
              onClick={() => setInspectMode((v) => !v)}
              title="Girar modelo 3D em 360°"
            >
              <Rotate3d size={15} />
              <span>360°</span>
            </button>

            <button
              type="button"
              className={`btn btn-ghost ${glbDrawerOpen ? 'is-active' : ''}`}
              onClick={() => setGlbDrawerOpen((v) => !v)}
              title="Carregar modelos .GLB do Tripo 3D"
            >
              <Box size={15} />
              <span>.GLB</span>
            </button>

            <a
              className="btn btn-primary"
              href={buildWhatsappUrl(
                'Olá! Vi o site da Sorri Master e gostaria de agendar uma avaliação.'
              )}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>Agendar</span>
              <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </header>

      {/* Discreet Live .GLB Swap Panel (for Tripo Studio models) */}
      {glbDrawerOpen && (
        <aside className="glb-drawer" aria-label="Gerenciador de modelos 3D GLB">
          <div className="glb-drawer-head">
            <h4>Modelos 3D (.GLB · Tripo Studio)</h4>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setGlbDrawerOpen(false)}
              aria-label="Fechar painel GLB"
            >
              <X size={14} />
            </button>
          </div>
          <p className="glb-drawer-sub">
            Carregue aqui os arquivos <code>.glb</code> gerados no Tripo Studio para testar na hora
            — ou salve em <code>public/models/</code>.
          </p>

          {MODEL_SLOTS.map((slot) => {
            const st = slotStatus[slot.key];
            return (
              <div key={slot.key} className="glb-slot-row">
                <div className="glb-slot-info">
                  <span className="glb-slot-name">{slot.label}</span>
                  <span className="glb-slot-status">
                    {st?.mode === 'glb' ? `GLB: ${st.label}` : `Estúdio 3D (${slot.file})`}
                  </span>
                </div>
                <div className="glb-slot-actions">
                  <label className="glb-upload-label">
                    <Upload size={12} />
                    <span>Carregar</span>
                    <input
                      type="file"
                      accept=".glb,.gltf"
                      onChange={(e) => handleGLBUpload(slot.key, e)}
                    />
                  </label>
                  {st?.mode === 'glb' && (
                    <button
                      type="button"
                      className="icon-btn"
                      title="Voltar para modelo padrão"
                      onClick={() => sceneRef.current?.resetSlotToProcedural(slot.key)}
                    >
                      <RotateCcw size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </aside>
      )}

      {/* Right-Edge Chapter Rail */}
      <aside className="chapter-rail" aria-label="Progresso dos capítulos">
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

      {/* Interactive 360° Inspect HUD */}
      {inspectMode && (
        <div className="inspect-banner" role="status">
          <span>Arraste para girar · Scroll para aproximar ({activeChapter.navLabel})</span>
          <button
            type="button"
            className="btn btn-champagne"
            style={{ padding: '7px 14px', fontSize: '0.78rem' }}
            onClick={() => setInspectMode(false)}
          >
            Voltar ao scroll
          </button>
        </div>
      )}

      {/* Scroll-Driven Editorial Chapters */}
      <main className={`story-main ${inspectMode ? 'is-dimmed' : ''}`}>
        {CHAPTERS.map((ch, idx) => {
          const isClosing = ch.id === 'agendamento';

          return (
            <section id={ch.id} key={ch.id} className="chapter">
              <div className="wrap">
                {isClosing ? (
                  <div className="closing-panel chapter-animate">
                    <div>
                      <span className="eyebrow">{ch.eyebrow}</span>
                      <h2 className="chapter-title" style={{ marginTop: 14 }}>
                        {ch.title}
                      </h2>
                      <p className="chapter-body" style={{ marginTop: 14 }}>
                        {ch.body}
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
                          <span>
                            {CLINIC.phoneDisplay} · {CLINIC.doctor} ({CLINIC.cro})
                          </span>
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

                    <form className="booking-box" onSubmit={handleBookingSubmit}>
                      <h3>Solicitar horário pelo WhatsApp</h3>
                      <div className="field">
                        <label htmlFor="patient-name">Seu nome</label>
                        <input
                          id="patient-name"
                          type="text"
                          placeholder="Como prefere ser chamado(a)?"
                          value={patientName}
                          onChange={(e) => setPatientName(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="treatment-select">Tratamento de interesse</label>
                        <select
                          id="treatment-select"
                          value={treatment}
                          onChange={(e) => setTreatment(e.target.value)}
                        >
                          <option value="Implantes Dentários">Implantes Dentários</option>
                          <option value="Lentes de Contato Dental & Estética">
                            Lentes de Contato Dental &amp; Estética
                          </option>
                          <option value="Próteses & Reabilitação Oral">
                            Próteses &amp; Reabilitação Oral
                          </option>
                          <option value="Ortodontia">Ortodontia</option>
                          <option value="Avaliação Geral / Prevenção">
                            Avaliação Geral / Prevenção
                          </option>
                        </select>
                      </div>
                      <button type="submit" className="btn btn-champagne" style={{ width: '100%' }}>
                        <MessageCircle size={17} />
                        <span>Agendar pelo WhatsApp</span>
                      </button>
                    </form>
                  </div>
                ) : (
                  <div
                    className={`chapter-grid ${
                      ch.align === 'right'
                        ? 'align-right'
                        : ch.align === 'center'
                        ? 'align-center'
                        : ''
                    }`}
                  >
                    <div className={`chapter-card ${idx > 0 ? 'chapter-animate' : ''}`}>
                      <span className="eyebrow">{ch.eyebrow}</span>

                      {idx === 0 ? (
                        <h1 className="chapter-title hero-title">{ch.title}</h1>
                      ) : (
                        <h2 className="chapter-title">{ch.title}</h2>
                      )}

                      <p className="chapter-body">{ch.body}</p>

                      {idx === 0 && (
                        <>
                          <div className="cta-row">
                            <a
                              className="btn btn-primary"
                              href={buildWhatsappUrl(
                                'Olá! Gostaria de agendar uma avaliação na Sorri Master.'
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <MessageCircle size={16} />
                              <span>Agendar Avaliação</span>
                            </a>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => scrollToChapter('implantes')}
                            >
                              <span>Explorar em 3D</span>
                              <ArrowDown size={15} />
                            </button>
                          </div>

                          <div className="metrics-row">
                            {ch.metrics.map((m) => (
                              <div key={m.label} className="metric-item">
                                <span className="metric-value">{m.value}</span>
                                <span className="metric-label">{m.label}</span>
                              </div>
                            ))}
                          </div>

                          <span className="scroll-cue">
                            <ArrowDown size={13} />
                            Role para explorar cada procedimento em 3D
                          </span>
                        </>
                      )}

                      {ch.callouts && (
                        <div className="callout-list">
                          {ch.callouts.map((c) => (
                            <article key={c.tag} className="callout-card">
                              <span className="callout-tag">{c.tag}</span>
                              <h3 className="callout-title">{c.title}</h3>
                              <p className="callout-detail">{c.detail}</p>
                            </article>
                          ))}
                        </div>
                      )}

                      {ch.specialties && (
                        <>
                          <div className="specialties-grid">
                            {ch.specialties.map((sp) => (
                              <article key={sp.name} className="specialty-card">
                                <h3>{sp.name}</h3>
                                <p>{sp.desc}</p>
                              </article>
                            ))}
                          </div>

                          <div className="cta-row">
                            <div className="doctor-pill">
                              <strong>{CLINIC.doctor}</strong> · {CLINIC.cro}
                            </div>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => setInspectMode(true)}
                            >
                              <Rotate3d size={15} />
                              <span>Girar 3D em 360°</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </main>
    </>
  );
}
