// Intended location: src/components/preflight/panels/DocsPanel.jsx
//
// Controller, shaped exactly like FeedbackPanel.jsx: plain isOpen/onClose
// props, no routing involved.
import Drawer from '../Drawer.jsx';

export default function DocsPanel({ isOpen, onClose }) {
  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="Docs">
      <DocsContent />
    </Drawer>
  );
}

// Intended location: src/components/preflight/panels/DocsContent.jsx
//
// This is the quick-reference surface for while someone's mid-analysis —
// it links out to /docs (the full marketing docs page) rather than
// duplicating that content. Update the hrefs/anchors as the real docs
// page's section ids are finalized.

const TOPICS = [
  { title: 'Overview', href: '/docs#overview' },
  { title: 'Access & credits', href: '/docs#access' },
  { title: 'Running a check', href: '/docs#running' },
  { title: 'The report', href: '/docs#report' },
  { title: 'Limits', href: '/docs#limits' },
];

function DocsContent() {
  return (
    <>
      <div className="panel-drawer__section-title">Quick reference</div>
      <nav className="panel-nav-list" aria-label="Docs topics">
        {TOPICS.map((topic) => (
          <a
            key={topic.href}
            href={topic.href}
            target="_blank"
            rel="noopener noreferrer"
            className="panel-nav-list__item"
          >
            {topic.title}
          </a>
        ))}
      </nav>
      <p className="panel-drawer__hint">
        Opens the full docs in a new tab — your analysis stays right where you left it.
      </p>
    </>
  );
}
