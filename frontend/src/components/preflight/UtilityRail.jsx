// Intended location: src/components/preflight/UtilityRail.jsx
import { Link, useLocation } from 'react-router-dom';
import { FileText, Sparkles, MessageSquarePlus, MessageCircle } from 'lucide-react';

// Feedback stays outside the router (see PreflightLayout) — it's transient
// UI, never worth a shareable URL, so a plain useState toggle is enough.
// Docs/Changelog go through backgroundLocation since they're worth deep-linking.
export default function UtilityRail({ onOpenFeedback, feedbackOpen }) {
  const location = useLocation();

  // If we're already inside a panel, backgroundLocation is the true /main
  // location underneath it — reuse it so hopping docs -> changelog doesn't
  // nest backgrounds. Otherwise the current location becomes the background.
  const backgroundLocation = location.state?.backgroundLocation || location;

  const isRouteActive = (path) => location.pathname === path;

  return (
    <nav className="utility-rail" aria-label="Resources">
      <Link
        to="/main/docs"
        state={{ backgroundLocation }}
        className={`icon-btn${isRouteActive('/main/docs') ? ' icon-btn--active' : ''}`}
        aria-label="Docs"
      >
        <FileText aria-hidden="true" />
      </Link>

      <button
        type="button"
        className={`icon-btn${feedbackOpen ? ' icon-btn--active' : ''}`}
        onClick={onOpenFeedback}
        aria-label="Feedback"
      >
        <MessageSquarePlus aria-hidden="true" />
      </button>

      <Link
        to="/main/changelog"
        state={{ backgroundLocation }}
        className={`icon-btn${isRouteActive('/main/changelog') ? ' icon-btn--active' : ''}`}
        aria-label="What's new"
      >
        <Sparkles aria-hidden="true" />
      </Link>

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
