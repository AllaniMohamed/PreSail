import { useNavigate } from 'react-router-dom';
import Reveal from '@/components/Reveal.jsx';
import { useOutletContext } from 'react-router-dom';

const TIERS = [
  {
    name: 'Jump seat', price: '$0', per: 'forever', blurb: 'Kick the tires.',
    highlight: false, badge: null,
    features: ['3 reports', 'Full inspection & score', 'Dockerfile recommendation', 'PDF export'],
    cta: 'Start free', primary: false,
  },
  {
    name: 'First officer', price: '$12', per: '/ month', blurb: 'For shipping teams.',
    highlight: true, badge: 'Most popular',
    features: ['50 reports / month', 'Private repos', 'Priority queue', 'Report history', 'PDF export'],
    cta: 'Get started', primary: true,
  },
  {
    name: 'Captain', price: '$49', per: '/ month', blurb: 'For fleets and platforms.',
    highlight: false, badge: null,
    features: ['Unlimited reports', 'API access', 'CI integration', 'White-label PDF reports', 'Dedicated support'],
    cta: 'Talk to us', primary: false,
  },
];

const FAQS = [
  { q: 'What exactly gets inspected?', a: 'Configuration, secrets hygiene, dependencies, build setup and runtime readiness, the things that decide whether a deploy survives contact with production. Security-critical findings are verified deterministically, not guessed.' },
  { q: 'Does Preflight run my code?', a: 'No. It reads the repository \u2014 nothing is executed, cloned to your machine, or modified. Read-only, every time.' },
  { q: 'How long does a report take?', a: 'Around 3 minutes for a mid-sized repository. Large monorepos can take a little longer.' },
  { q: 'What counts as one credit?', a: 'One analyzed repository, one report. Re-running the same repo after fixes costs one credit, that\u2019s the point of the re-check.' },
];

export default function PricingPage() {
  const navigate = useNavigate();
  const { openLogin } = useOutletContext();

  return (
      <div className="mkt-section">
        <div className="mkt-section-inner" style={{ paddingTop: 96, paddingBottom: 120 }}>
          <Reveal style={{ textAlign: 'center' }}>
            <div className="mkt-eyebrow">Pricing</div>
            <h1 className="mkt-h1" style={{ fontSize: 'clamp(34px,4.5vw,52px)', margin: '14px 0 0' }}>Pay for reports, not seats.</h1>
            <p style={{ margin: '18px 0 0', fontSize: '16.5px', color: 'var(--ink-300)' }}>Every plan runs the full inspection. Credits are reports.</p>
          </Reveal>

          <div className="mkt-tiers">
            {TIERS.map((tier, i) => (
                <Reveal key={tier.name} delay={i * 0.09}>
                  <div className={`mkt-tier${tier.highlight ? ' highlight' : ''}`}>
                    {tier.badge && <div className="mkt-tier-badge">{tier.badge}</div>}
                    <div className="mkt-tier-name">{tier.name}</div>
                    <div className="mkt-tier-price">
                      <strong>{tier.price}</strong>
                      <span>{tier.per}</span>
                    </div>
                    <div className="mkt-tier-blurb">{tier.blurb}</div>
                    <div className="mkt-tier-sep" />
                    <div className="mkt-tier-feats">
                      {tier.features.map((feat) => (
                          <div key={feat} className="mkt-check-row" style={{ gap: 10 }}>
                            <span className="mkt-check" style={{ fontSize: 11 }}>✓</span>
                            <span style={{ fontSize: 14, color: 'var(--ink-200)' }}>{feat}</span>
                          </div>
                      ))}
                    </div>
                    <button
                        className={tier.primary ? 'mkt-btn-primary' : 'mkt-btn-ghost'}
                        style={{ marginTop: 28, width: '100%', padding: '12px 0', fontSize: '14.5px' }}
                        onClick={openLogin}
                    >
                      {tier.cta}
                    </button>
                  </div>
                </Reveal>
            ))}
          </div>

          <Reveal style={{ maxWidth: 720, margin: '96px auto 0' }}>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--ink-50)', textAlign: 'center' }}>Questions from the cabin.</h2>
            <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column' }}>
              {FAQS.map((faq) => (
                  <div key={faq.q} className="mkt-faq">
                    <div className="mkt-faq-q">{faq.q}</div>
                    <div className="mkt-faq-a">{faq.a}</div>
                  </div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
  );
}