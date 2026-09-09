// Intended location: src/components/preflight/UtilityRail.jsx
//
// Plain buttons now, no <Link>/routing state — matches PreflightLayout's
// activePanel state. Clicking the already-active icon closes it.
import { FileText, Sparkles, MessageSquarePlus, MessageCircle } from 'lucide-react';

export default function UtilityRail({ activePanel, onSelect }) {
  function toggle(key) {
    onSelect(activePanel === key ? null : key);
  }

  return (
    <nav className="utility-rail" aria-label="Resources">
      <button
        type="button"
        className={`icon-btn${activePanel === 'docs' ? ' icon-btn--active' : ''}`}
        onClick={() => toggle('docs')}
        aria-label="Docs"
      >
        <FileText aria-hidden="true" />
      </button>

      <button
        type="button"
        className={`icon-btn${activePanel === 'feedback' ? ' icon-btn--active' : ''}`}
        onClick={() => toggle('feedback')}
        aria-label="Feedback"
      >
        <MessageSquarePlus aria-hidden="true" />
      </button>

      <button
        type="button"
        className={`icon-btn${activePanel === 'changelog' ? ' icon-btn--active' : ''}`}
        onClick={() => toggle('changelog')}
        aria-label="What's new"
      >
        <Sparkles aria-hidden="true" />
      </button>

      <div className="utility-rail__divider" role="presentation" />

      <a
        href="https://discord.gg/your-invite"
        target="_blank"
        rel="noopener noreferrer"
        className="icon-btn"
        aria-label="Community (opens in a new tab)"
      >
        <MessageCircle aria-hidden="true" />
      </a>
    </nav>
  );
}