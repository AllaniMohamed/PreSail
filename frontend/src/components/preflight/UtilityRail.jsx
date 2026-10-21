// Intended location: src/components/preflight/UtilityRail.jsx
//
// Plain buttons now, no <Link>/routing state — matches PreflightLayout's
// activePanel state. Clicking the already-active icon closes it.
import { FileText, StarPlus, MessageSquarePlus, CircleUserRound } from 'lucide-react';
import { useEffect } from 'react';

const DISCORD_INVITE = 'https://discord.gg/53zcKz4awr';

function Discord(props) {
  return (
    <svg
      viewBox="0 0 192 192"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="12"
        d="m68 138-8 16c-10.19-4.246-20.742-8.492-31.96-15.8-3.912-2.549-6.284-6.88-6.378-11.548-.488-23.964 5.134-48.056 19.369-73.528 1.863-3.334 4.967-5.778 8.567-7.056C58.186 43.02 64.016 40.664 74 39l6 11s6-2 16-2 16 2 16 2l6-11c9.984 1.664 15.814 4.02 24.402 7.068 3.6 1.278 6.704 3.722 8.567 7.056 14.235 25.472 19.857 49.564 19.37 73.528-.095 4.668-2.467 8.999-6.379 11.548-11.218 7.308-21.769 11.554-31.96 15.8l-8-16m-68-8s20 10 40 10 40-10 40-10"
      />
      <ellipse cx="71" cy="101" fill="currentColor" rx="13" ry="15" />
      <ellipse cx="121" cy="101" fill="currentColor" rx="13" ry="15" />
    </svg>
  );
}

export default function UtilityRail({ activePanel, onSelect }) {
  function toggle(key) {
    onSelect(activePanel === key ? null : key);
  }

  useEffect(() => {
    if (sessionStorage.getItem('firstVisitAnimatedBefore')) return undefined;

    const timers = [];
    const btns = document.querySelectorAll('.utility-rail .icon-btn');
    const stagger = 750;
    const visibleFor = 750;

    btns.forEach((btn, index) => {
      const delay = 500 + index * stagger;
      timers.push(setTimeout(() => btn.classList.add('active'), delay));
      timers.push(setTimeout(() => btn.classList.remove('active'), delay + visibleFor));
    });
    sessionStorage.setItem('firstVisitAnimatedBefore', 'true');

    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <nav className="utility-rail" aria-label="Resources">
      <button
        type="button"
        className={`icon-btn${activePanel === 'profile' ? ' icon-btn--active' : ''}`}
        onClick={() => toggle('profile')}
        aria-label="Profile"
      >
        <CircleUserRound aria-hidden="true" />
        <span className="rail-tooltip" aria-hidden="true">Profile</span>
      </button>

      <button
        type="button"
        className={`icon-btn${activePanel === 'docs' ? ' icon-btn--active' : ''}`}
        onClick={() => toggle('docs')}
        aria-label="Docs"
      >
        <FileText aria-hidden="true" />
        <span className="rail-tooltip" aria-hidden="true">Documentation</span>
      </button>

      <button
        type="button"
        className={`icon-btn${activePanel === 'feedback' ? ' icon-btn--active' : ''} icon-btn--report-finished`}
        onClick={() => toggle('feedback')}
        aria-label="Feedback"
      >
        <MessageSquarePlus aria-hidden="true" />
        <span className="rail-tooltip" aria-hidden="true">Send Feedback</span>
      </button>

      <button
        type="button"
        className={`icon-btn${activePanel === 'review' ? ' icon-btn--active' : ''} icon-btn--report-finished`}
        onClick={() => toggle('review')}
        aria-label="Review"
      >
        <StarPlus aria-hidden="true" />
        <span className="rail-tooltip" aria-hidden="true">Give Review</span>
      </button>

      <div className="utility-rail__divider" role="presentation" />

      <a
        href={DISCORD_INVITE}
        target="_blank"
        rel="noopener noreferrer"
        className="icon-btn"
        aria-label="Community (opens in a new tab)"
      >
        <Discord aria-hidden="true"
        style={{ width: 'calc(var(--svg-icon-size) + 4px) !important',
        height: 'calc(var(--svg-icon-size) + 4px) !important' }} />
        <span className="rail-tooltip" aria-hidden="true">Join our Community</span>
      </a>
    </nav>
  );
}