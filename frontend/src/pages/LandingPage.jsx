import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation, useOutletContext } from 'react-router-dom';
import TelemetryCanvas from '@/components/landing/TelemetryCanvas.jsx';
import Reveal from '@/components/Reveal.jsx';
import HeroForm from '@/components/landing/HeroForm.jsx';

const STEPS = [
  { num: '01', tag: 'Flight plan', title: 'File your flight plan', body: 'Paste the repo URL. That\u2019s the whole form; no agents to install, no YAML to write, no pipeline to babysit.' },
  { num: '02', tag: 'Walk-around', title: 'We walk the aircraft', body: 'Every config, dependency and loose panel gets a hands-on inspection; the kind a careful engineer would do, at machine speed.' },
  { num: '03', tag: 'Clearance', title: 'Go or no-go', body: 'One score, the exact fixes ranked by blast radius, and a Dockerfile ready to board. You decide when to push the throttle.' },
];

const REPORT_POINTS = [
  'Deployability score with a category-by-category breakdown',
  'Issues ranked CRITICAL \u2192 MEDIUM, each with context',
  'A Dockerfile recommendation tailored to the detected stack',
  'Exportable as a shareable PDF',
];

// TODO: swap for the exact repo used in the recorded demo — video and PDF must match.
const SAMPLE_REPORT = {
  repo: 'Dummy-Backends/symfony-backend',
  description: 'PHP Symfony 3.3 HRIS API with API Platform, MySQL/MariaDB, and Redis; Dockerized but lacks prod hardening and credential security.',
  score: 45,
  scoreLabel: 'NO-GO',                     // 'GO' | 'REVIEW' | 'NO-GO'
  scoreColor: 'var(--signal-warning)',  // var(--signal-success) | var(--signal-warning) | var(--signal-danger)
  noteColor: 'var(--signal-danger)',   // var(--signal-success) | var(--signal-warning) | var(--signal-danger)
  scanTime: '2m 35s',
  pdfUrl: '/samples/demo-report.pdf', // TODO: hosted path to the real PDF
};

const DEMO_VIDEO = {
  poster: '/samples/demo-poster.png', // TODO: ideally the score-reveal frame
  src: '/samples/demo.mp4',           // TODO: hosted mp4 (swap for an iframe if you host on Vimeo/YouTube instead)
  duration: '0:33',
};

const RING_CIRCUMFERENCE = 282.7; // 2 * π * 45, matches the existing score ring

const BREAKDOWN = [
  { label: 'Build', pct: '80%', score: '16/20', color: 'var(--signal-success)' },
  { label: 'Code', pct: '85%', score: '17/20', color: 'var(--signal-success)' },
  { label: 'Config', pct: '70%', score: '14/20', color: 'var(--brand-500)' },
  { label: 'Runtime', pct: '80%', score: '16/20', color: 'var(--signal-success)' },
  { label: 'Security', pct: '45%', score: '9/20', color: 'var(--signal-danger)' },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, openLogin, goToPreflight, theme } = useOutletContext();
  const [isPlaying, setIsPlaying] = useState(false);
  const videoRef = useRef(null);

  const ringOffset = RING_CIRCUMFERENCE * (1 - SAMPLE_REPORT.score / 100);

  const playDemo = () => setIsPlaying(true);

  useEffect(() => {
    if (isPlaying && videoRef.current) {
      videoRef.current.play().catch(() => {});
    }
  }, [isPlaying]);

  // Support /#how-it-works deep links from other marketing pages.
  useEffect(() => {
    if (location.hash === '#how-it-works') {
      const el = document.getElementById('how-it-works');
      if (el) window.scrollTo({ top: el.offsetTop - 70, behavior: 'smooth' });
    }
  }, [location.hash]);

  const runPreflight = (e) => {
    e.preventDefault();
    if (login) {
      goToPreflight();
    } else {
      openLogin();
    }
  };

  return (
      <>
        {/* ── HERO ── */}
        <div className="mkt-hero">
          <TelemetryCanvas className="mkt-hero-canvas" theme={theme} />
          <div className="mkt-hero-overlay" />
          <div className="mkt-hero-content">
            <div className="mkt-hero-status">
              <span className="mkt-hero-dot" />
              <span>Pre-departure · all systems</span>
            </div>
            <h1 className="mkt-h1">Nothing takes off unchecked<b>.</b></h1>
            <p className="mkt-hero-sub">
              Hand us a GitHub repo. 3 minutes later you'll know whether it's cleared for the
              runway and exactly what's holding it on the ground.
            </p>
            <HeroForm runPreflight={runPreflight} />
            <div className="mkt-hero-micro">No install&nbsp;&nbsp;·&nbsp;&nbsp;Public & Private repos&nbsp;&nbsp;·&nbsp;&nbsp;Report in ~3min</div>
          </div>
        </div>

        {/* ── HOW IT WORKS ── */}
        <div id="how-it-works" className="mkt-section" style={{ borderTop: '1px solid var(--ink-850)' }}>
          <div className="mkt-section-inner">
            <Reveal>
              <div className="mkt-eyebrow">How it works</div>
              <h2 className="mkt-h2">Three calls to the tower.</h2>
            </Reveal>
            <div className="mkt-steps">
              {STEPS.map((step, i) => (
                  <Reveal key={step.num} delay={i * 0.09}>
                    <div className="mkt-step">
                      <div className="mkt-step-head">
                        <span className="mkt-step-num">{step.num}</span>
                        <span className="mkt-step-tag">{step.tag}</span>
                      </div>
                      <div className="mkt-step-title">{step.title}</div>
                      <div className="mkt-step-body">{step.body}</div>
                    </div>
                  </Reveal>
              ))}
            </div>
          </div>
        </div>

        {/* ── DEMO + SAMPLE REPORT ── */}
        <div className="mkt-section" style={{ background: 'var(--ink-900)', borderTop: '1px solid var(--ink-850)' }}>
          <div className="mkt-report-grid">
            <Reveal>
              <div className="mkt-eyebrow">See it run</div>
              <h2 className="mkt-h2" style={{ fontSize: 'clamp(28px,3.2vw,40px)', textWrap: 'balance' }}>
                Watch it inspect a real repo.
              </h2>
              <p style={{ margin: '20px 0 0', fontSize: 16, lineHeight: 1.65, color: 'var(--ink-300)', textWrap: 'pretty' }}>
                No staged data. This is one real run, paste to report, recorded start to finish —
                and the exact PDF it produced.
              </p>

              <div className="mkt-report-card" style={{ marginTop: 28 }}>
                <div style={{ display: 'flex', gap: 22, alignItems: 'center' }}>
                  <div style={{ position: 'relative', width: 84, height: 84, flexShrink: 0 }}>
                    <svg width="84" height="84" viewBox="0 0 104 104" style={{ transform: 'rotate(-90deg)' }}>
                      <circle cx="52" cy="52" r="45" fill="none" stroke="var(--ink-700)" strokeWidth="8" />
                      <circle
                        cx="52" cy="52" r="45" fill="none"
                        stroke={SAMPLE_REPORT.scoreColor}
                        strokeWidth="8" strokeLinecap="round"
                        strokeDasharray="282.7"
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 22, fontWeight: 600, color: 'var(--ink-50)', lineHeight: 1 }}>{SAMPLE_REPORT.score}</span>
                      <span style={{ fontSize: 9, letterSpacing: '0.08em', color: 'var(--ink-400)' }}>/ 100</span>
                    </div>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--brand-500)' }}>{SAMPLE_REPORT.repo}</div>
                    <div style={{ marginTop: 6, fontSize: '13.5px', lineHeight: 1.55, color: 'var(--ink-300)' }}>
                      {SAMPLE_REPORT.description}
                    </div>
                  </div>
                </div>

                <div className="mkt-demo-status" style={{ '--demo-status-color': SAMPLE_REPORT.noteColor }}>
                  <b>{SAMPLE_REPORT.scoreLabel}</b>
                  <span style={{ fontSize: 13, color: 'var(--ink-200)' }}>
                    Scanned in {SAMPLE_REPORT.scanTime} · same run shown in the video
                  </span>
                </div>

                <a className="mkt-btn-primary" style={{ marginTop: 22, width: '100%' }} href={SAMPLE_REPORT.pdfUrl} download>
                  Download sample report (PDF)
                </a>
              </div>
            </Reveal>

            <Reveal delay={0.14}>
              <div className="mkt-demo-video">
                {isPlaying ? (
                  <video ref={videoRef} src={DEMO_VIDEO.src} controls playsInline />
                ) : (
                  <>
                    <img
                      src={DEMO_VIDEO.poster}
                      alt={`Demo: scanning ${SAMPLE_REPORT.repo}`}
                      className="mkt-demo-poster-img"
                      onClick={playDemo}
                    />
                    <div className="mkt-demo-poster-scrim" onClick={playDemo} />
                    <button className="mkt-demo-play-btn" onClick={playDemo} aria-label="Play demo video">
                      <svg viewBox="0 0 24 24"><polygon points="6,4 20,12 6,20" /></svg>
                    </button>
                    <div className="mkt-demo-duration">{DEMO_VIDEO.duration}</div>
                  </>
                )}
              </div>
            </Reveal>
          </div>
        </div>

        {/* ── CTA ── */}
        <div className="mkt-section" style={{ borderTop: '1px solid var(--ink-850)' }}>
          <Reveal style={{ width: '100%', maxWidth: 1120 }}>
            <div style={{ padding: '96px 32px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <h2 className="mkt-h2" style={{ margin: 0, fontSize: 'clamp(28px,3.4vw,42px)' }}>Wheels up in 3 minutes.</h2>
              <p style={{ margin: '16px 0 0', fontSize: 16, color: 'var(--ink-300)' }}>Three reports on the house. No card, no install.</p>
              <div style={{ marginTop: 32, display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button className="mkt-btn-primary" onClick={() => loginFunc()}>Run your first check</button>
                <button className="mkt-btn-ghost" onClick={() => navigate('/pricing')}>See pricing</button>
              </div>
            </div>
          </Reveal>
        </div>

      </>
  );
}